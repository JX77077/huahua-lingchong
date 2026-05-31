// ============================================================================
// M3 知识录入 — LLM Wiki 模式
//
// 架构边界：不判对错，只提取 + 存储。
// 视频文字稿 → LLM 结构化抽取 → 内存 KB（memory.ts）。
// 用户问 → /api/query → 结构化回答。
// ============================================================================

import { extractKnowledge } from "../llm";
import { addToMemory } from "../kb/memory";
import { resolvePlantName, retrieveKnowledge } from "../kb";
import type { CarePlan } from "../contract";

export interface IngestResult {
  plant_name: string;
  plant_recognized: boolean;
  care_plan: CarePlan;
  ingested_tips: string[];
  source_count: number; // 该植物累计录入视频数
}

const GENERIC_CARE_PLAN: CarePlan = {
  watering: "见干见湿，盆土表面干燥后再浇透，避免积水",
  light: "多数室内植物喜明亮散射光，避免强光暴晒",
  fertilizer: "生长期薄肥勤施，浓肥易烧根",
  repotting: "春秋季换盆，选用疏松透气的培养土",
};

export async function ingestFromTranscript(
  transcript: string,
  plant_hint?: string
): Promise<IngestResult> {
  // LLM 从文字稿抽取结构化知识
  const extracted = await extractKnowledge(transcript, plant_hint);

  // 归一化植物名（口语名 → KB 正式名）
  const resolved =
    resolvePlantName(extracted.plant_name) ??
    resolvePlantName(plant_hint ?? "") ??
    null;

  const plant_name = resolved ?? extracted.plant_name ?? plant_hint ?? "未知植物";
  const plant_recognized = resolved !== null;

  // 用静态 KB 的权威 care_plan（如果有），LLM 提取的作为 tips 补充
  const staticKb = resolved ? retrieveKnowledge(resolved) : null;
  const care_plan = staticKb?.care_plan ?? extracted.care_plan ?? GENERIC_CARE_PLAN;

  // 写入内存 KB
  const entry = addToMemory(plant_name, care_plan, extracted.tips);

  return {
    plant_name,
    plant_recognized,
    care_plan,
    ingested_tips: extracted.tips,
    source_count: entry.source_count,
  };
}
