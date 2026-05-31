// 契约 B: GET /api/result/{task_id}
import { NextResponse } from "next/server";
import { getTask } from "@/lib/tasks";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { taskId: string } }
) {
  return NextResponse.json(getTask(params.taskId));
}
