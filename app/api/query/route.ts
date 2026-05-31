// GET /api/query?plant=多肉&q=浇水频率
// 从 KB（静态+内存层）返回结构化养护回答。
import { NextResponse } from "next/server";
import { retrieveKnowledge, resolvePlantName, type KbStatement } from "@/lib/kb";
import { queryMemory } from "@/lib/kb/memory";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const plantRaw = url.searchParams.get("plant") ?? "";
  const q = url.searchParams.get("q") ?? "";

  if (!plantRaw) {
    return NextResponse.json({ error: "plant 参数必填" }, { status: 400 });
  }

  const resolved = resolvePlantName(plantRaw);
  const plant_name = resolved ?? plantRaw;

  // 静态 KB 优先；内存 KB 补充视频录入的 tips
  const staticKb = resolved ? retrieveKnowledge(resolved) : null;
  const memEntry = queryMemory(plant_name);

  if (!staticKb && !memEntry) {
    return NextResponse.json({
      plant_name,
      found: false,
      message: `暂无「${plant_name}」的养护知识，分享一条相关视频来建立知识库吧！`,
    });
  }

  const care_plan = staticKb?.care_plan ?? memEntry?.care_plan ?? null;
  const statements = staticKb?.statements ?? [];
  const video_tips = memEntry?.tips ?? [];

  // 如果有问题关键词，过滤相关 statement
  const filtered = q
    ? statements.filter((s: KbStatement) => s.text.includes(q) || s.topic.includes(q) || q.includes(s.topic))
    : statements;

  const matchedStatements = filtered.length > 0 ? filtered : statements.slice(0, 3);
  const matchedTips = q ? video_tips.filter((t: string) => t.includes(q)) : video_tips;

  return NextResponse.json({
    plant_name,
    found: true,
    matched: !q || filtered.length > 0, // false 表示 q 无命中，退回全量结果
    care_plan,
    statements: matchedStatements,
    video_tips: matchedTips,
    source_count: memEntry?.source_count ?? 0,
  });
}
