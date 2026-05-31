// ============================================================================
// M4 宠物状态管理 — 花园/图鉴/养成进度 (有状态，纯 Coze 工作流做不了)
// 存储：JSON 文件 (Eng Review 决定 SQLite/JSON 即可，50 条量级)。
// 注意：serverless 环境文件会重置；demo 单进程本地跑无碍，且 demo 账号有种子。
// ============================================================================

import fs from "fs";
import path from "path";
import { CODEXES, codexesContaining } from "./codex";
import type { PetStage } from "../contract";

export type PetMood =
  | "idle"
  | "happy"
  | "alert"
  | "serious"
  | "celebrate"
  | "wilting";

export interface PetState {
  user_id: string;
  garden: string[]; // 已解锁植物
  codex_progress: Record<string, string>; // codexId -> "4/5"
  pet_mood: PetMood;
  learned_count: number;
  /** 最近一次喂养时间戳(ms)；用于判断"今天没喂→蔫了"。 */
  last_active?: number;
}

export interface LearnResult {
  state: PetState;
  new_plant_unlocked: string | null;
  garden_progress: string; // 受影响花谱的进度，如 "5/5"
  milestone_triggered: boolean;
  milestone_name?: string;
  /** 成长阶段是否跃迁（WOW3 升级特效）。 */
  pet_level_up: boolean;
  /** 喂养后的成长阶段。 */
  pet_stage: PetStage;
}

/** 累计知识量 → 成长阶段（养成可视化）。 */
export function stageFor(learnedCount: number): PetStage {
  if (learnedCount <= 0) return "种子";
  if (learnedCount <= 2) return "发芽";
  if (learnedCount <= 4) return "小苗";
  if (learnedCount <= 7) return "开花";
  return "结果";
}

/**
 * 主页展示用的"当前心情"：今天没喂过 → wilting（蔫了，驱动复访），
 * 否则用存储心情。新账号(无 last_active)不蔫，避免 demo 默认就丧。
 */
export function currentMood(state: PetState): PetMood {
  if (state.last_active && !isSameDay(state.last_active, Date.now())) {
    return "wilting";
  }
  return state.pet_mood;
}

function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

const DATA_DIR = path.join(process.cwd(), "data");
const STORE = path.join(DATA_DIR, "pet-state.json");

// demo 账号种子：差一株(多肉)集齐春日花谱，分享多肉案例即触发合成动画。
function seed(): Record<string, PetState> {
  return {
    demo_user_01: {
      user_id: "demo_user_01",
      garden: ["月季", "君子兰", "茉莉", "栀子"],
      codex_progress: { spring_flowers: "4/5" },
      pet_mood: "idle",
      learned_count: 4,
    },
  };
}

function load(): Record<string, PetState> {
  try {
    if (fs.existsSync(STORE)) {
      return JSON.parse(fs.readFileSync(STORE, "utf-8"));
    }
  } catch {
    /* 损坏则重置为种子 */
  }
  const s = seed();
  save(s);
  return s;
}

function save(all: Record<string, PetState>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE, JSON.stringify(all, null, 2));
  } catch {
    /* serverless 只读盘可能失败，忽略，状态退化为进程内 */
  }
}

function recomputeCodex(state: PetState): void {
  for (const c of CODEXES) {
    const have = c.plants.filter((p) => state.garden.includes(p)).length;
    state.codex_progress[c.id] = `${have}/${c.plants.length}`;
  }
}

export function getState(userId: string): PetState {
  const all = load();
  if (!all[userId]) {
    all[userId] = {
      user_id: userId,
      garden: [],
      codex_progress: {},
      pet_mood: "idle",
      learned_count: 0,
    };
    recomputeCodex(all[userId]);
    save(all);
  }
  return all[userId];
}

/**
 * 学会一个靠谱植物知识 → 花园 +1，检查是否集齐花谱触发里程碑。
 * @param verifiedOk 本次甄别是否产出了可信(非全 uncertain)的养护知识
 */
export function recordLearning(
  userId: string,
  plantName: string,
  verifiedOk: boolean
): LearnResult {
  const all = load();
  const state = all[userId] ?? getState(userId);
  all[userId] = state;

  const stageBefore = stageFor(state.learned_count);

  let newPlant: string | null = null;
  if (verifiedOk && plantName && !state.garden.includes(plantName)) {
    state.garden.push(plantName);
    state.learned_count += 1;
    newPlant = plantName;
  }
  state.last_active = Date.now();

  const stageAfter = stageFor(state.learned_count);
  const petLevelUp = stageAfter !== stageBefore;

  recomputeCodex(state);

  // 里程碑：本次新解锁的植物正好集齐某本花谱
  let milestoneTriggered = false;
  let milestoneName: string | undefined;
  let garden_progress = "0/0";
  const affected = newPlant ? codexesContaining(newPlant) : CODEXES;
  for (const c of affected) {
    const prog = state.codex_progress[c.id];
    garden_progress = prog;
    const [have, total] = prog.split("/").map(Number);
    if (have === total && total > 0 && newPlant && c.plants.includes(newPlant)) {
      milestoneTriggered = true;
      milestoneName = c.name;
    }
  }

  state.pet_mood = milestoneTriggered ? "celebrate" : verifiedOk ? "happy" : "idle";
  save(all);

  return {
    state,
    new_plant_unlocked: newPlant,
    garden_progress,
    milestone_triggered: milestoneTriggered,
    milestone_name: milestoneName,
    pet_level_up: petLevelUp,
    pet_stage: stageAfter,
  };
}

/** 重置 demo 账号到"差一株集齐"种子状态（现场反复演练用）。 */
export function resetDemo(): void {
  const all = load();
  all.demo_user_01 = seed().demo_user_01;
  save(all);
}
