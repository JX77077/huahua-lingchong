// ============================================================================
// 可插拔 LLM 接口 (DESIGN 决策：今晚 mock 兜底，醒来填 key 接真模型)
//
// - mock provider：确定性关键词/语义启发式判断，让 harness 今晚就能跑出
//   真实的准确率/误伤率分数，且 demo 稳定可复现。
// - real provider：OpenAI 兼容协议（豆包方舟 / 阿里百炼 / OpenAI 都兼容），
//   设以下环境变量即自动切换，无需改代码：
//     LLM_API_KEY   必填，有则用 real，无则用 mock
//     LLM_BASE_URL  可选，默认 https://api.openai.com/v1
//                   豆包: https://ark.cn-beijing.volces.com/api/v3
//                   百炼: https://dashscope.aliyuncs.com/compatible-mode/v1
//     LLM_MODEL     可选，默认 gpt-4o-mini
// ============================================================================

import type { ErrorEntry, KbStatement } from "./kb";
import type { CarePlan } from "./contract";

export type Provider = "mock" | "real";

export function activeProvider(): Provider {
  return process.env.LLM_API_KEY ? "real" : "mock";
}

// ---------------------------------------------------------------------------
// M2 甄别：两个语义判断原语
// ---------------------------------------------------------------------------

export interface ErrorMatchResult {
  /** 命中错误清单的条目下标，未命中 = -1。 */
  matchedIndex: number;
  confidence: number;
}

export interface KbCompareResult {
  /** 与权威说法一致且高置信 → correct；矛盾或无依据 → uncertain（宁漏不误）。 */
  verdict: "correct" | "uncertain";
  confidence: number;
}

/**
 * 层1：判断"视频要点是否在语义上命中本植物错误清单的某条"。
 * 这是 LLM 语义判断，不是关键字规则引擎（DESIGN 第 61 行）。
 */
export async function judgeErrorMatch(
  carePoint: string,
  errorList: ErrorEntry[]
): Promise<ErrorMatchResult> {
  if (errorList.length === 0) return { matchedIndex: -1, confidence: 1 };
  if (activeProvider() === "real") {
    return realJudgeErrorMatch(carePoint, errorList);
  }
  return mockJudgeErrorMatch(carePoint, errorList);
}

/**
 * M1→M2 桥：从视频文案(transcript)抽取作者主张的养护要点(claims)。
 * 架构边界：Coze(眼睛)只把视频看懂变文字，不做后续逻辑；claims 抽取留在后端。
 * 只做"提取主张"，不做对错判断——甄别仍由 verify 两层引擎负责。
 */
export async function extractClaims(transcript: string): Promise<string[]> {
  if (!transcript.trim()) return [];
  if (activeProvider() === "real") {
    return realExtractClaims(transcript);
  }
  return heuristicSplitClaims(transcript);
}

/** 无 LLM key 时的兜底：按句末标点切分，取较长的句子作为要点。 */
export function heuristicSplitClaims(transcript: string): string[] {
  return transcript
    .split(/[。！？\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4)
    .slice(0, 6);
}

/**
 * 层2：把要点 vs KB 权威说法比对，判 correct / uncertain。
 * 关键安全规则：不确定一律 uncertain，绝不把对的说成错的（误伤是第一红线）。
 */
export async function judgeAgainstKB(
  carePoint: string,
  statements: KbStatement[]
): Promise<KbCompareResult> {
  if (statements.length === 0) return { verdict: "uncertain", confidence: 0.3 };
  if (activeProvider() === "real") {
    return realJudgeAgainstKB(carePoint, statements);
  }
  return mockJudgeAgainstKB(carePoint, statements);
}

// ---------------------------------------------------------------------------
// M3 LLM Wiki 知识提取 — 从视频文字稿抽结构化知识
// ---------------------------------------------------------------------------

export interface WikiKnowledge {
  plant_name: string;
  care_plan: CarePlan;
  tips: string[];
  confidence: number;
}

export async function extractKnowledge(
  transcript: string,
  plant_hint?: string
): Promise<WikiKnowledge> {
  if (!transcript.trim()) {
    return {
      plant_name: plant_hint ?? "未知植物",
      care_plan: { watering: "", light: "", fertilizer: "", repotting: "" },
      tips: [],
      confidence: 0,
    };
  }
  if (activeProvider() === "real") {
    return realExtractKnowledge(transcript, plant_hint);
  }
  return mockExtractKnowledge(transcript, plant_hint);
}

function mockExtractKnowledge(
  transcript: string,
  plant_hint?: string
): WikiKnowledge {
  const tips = heuristicSplitClaims(transcript);
  return {
    plant_name: plant_hint ?? detectPlantHintLocal(transcript) ?? "未知植物",
    care_plan: {
      watering: tips.find((t) => /浇水|干透|见干/.test(t)) ?? "",
      light: tips.find((t) => /光照|散射|暴晒|遮阴/.test(t)) ?? "",
      fertilizer: tips.find((t) => /施肥|肥料|液肥/.test(t)) ?? "",
      repotting: tips.find((t) => /换盆|翻盆/.test(t)) ?? "",
    },
    tips,
    confidence: 0.5,
  };
}

function detectPlantHintLocal(text: string): string | null {
  const names = ["多肉", "绿萝", "月季", "君子兰", "发财树", "吊兰", "茉莉", "百合", "栀子", "文竹"];
  return names.find((n) => text.includes(n)) ?? null;
}

async function realExtractKnowledge(
  transcript: string,
  plant_hint?: string
): Promise<WikiKnowledge> {
  const system =
    "你是专业的园艺知识提取助手。从养花视频文字稿中提取结构化养护知识。" +
    "任务：只提取、不判断对错——视频说的话原样录入知识库。只输出 JSON。";
  const hintLine = plant_hint ? `视频主要植物：${plant_hint}\n` : "";
  const user =
    `${hintLine}视频文字稿：\n"""${transcript}"""\n\n` +
    `输出以下 JSON（字段缺失填空字符串/空数组）：\n` +
    `{\n` +
    `  "plant_name": "植物正式名（如多肉/绿萝/月季）",\n` +
    `  "care_plan": {\n` +
    `    "watering": "浇水方案一句话",\n` +
    `    "light": "光照需求一句话",\n` +
    `    "fertilizer": "施肥建议一句话",\n` +
    `    "repotting": "换盆建议一句话"\n` +
    `  },\n` +
    `  "tips": ["要点1", "要点2", ...],\n` +
    `  "confidence": 0到1\n` +
    `}\n` +
    `tips 是视频原话提炼的具体养护要点，最多 6 条，每条完整自包含。`;
  const raw = await chat(system, user);
  const r = safeParse(raw);
  return {
    plant_name:
      typeof r.plant_name === "string" && r.plant_name.trim()
        ? r.plant_name.trim()
        : (plant_hint ?? "未知植物"),
    care_plan: {
      watering: String(r.care_plan?.watering ?? ""),
      light: String(r.care_plan?.light ?? ""),
      fertilizer: String(r.care_plan?.fertilizer ?? ""),
      repotting: String(r.care_plan?.repotting ?? ""),
    },
    tips: Array.isArray(r.tips)
      ? r.tips
          .filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 3)
          .map((t: string) => t.trim())
          .slice(0, 6)
      : heuristicSplitClaims(transcript),
    confidence: typeof r.confidence === "number" ? r.confidence : 0.7,
  };
}

// ---------------------------------------------------------------------------
// mock 实现：确定性启发式
// ---------------------------------------------------------------------------

function normalize(s: string): string {
  return s.replace(/[\s，。、！？,.!?；;："'']/g, "").toLowerCase();
}

function mockJudgeErrorMatch(
  carePoint: string,
  errorList: ErrorEntry[]
): ErrorMatchResult {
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
  return {
    matchedIndex: best,
    confidence: best >= 0 ? Math.min(0.95, 0.7 + bestScore * 0.03) : 0.9,
  };
}

function mockJudgeAgainstKB(
  carePoint: string,
  statements: KbStatement[]
): KbCompareResult {
  const norm = normalize(carePoint);
  let bestOverlap = 0;
  for (const st of statements) {
    const target = normalize(st.text);
    const overlap = charOverlapRatio(norm, target);
    if (overlap > bestOverlap) bestOverlap = overlap;
  }
  if (bestOverlap >= 0.34) {
    return { verdict: "correct", confidence: Math.min(0.95, 0.6 + bestOverlap) };
  }
  return { verdict: "uncertain", confidence: 0.4 };
}

function charOverlapRatio(a: string, b: string): number {
  if (!a) return 0;
  const setB = new Set(Array.from(b));
  let hit = 0;
  const seen = new Set<string>();
  for (const ch of a) {
    if (seen.has(ch)) continue;
    seen.add(ch);
    if (setB.has(ch)) hit++;
  }
  return hit / seen.size;
}

// ---------------------------------------------------------------------------
// real 实现：OpenAI 兼容 Chat Completions（豆包/百炼/OpenAI 通用）
// ---------------------------------------------------------------------------

async function chat(system: string, user: string): Promise<string> {
  const base = process.env.LLM_BASE_URL || "https://api.openai.com/v1";
  const model = process.env.LLM_MODEL || "gpt-4o-mini";
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) {
    throw new Error(`LLM ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "{}";
}

function safeParse(s: string): any {
  try {
    return JSON.parse(s);
  } catch {
    const m = s.match(/\{[\s\S]*\}/);
    try { return m ? JSON.parse(m[0]) : {}; } catch { return {}; }
  }
}

async function realExtractClaims(transcript: string): Promise<string[]> {
  const system =
    "你从养花视频文案中提取作者主张的『养护要点』。每条要点是一句完整、自包含的养护说法" +
    "（浇水/光照/施肥/换盆/繁殖/病害/温度等维度）。严格只提取文案明确说出的内容，" +
    "不补充、不脑补、不做对错判断（对错由后续甄别引擎负责）。只输出 JSON。";
  const user =
    `视频文案：\n"""${transcript}"""\n\n` +
    `输出 {"claims": ["要点1", "要点2", ...]}，按视频出现顺序，最多 6 条；无养护要点则输出 {"claims": []}。`;
  const r = safeParse(await chat(system, user));
  if (!Array.isArray(r.claims)) return heuristicSplitClaims(transcript);
  const claims = r.claims
    .filter((c: unknown): c is string => typeof c === "string" && c.trim().length > 3)
    .map((c: string) => c.trim())
    .slice(0, 6);
  return claims.length > 0 ? claims : heuristicSplitClaims(transcript);
}

async function realJudgeErrorMatch(
  carePoint: string,
  errorList: ErrorEntry[]
): Promise<ErrorMatchResult> {
  const list = errorList
    .map((e, i) => `${i}. 错误说法："${e.wrong}"（正确：${e.correct}）`)
    .join("\n");
  const system =
    "你是严谨的园艺甄别助手。判断用户是否在【主张、推荐照做】'已知错误清单'中的某一条错误做法。" +
    "关键区分立场：只有当用户【正面提倡】该错误做法时才算命中；" +
    "若用户是在【否定、反对、提醒不要】这么做（如『别每天浇水』『不要暴晒』『千万别施浓肥』），" +
    "那是正确建议，绝不命中（matchedIndex 填 -1）。宁可不命中，也不要勉强匹配。只输出 JSON。";
  const user =
    `已知错误清单：\n${list}\n\n用户说法："${carePoint}"\n\n` +
    `输出 {"matchedIndex": 命中的条目下标(未命中填-1), "confidence": 0到1}。`;
  const r = safeParse(await chat(system, user));
  return {
    matchedIndex: typeof r.matchedIndex === "number" ? r.matchedIndex : -1,
    confidence: typeof r.confidence === "number" ? r.confidence : 0.5,
  };
}

async function realJudgeAgainstKB(
  carePoint: string,
  statements: KbStatement[]
): Promise<KbCompareResult> {
  const kb = statements.map((s) => `- ${s.text}（${s.source}）`).join("\n");
  const system =
    "你是严谨的园艺甄别助手。对照权威知识判断用户说法是否正确。" +
    "关键规则：只有与权威说法明确一致且你有高置信时才判 correct；" +
    "凡是矛盾、无依据、或不确定的，一律判 uncertain。绝不把正确说法误判。只输出 JSON。";
  const user =
    `权威知识：\n${kb}\n\n用户说法："${carePoint}"\n\n` +
    `输出 {"verdict": "correct" 或 "uncertain", "confidence": 0到1}。`;
  const r = safeParse(await chat(system, user));
  return {
    verdict: r.verdict === "correct" ? "correct" : "uncertain",
    confidence: typeof r.confidence === "number" ? r.confidence : 0.5,
  };
}
