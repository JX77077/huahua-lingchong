#!/usr/bin/env node
// ============================================================================
// KB / harness 红线快速守卫 (零依赖、零 server、毫秒级)
//
// 忠实复刻 lib/llm.ts 的 mock 两层判定 + lib/kb/index.ts 的 resolvePlantName，
// 在不启动 dev server 的前提下，对每条 harness case 直接预测 verdict 并断言
// == expected，同时校验 fixtures / test_cases 一致性。
//
//   用途：改完 KB(errors/plants) 或 fixtures 后先跑 `npm run guard` 秒级自检，
//   绿了再起 server 跑 `npm run harness` 做最终确认。两者一致即放心。
//   ⚠️ 唯一事实源仍是 server harness；本 guard 是 edit-time 的快速前置防线，
//      若改了 llm.ts 的 mock 阈值/逻辑，请同步本文件的 MOCK 区块。
//
// 退出码：全绿 0；任一红线违例/预测不符/一致性问题 → 1。
// ============================================================================
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf-8"));

const PLANTS = read("lib/kb/plants.json");
const ERRORS = read("lib/kb/errors.json");
const CASES = read("harness/test_cases.json");
const FIXTURES = read("fixtures/videos.json");

// ---- MOCK: 与 lib/llm.ts 保持一致 -----------------------------------------
const normalize = (s) =>
  s.replace(/[\s，。、！？,.!?；;："'']/g, "").toLowerCase();

function mockErrorMatch(carePoint, errorList) {
  const norm = normalize(carePoint);
  let best = -1;
  let bestScore = 0;
  errorList.forEach((entry, i) => {
    for (const kw of entry.keywords) {
      const parts = kw.split("+").map(normalize).filter(Boolean);
      const hit = parts.length > 0 && parts.every((p) => norm.includes(p));
      if (hit) {
        const score = parts.reduce((s, p) => s + p.length, 0);
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
    }
  });
  return best;
}

function charOverlapRatio(a, b) {
  if (!a) return 0;
  const setB = new Set(Array.from(b));
  const seen = new Set();
  let hit = 0;
  for (const ch of a) {
    if (seen.has(ch)) continue;
    seen.add(ch);
    if (setB.has(ch)) hit++;
  }
  return hit / seen.size;
}

function mockKbCorrect(carePoint, statements) {
  const norm = normalize(carePoint);
  let best = 0;
  for (const st of statements) {
    const o = charOverlapRatio(norm, normalize(st.text));
    if (o > best) best = o;
  }
  return best >= 0.34;
}

// ---- resolvePlantName: 与 lib/kb/index.ts 保持一致 -------------------------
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

function judgeClaim(claim, plant) {
  const errorList = ERRORS[plant] ?? [];
  if (mockErrorMatch(claim, errorList) >= 0) return "wrong";
  if (mockKbCorrect(claim, PLANTS[plant].statements)) return "correct";
  return "uncertain";
}

function representative(verdicts) {
  if (verdicts.includes("wrong")) return "wrong";
  if (verdicts.includes("correct")) return "correct";
  return "uncertain";
}

// ---- 跑断言 ----------------------------------------------------------------
const fails = [];
let falseAlarms = 0;

console.log(`\n  KB/harness 红线守卫 — ${CASES.length} 条 · mock 预测(无 server)`);
console.log("=".repeat(64));

for (const c of CASES) {
  const fx = FIXTURES[c.id];
  if (!fx) {
    fails.push(`${c.id}: fixtures/videos.json 缺少该 id`);
    continue;
  }
  const plant = resolvePlantName(fx.plant_hint);
  if (!plant) {
    fails.push(`${c.id}: plant_hint「${fx.plant_hint}」无法归一到 KB 植物`);
    continue;
  }
  const verdicts = fx.claims.map((cl) => judgeClaim(cl, plant));
  const actual = representative(verdicts);
  const ok = actual === c.expected;
  // 误伤：期望 correct 却被判 wrong（第一红线）
  if (c.expected === "correct" && actual === "wrong") falseAlarms++;
  if (!ok) fails.push(`${c.id}: 期望 ${c.expected} 但 mock 预测 ${actual} (claims→${verdicts.join(",")})`);
  console.log(`  ${ok ? "✓" : "✗"} ${c.id.padEnd(26)} 期望 ${c.expected.padEnd(9)} 预测 ${actual}`);
}

// ---- KB 自描述统计 ---------------------------------------------------------
const nPlants = Object.keys(PLANTS).length;
const nStatements = Object.values(PLANTS).reduce((s, v) => s + v.statements.length, 0);
const nErrorPlants = Object.keys(ERRORS).length;
const nErrorEntries = Object.values(ERRORS).reduce((s, v) => s + v.length, 0);

console.log("=".repeat(64));
console.log(`  KB: ${nPlants} 植物 · ${nStatements} 条 statement · 错误清单覆盖 ${nErrorPlants} 植物/${nErrorEntries} 条`);
const accuracy = ((CASES.length - fails.length) / CASES.length) * 100;
const faRate = (falseAlarms / CASES.length) * 100;
console.log(`  预测准确率 ${accuracy.toFixed(1)}% (目标 100%) · 误伤率 ${faRate.toFixed(1)}% (第一红线 <10%)`);

if (fails.length) {
  console.log("\n  ❌ 红线违例：");
  for (const f of fails) console.log(`    - ${f}`);
  console.log();
  process.exit(1);
}
console.log("\n  ✅ 全部通过 — KB 与 harness 期望一致，零误伤。\n");
