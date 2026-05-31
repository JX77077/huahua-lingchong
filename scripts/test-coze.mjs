// 隔离测试 Coze 视频解析端点（不依赖 dev server / 后端其余模块）。
// 用法：node scripts/test-coze.mjs "<抖音分享链接>"
// 从 .env.local 读 COZE_RUN_ENDPOINT + COZE_API_TOKEN（token 不进聊天/不进 git）。

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// --- 极简 .env.local 解析 ---
function loadEnv() {
  const env = {};
  try {
    for (const line of readFileSync(join(root, ".env.local"), "utf8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i > 0) env[t.slice(0, i).trim()] = t.slice(i + 1).trim();
    }
  } catch {
    console.error("✗ 读不到 .env.local");
    process.exit(1);
  }
  return env;
}

const env = loadEnv();
const endpoint = env.COZE_RUN_ENDPOINT;
const token = env.COZE_API_TOKEN;
const videoUrl = process.argv[2];

if (!endpoint || !token || token.includes("在这里")) {
  console.error("✗ .env.local 里 COZE_RUN_ENDPOINT / COZE_API_TOKEN 未配好（token 还是占位）");
  process.exit(1);
}
if (!videoUrl) {
  console.error('✗ 缺参数。用法：node scripts/test-coze.mjs "<抖音分享链接>"');
  process.exit(1);
}

console.log("→ 端点:", endpoint);
console.log("→ 链接:", videoUrl);
console.log("→ 调用中（视频理解可能 30-120s，请等）...\n");

const t0 = Date.now();
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), 120_000);

let res, raw;
try {
  res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ video_url: videoUrl }),
    signal: ctrl.signal,
  });
  raw = await res.text();
} catch (e) {
  console.error("✗ 请求失败:", e.name === "AbortError" ? "超时(>120s)" : e.message);
  process.exit(1);
} finally {
  clearTimeout(timer);
}

const sec = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`← HTTP ${res.status}  耗时 ${sec}s\n`);

if (!res.ok) {
  console.error("✗ 调用失败，响应体:\n", raw.slice(0, 500));
  process.exit(1);
}

// 剥壳找业务字段（与 parse.ts unwrapResult 同逻辑）
function safeParse(s) { try { return JSON.parse(s); } catch { const m = String(s).match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : {}; } catch { return {}; } } }
function unwrap(b, d = 0) {
  if (d > 4 || b == null) return b;
  if (typeof b === "string") return unwrap(safeParse(b), d + 1);
  if (typeof b !== "object") return b;
  if ("transcript" in b || "frames" in b || "plant_hint" in b) return b;
  for (const k of ["data", "output", "result", "outputs", "data_"]) if (b[k] != null) return unwrap(b[k], d + 1);
  return b;
}

const data = unwrap(safeParse(raw));
const transcript = data?.transcript ?? "";
const frames = data?.frames ?? [];
const dur = data?.duration_sec ?? data?.duration ?? 0;
const plant = data?.plant_hint ?? "";

console.log("════ 解析结果 ════");
console.log("transcript 长度:", transcript.length);
console.log("transcript 开头:", JSON.stringify(transcript.slice(0, 50)));
console.log("transcript 结尾:", JSON.stringify(transcript.slice(-40)));
console.log("frames:", JSON.stringify(frames));
console.log("duration_sec:", dur);
console.log("plant_hint:", plant);
console.log("\n════ 验收判定 ════");
const pass = transcript.length > 10;
console.log(pass ? "✅ 通过 — transcript 非空，视频理解成功，可接后端" : "❌ 失败 — transcript 空，检查取流/字段连线");
process.exit(pass ? 0 : 1);
