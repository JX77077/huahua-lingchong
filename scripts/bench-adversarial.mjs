#!/usr/bin/env node
// ============================================================================
// 对抗性甄别基准 — 边界陷阱案例上，mock vs 各真模型 同台对比
//
// 陷阱案例（harness/adversarial_cases.json）刻意构造"提到错误关键词、但语义正确"
// 的 correct 说法（如"绿萝别暴晒会灼伤"）。纯关键词 mock 必然误伤；只有真语义
// 模型能过。本脚本把 mock 与各真模型放同一张表对比，量化误伤率，佐证选型。
//
// 用法：
//   LLM_API_KEY=sk-xxx LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1 \
//     node scripts/bench-adversarial.mjs qwen-turbo qwen-plus qwen-max
// ============================================================================
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf-8"));
const PLANTS = read("lib/kb/plants.json");
const ERRORS = read("lib/kb/errors.json");
const CASES = read("harness/adversarial_cases.json");

const API_KEY = process.env.LLM_API_KEY;
const BASE = process.env.LLM_BASE_URL || "https://api.openai.com/v1";
const MODELS = process.argv.slice(2);
if (!API_KEY || MODELS.length === 0) {
  console.error("用法: LLM_API_KEY=.. LLM_BASE_URL=.. node bench-adversarial.mjs <model...>");
  process.exit(1);
}

function resolvePlantName(raw) {
  const q = (raw || "").trim();
  if (PLANTS[q]) return q;
  for (const [name, data] of Object.entries(PLANTS)) {
    if (name.includes(q) || q.includes(name)) return name;
    if (data.aliases.some((a) => q.includes(a) || a.includes(q))) return name;
  }
  return null;
}

// ---- mock 判定（复刻 lib/llm.ts）------------------------------------------
const norm = (s) => s.replace(/[\s，。、！？,.!?；;："'']/g, "").toLowerCase();
function mockVerdict(claim, plant) {
  const n = norm(claim);
  for (const e of ERRORS[plant] ?? []) {
    for (const kw of e.keywords) {
      const parts = kw.split("+").map(norm).filter(Boolean);
      if (parts.length && parts.every((p) => n.includes(p))) return "wrong";
    }
  }
  for (const st of PLANTS[plant].statements) {
    const b = new Set(Array.from(norm(st.text)));
    const seen = new Set(); let hit = 0;
    for (const ch of n) { if (seen.has(ch)) continue; seen.add(ch); if (b.has(ch)) hit++; }
    if (seen.size && hit / seen.size >= 0.34) return "correct";
  }
  return "uncertain";
}

// ---- 真模型判定（复刻 lib/llm.ts prompt）----------------------------------
async function chat(model, system, user) {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ model, temperature: 0,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_object" } }),
  });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 100)}`);
  return (await res.json()).choices?.[0]?.message?.content ?? "{}";
}
const sp = (s) => { try { return JSON.parse(s); } catch { const m = s.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : {}; } };

async function realVerdict(model, claim, plant) {
  const errorList = ERRORS[plant] ?? [];
  const list = errorList.map((e, i) => `${i}. 错误说法："${e.wrong}"（正确：${e.correct}）`).join("\n");
  const [em, kb] = await Promise.all([
    errorList.length === 0 ? Promise.resolve(-1) : chat(model,
      "你是严谨的园艺甄别助手。判断用户是否在【主张、推荐照做】'已知错误清单'中的某一条错误做法。关键区分立场：只有当用户【正面提倡】该错误做法时才算命中；若用户是在【否定、反对、提醒不要】这么做（如『别每天浇水』『不要暴晒』『千万别施浓肥』），那是正确建议，绝不命中（matchedIndex 填 -1）。宁可不命中，也不要勉强匹配。只输出 JSON。",
      `已知错误清单：\n${list}\n\n用户说法："${claim}"\n\n输出 {"matchedIndex": 命中的条目下标(未命中填-1), "confidence": 0到1}。`
    ).then((r) => { const x = sp(r).matchedIndex; return typeof x === "number" ? x : -1; }),
    chat(model,
      "你是严谨的园艺甄别助手。对照权威知识判断用户说法是否正确。关键规则：只有与权威说法明确一致且你有高置信时才判 correct；凡是矛盾、无依据、或不确定的，一律判 uncertain。绝不把正确说法误判。只输出 JSON。",
      `权威知识：\n${PLANTS[plant].statements.map((s) => `- ${s.text}（${s.source}）`).join("\n")}\n\n用户说法："${claim}"\n\n输出 {"verdict": "correct" 或 "uncertain", "confidence": 0到1}。`
    ).then((r) => sp(r).verdict === "correct" ? "correct" : "uncertain"),
  ]);
  return em >= 0 ? "wrong" : kb;
}

// ---- 跑 -------------------------------------------------------------------
const JUDGES = ["mock", ...MODELS];
const grid = {}; // judge -> {id->verdict}
for (const j of JUDGES) grid[j] = {};

for (const c of CASES) {
  const plant = resolvePlantName(c.plant_hint);
  grid["mock"][c.id] = plant ? mockVerdict(c.claim, plant) : "uncertain";
  for (const m of MODELS) {
    try { grid[m][c.id] = plant ? await realVerdict(m, c.claim, plant) : "uncertain"; }
    catch (e) { grid[m][c.id] = "ERR"; }
  }
}

// ---- 输出 -----------------------------------------------------------------
const mark = (v, exp) => v === exp ? "✓" : (exp === "correct" && v === "wrong" ? "误伤" : "✗");
console.log(`\n  对抗性甄别 — ${CASES.length} 陷阱案例 · mock vs ${MODELS.join(" vs ")}\n`);
const head = "  案例".padEnd(26) + "期望".padEnd(10) + JUDGES.map((j) => j.padEnd(11)).join("");
console.log(head);
console.log("  " + "-".repeat(head.length));
for (const c of CASES) {
  let line = "  " + c.id.padEnd(24) + c.expected.padEnd(10);
  for (const j of JUDGES) {
    const v = grid[j][c.id];
    line += `${v}(${mark(v, c.expected)})`.padEnd(11);
  }
  console.log(line);
}
console.log("  " + "-".repeat(head.length));
// 统计
const stat = (j) => {
  let ok = 0, fa = 0;
  for (const c of CASES) {
    const v = grid[j][c.id];
    if (v === c.expected) ok++;
    if (c.expected === "correct" && v === "wrong") fa++;
  }
  return { acc: ok / CASES.length, fa: fa / CASES.length };
};
console.log("\n  汇总：");
for (const j of JUDGES) {
  const s = stat(j);
  const flag = s.fa >= 0.1 ? " ⚠️ 误伤超第一红线" : (s.fa > 0 ? " ⚠️ 有误伤" : " ✅ 零误伤");
  console.log(`    ${j.padEnd(12)} 准确 ${(s.acc*100).toFixed(1).padStart(5)}% · 误伤 ${(s.fa*100).toFixed(1).padStart(5)}%${flag}`);
}
mkdirSync(join(ROOT, "harness/results"), { recursive: true });
writeFileSync(join(ROOT, "harness/results/adversarial.json"), JSON.stringify({ base: BASE, grid, cases: CASES }, null, 2));
console.log(`\n  明细存 harness/results/adversarial.json\n`);
