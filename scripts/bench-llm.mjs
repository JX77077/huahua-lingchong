#!/usr/bin/env node
// ============================================================================
// 多模型 M2 甄别基准 (速度 + 质量横扫)
//
// 忠实复刻 lib/llm.ts 的真实 prompt + lib/engine/verify.ts 两层逻辑，
// 把 18 条 harness 案例的 claims 跑过 judgeErrorMatch + judgeAgainstKB，
// 逐模型测：准确率 / 误伤率(第一红线) / 单次调用延迟 / 端到端总时长。
//
// 直连 LLM，绕过 dev server 与研读动画停顿，得到干净的模型真实延迟。
//
// 用法：
//   LLM_API_KEY=sk-xxx \
//   LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1 \
//   node scripts/bench-llm.mjs qwen-flash qwen-turbo qwen-plus qwen-max qwen3-max
// ============================================================================
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf-8"));

const PLANTS = read("lib/kb/plants.json");
const ERRORS = read("lib/kb/errors.json");
const CASES = read("harness/test_cases.json");
const FIXTURES = read("fixtures/videos.json");

const API_KEY = process.env.LLM_API_KEY;
const BASE = process.env.LLM_BASE_URL || "https://api.openai.com/v1";
const MODELS = process.argv.slice(2);
if (!API_KEY) { console.error("缺 LLM_API_KEY"); process.exit(1); }
if (MODELS.length === 0) { console.error("用法: node bench-llm.mjs <model...>"); process.exit(1); }

// ---- resolvePlantName: 对齐 lib/kb/index.ts -------------------------------
function resolvePlantName(raw) {
  if (!raw) return null;
  const q = raw.trim();
  if (PLANTS[q]) return q;
  for (const [name, data] of Object.entries(PLANTS)) {
    if (name.includes(q) || q.includes(name)) return name;
    if (data.aliases.some((a) => q.includes(a) || a.includes(q))) return name;
  }
  return null;
}

// ---- chat(): 对齐 lib/llm.ts，附单次调用计时 -------------------------------
const callLatencies = {}; // model -> [ms...]
async function chat(model, system, user) {
  const t0 = performance.now();
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model, temperature: 0,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_object" },
    }),
  });
  const dt = performance.now() - t0;
  (callLatencies[model] ??= []).push(dt);
  if (!res.ok) throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 120)}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "{}";
}
function safeParse(s) {
  try { return JSON.parse(s); } catch { const m = s.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : {}; }
}

// ---- 真实判定原语: 逐字复刻 lib/llm.ts 的 prompt --------------------------
async function judgeErrorMatch(model, carePoint, errorList) {
  if (errorList.length === 0) return -1;
  const list = errorList.map((e, i) => `${i}. 错误说法："${e.wrong}"（正确：${e.correct}）`).join("\n");
  const system = "你是严谨的园艺甄别助手。判断用户是否在【主张、推荐照做】'已知错误清单'中的某一条错误做法。关键区分立场：只有当用户【正面提倡】该错误做法时才算命中；若用户是在【否定、反对、提醒不要】这么做（如『别每天浇水』『不要暴晒』『千万别施浓肥』），那是正确建议，绝不命中（matchedIndex 填 -1）。宁可不命中，也不要勉强匹配。只输出 JSON。";
  const user = `已知错误清单：\n${list}\n\n用户说法："${carePoint}"\n\n输出 {"matchedIndex": 命中的条目下标(未命中填-1), "confidence": 0到1}。`;
  const r = safeParse(await chat(model, system, user));
  return typeof r.matchedIndex === "number" ? r.matchedIndex : -1;
}
async function judgeAgainstKB(model, carePoint, statements) {
  if (statements.length === 0) return "uncertain";
  const kb = statements.map((s) => `- ${s.text}（${s.source}）`).join("\n");
  const system = "你是严谨的园艺甄别助手。对照权威知识判断用户说法是否正确。关键规则：只有与权威说法明确一致且你有高置信时才判 correct；凡是矛盾、无依据、或不确定的，一律判 uncertain。绝不把正确说法误判。只输出 JSON。";
  const user = `权威知识：\n${kb}\n\n用户说法："${carePoint}"\n\n输出 {"verdict": "correct" 或 "uncertain", "confidence": 0到1}。`;
  const r = safeParse(await chat(model, system, user));
  return r.verdict === "correct" ? "correct" : "uncertain";
}

// ---- 两层判定 + 代表verdict: 对齐 verify.ts -------------------------------
async function judgeClaim(model, claim, plant) {
  const errorList = ERRORS[plant] ?? [];
  const [idx, kb] = await Promise.all([
    judgeErrorMatch(model, claim, errorList),
    judgeAgainstKB(model, claim, PLANTS[plant].statements),
  ]);
  if (idx >= 0) return "wrong";
  return kb === "correct" ? "correct" : "uncertain";
}
const rep = (vs) => vs.includes("wrong") ? "wrong" : vs.includes("correct") ? "correct" : "uncertain";

// ---- 简单并发池 -----------------------------------------------------------
async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx], idx); }
  }));
  return out;
}

// ---- 跑一个模型 -----------------------------------------------------------
async function benchModel(model) {
  callLatencies[model] = [];
  const t0 = performance.now();
  const rows = await pool(CASES, 4, async (c) => {
    const fx = FIXTURES[c.id];
    const plant = resolvePlantName(fx.plant_hint);
    let actual;
    if (!plant) actual = "uncertain"; // fallback (plant_recognized=false → 全 uncertain)
    else {
      const verdicts = await pool(fx.claims, 4, (cl) => judgeClaim(model, cl, plant));
      actual = rep(verdicts);
    }
    return { id: c.id, expected: c.expected, actual, ok: actual === c.expected,
      false_alarm: c.expected === "correct" && actual === "wrong" };
  });
  const wall = (performance.now() - t0) / 1000;
  const n = rows.length;
  const acc = rows.filter((r) => r.ok).length / n;
  const fa = rows.filter((r) => r.false_alarm).length / n;
  const lat = callLatencies[model].slice().sort((a, b) => a - b);
  const avg = lat.reduce((s, x) => s + x, 0) / lat.length / 1000;
  const p95 = lat[Math.floor(lat.length * 0.95)] / 1000;
  return { model, acc, fa, avg, p95, wall, calls: lat.length, rows };
}

// ---- main -----------------------------------------------------------------
console.log(`\n  多模型 M2 甄别基准 — ${CASES.length} 案例 · base=${BASE}`);
console.log("=".repeat(78));
const results = [];
for (const m of MODELS) {
  process.stdout.write(`  ${m.padEnd(14)} 跑中...`);
  try {
    const r = await benchModel(m);
    results.push(r);
    const miss = r.rows.filter((x) => !x.ok).map((x) => `${x.id}(${x.expected}→${x.actual})`);
    process.stdout.write(`\r  ${m.padEnd(14)} 准确 ${(r.acc*100).toFixed(1).padStart(5)}% · 误伤 ${(r.fa*100).toFixed(1)}% · 单调用均 ${r.avg.toFixed(2)}s/p95 ${r.p95.toFixed(2)}s · ${r.calls}调用/${r.wall.toFixed(1)}s\n`);
    if (miss.length) console.log(`  ${" ".repeat(14)} ↳ 错判: ${miss.join(", ")}`);
  } catch (e) {
    process.stdout.write(`\r  ${m.padEnd(14)} ❌ ${e.message}\n`);
  }
}

console.log("=".repeat(78));
console.log("  汇总(按 准确率↓ 再 单调用延迟↑ 排序)：\n");
const sorted = results.slice().sort((a, b) => b.acc - a.acc || a.avg - b.avg);
console.log("  模型            准确率   误伤率   单调用均/p95     端到端");
console.log("  " + "-".repeat(64));
for (const r of sorted) {
  const flag = r.fa < 0.1 ? "" : "  ⚠误伤超线";
  console.log(`  ${r.model.padEnd(14)} ${(r.acc*100).toFixed(1).padStart(5)}%  ${(r.fa*100).toFixed(1).padStart(5)}%   ${r.avg.toFixed(2)}s/${r.p95.toFixed(2)}s     ${r.wall.toFixed(1)}s${flag}`);
}

mkdirSync(join(ROOT, "harness/results"), { recursive: true });
const stamp = process.env.STAMP || "bench";
writeFileSync(join(ROOT, `harness/results/bench-${stamp}.json`),
  JSON.stringify({ base: BASE, models: results.map(({ rows, ...r }) => ({ ...r, rows })) }, null, 2));
console.log(`\n  明细已存 harness/results/bench-${stamp}.json\n`);
