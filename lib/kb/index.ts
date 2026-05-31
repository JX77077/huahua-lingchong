// ============================================================================
// M3 知识库 — JSON 直查（按植物名 key）。
// 不上向量库（Eng Review Issue 1：50 条不值得 embedding）。
// 保留 retrieveKnowledge(plantName) 接口，V2 扩量再换 RAG (Chroma/FAISS)。
// ============================================================================

import plantsRaw from "./plants.json";
import errorsRaw from "./errors.json";
import type { CarePlan } from "../contract";

export interface KbStatement {
  topic: string;
  text: string;
  source: string;
}

export interface PlantKnowledge {
  name: string;
  aliases: string[];
  care_plan: CarePlan;
  statements: KbStatement[];
}

export interface ErrorEntry {
  wrong: string;
  correct: string;
  severity: 1 | 2 | 3;
  source: string;
  keywords: string[];
}

const PLANTS = plantsRaw as Record<
  string,
  { aliases: string[]; care_plan: CarePlan; statements: KbStatement[] }
>;
const ERRORS = errorsRaw as Record<string, ErrorEntry[]>;

/** 把别名/口语名归一到 KB 的正式植物名；找不到返回 null。 */
export function resolvePlantName(raw: string): string | null {
  if (!raw) return null;
  const q = raw.trim();
  if (PLANTS[q]) return q;
  for (const [name, data] of Object.entries(PLANTS)) {
    // 用户输入包含正式名（如"多肉植物"包含"多肉"）→ 命中
    if (q.includes(name)) return name;
    // 正式名包含用户输入，仅当用户输入长度足够（≥2字且占正式名≥60%）才命中，避免"花"/"兰"误匹配
    if (name.includes(q) && q.length >= 2 && q.length / name.length >= 0.6) return name;
    // 别名：用户输入包含别名（如"黄金葛"包含在"我家的黄金葛"里）→ 命中
    // 别名包含用户输入：同样加长度守卫，避免"植物"命中"多肉植物"别名
    if (data.aliases.some((a) =>
      q.includes(a) ||
      (a.includes(q) && q.length >= 2 && q.length / a.length >= 0.6)
    )) return name;
  }
  return null;
}

/** M2 层2 用：取某植物的权威正向知识（care_plan + statements）。 */
export function retrieveKnowledge(plantName: string): PlantKnowledge | null {
  const name = resolvePlantName(plantName);
  if (!name) return null;
  const data = PLANTS[name];
  return {
    name,
    aliases: data.aliases,
    care_plan: data.care_plan,
    statements: data.statements,
  };
}

/** M2 层1 用：取某植物的已知错误清单。 */
export function retrieveErrorList(plantName: string): ErrorEntry[] {
  const name = resolvePlantName(plantName);
  if (!name) return [];
  return ERRORS[name] ?? [];
}

/** 全部已收录植物名（养成系统/调试用）。 */
export function allPlantNames(): string[] {
  return Object.keys(PLANTS);
}

/**
 * 从一段文案里探测首个提及的已收录植物（degrade 路径用）。
 * 粘贴视频文案、无 plant_hint 时，靠正文里出现的植物名/别名定位，
 * 让甄别从"全 uncertain"恢复为可用。按 KB 收录顺序取首个命中。
 */
export function detectPlantFromText(text: string): string | null {
  if (!text) return null;
  for (const [name, data] of Object.entries(PLANTS)) {
    if (text.includes(name)) return name;
    if (data.aliases.some((a) => text.includes(a))) return name;
  }
  return null;
}
