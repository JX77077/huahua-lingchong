// 契约 A: POST /api/analyze → { task_id, status: "processing" }
import { NextResponse } from "next/server";
import { createTask } from "@/lib/tasks";
import type { AnalyzeRequest, AnalyzeResponse } from "@/lib/contract";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: AnalyzeRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!body.video_url) {
    return NextResponse.json({ error: "video_url required" }, { status: 400 });
  }
  const userId = body.user_id || "demo_user_01";
  const task_id = createTask(body.video_url, userId);
  const res: AnalyzeResponse = { task_id, status: "processing" };
  return NextResponse.json(res);
}
