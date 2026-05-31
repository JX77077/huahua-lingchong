// GET /api/kb — 返回知识库当前状态（静态植物列表 + 内存录入摘要）。
// 前端知识图谱用于实时展示视频累积的知识。
import { NextResponse } from "next/server";
import { listMemoryPlants, queryMemory } from "@/lib/kb/memory";
import { allPlantNames } from "@/lib/kb";

export const dynamic = "force-dynamic";

export async function GET() {
  const memPlants = listMemoryPlants();
  const memory_plants = memPlants.map((name: string) => {
    const e = queryMemory(name)!;
    return {
      name: e.name,
      source_count: e.source_count,
      tips_count: e.tips.length,
      care_plan: e.care_plan,
    };
  });

  return NextResponse.json({
    static_plants: allPlantNames(),
    memory_plants,
  });
}
