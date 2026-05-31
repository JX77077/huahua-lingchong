// 宠物状态查询 + demo 重置（现场反复演练用）。
// GET  /api/pet?user_id=demo_user_01  → 当前花园/图鉴状态
// POST /api/pet  { action: "reset" }   → demo 账号回到"差一株集齐"种子
import { NextResponse } from "next/server";
import { getState, resetDemo, currentMood, stageFor } from "@/lib/pet/state";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const userId = url.searchParams.get("user_id") || "demo_user_01";
  const state = getState(userId);
  // 附带"当前展示心情"(今天没喂→wilting)与成长阶段，供主页舞台用。
  return NextResponse.json({
    ...state,
    mood_now: currentMood(state),
    stage: stageFor(state.learned_count),
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body.action === "reset") {
    resetDemo();
    return NextResponse.json({ ok: true, state: getState("demo_user_01") });
  }
  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
