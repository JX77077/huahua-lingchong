// ============================================================================
// 内存 KB 覆盖层 — 存储从视频中提取的新知识。
// Next.js 进程内持久（不跨重启），绕开 Vercel EROFS 限制，demo 够用。
// ============================================================================

import type { CarePlan } from "../contract";
import type { PlantKnowledge, KbStatement } from "./index";

export interface MemoryEntry {
  name: string;
  care_plan: CarePlan;
  tips: string[];        // 视频原话提炼的要点
  source_count: number;  // 贡献的视频数
  last_updated: number;  // timestamp ms
}

// 用 globalThis 让 Map 跨 Next.js HMR 模块重评估存活
// 普通 const 每次 HMR 都会新建空 Map，导致跨路由读不到数据
declare global { var __kbMemoryStore: Map<string, MemoryEntry> | undefined; }
const store: Map<string, MemoryEntry> =
  globalThis.__kbMemoryStore ?? (globalThis.__kbMemoryStore = new Map<string, MemoryEntry>());

export function addToMemory(
  plant: string,
  care_plan: CarePlan,
  tips: string[]
): MemoryEntry {
  const existing = store.get(plant);
  const merged: MemoryEntry = {
    name: plant,
    care_plan,                                              // 最新视频的方案覆盖
    tips: dedupe([...(existing?.tips ?? []), ...tips]),    // 累积去重
    source_count: (existing?.source_count ?? 0) + 1,
    last_updated: Date.now(),
  };
  store.set(plant, merged);
  return merged;
}

export function queryMemory(plant: string): MemoryEntry | null {
  return store.get(plant) ?? null;
}

export function listMemoryPlants(): string[] {
  return [...store.keys()];
}

export function memorySize(): number {
  return store.size;
}

/** 把 MemoryEntry 转成 PlantKnowledge 接口（供 queryKB 统一返回）。 */
export function toPlantKnowledge(e: MemoryEntry): PlantKnowledge {
  return {
    name: e.name,
    aliases: [],
    care_plan: e.care_plan,
    statements: e.tips.map((tip, i) => ({
      topic: `视频要点${i + 1}`,
      text: tip,
      source: "视频提取",
    })) as KbStatement[],
  };
}

function dedupe(arr: string[]): string[] {
  const seen = new Set<string>();
  return arr.filter((s) => {
    const k = s.trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
