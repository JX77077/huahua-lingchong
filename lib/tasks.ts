// ============================================================================
// 异步任务存储 — 契约 A 返回 task_id，契约 B 轮询。进程内 Map（demo 足够）。
// ============================================================================

import { runPipeline } from "./pipeline";
import type { ResultResponse, Stage } from "./contract";

interface TaskRecord {
  status: "processing" | "done" | "error";
  stage: Stage;
  result?: ResultResponse;
}

// 跨热重载保活：挂到 globalThis，避免 dev 模式 Map 被重置。
const g = globalThis as unknown as { __TASKS__?: Map<string, TaskRecord> };
const tasks: Map<string, TaskRecord> = g.__TASKS__ ?? new Map();
g.__TASKS__ = tasks;

let counter = 0;
function newId(): string {
  counter += 1;
  return `t_${Date.now().toString(36)}_${counter}`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// 各阶段之间的"研读"停顿，让动画有期待感（PRD：拆盲盒感，且 <30s）。
const STAGE_PAUSE_MS = Number(process.env.STAGE_PAUSE_MS ?? 1200);

/** 契约 A：创建任务并后台异步跑 pipeline，立即返回 task_id。 */
export function createTask(videoUrl: string, userId: string): string {
  const id = newId();
  tasks.set(id, { status: "processing", stage: "queued" });

  // 不 await：后台处理，前端轮询。
  (async () => {
    try {
      const result = await runPipeline(videoUrl, userId, {
        onStage: async (stage) => {
          const rec = tasks.get(id);
          if (rec) rec.stage = stage;
          await sleep(STAGE_PAUSE_MS);
        },
      });
      tasks.set(id, { status: "done", stage: "done", result });
    } catch (e: any) {
      tasks.set(id, {
        status: "error",
        stage: "done",
        result: { status: "error", message: e?.message ?? "处理失败" },
      });
    }
  })();

  return id;
}

/** 契约 B：查询任务结果。 */
export function getTask(id: string): ResultResponse {
  const rec = tasks.get(id);
  if (!rec) return { status: "error", message: "任务不存在" };
  if (rec.status === "processing") {
    return { status: "processing", stage: rec.stage };
  }
  return rec.result!;
}
