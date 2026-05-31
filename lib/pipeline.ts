// ============================================================================
// 端到端编排：M1 解析 → M2 甄别 → M4 养成，产出契约 B (ResultDone)。
// 由 /api/analyze 异步调用，结果写入 task store 供 /api/result 轮询。
// ============================================================================

import { parseVideo } from "./engine/parse";
import { verify } from "./engine/verify";
import { ingestFromTranscript } from "./engine/ingest";
import { recordLearning } from "./pet/state";
import { retrieveKnowledge } from "./kb";
import type {
  CareCalendarDay,
  CarePlan,
  CorrectPlanItem,
  KnowledgeLink,
  NextTodo,
  PetGrowthItem,
  PlantProfileItem,
  ResultDone,
  Stage,
  VerificationItem,
  VideoInsightItem,
} from "./contract";

export interface PipelineHooks {
  onStage?: (stage: Stage) => void | Promise<void>;
}

export async function runPipeline(
  videoUrl: string,
  userId: string,
  hooks: PipelineHooks = {}
): Promise<ResultDone> {
  const t0 = Date.now();

  // M1 解析
  await hooks.onStage?.("解析视频中");
  const parsed = await parseVideo(videoUrl);

  // M2 甄别 + 结构化
  await hooks.onStage?.("比对知识库中");
  const v = await verify({ claims: parsed.claims, plant_hint: parsed.plant_hint });

  // M3 知识录入（识别到植物才写，防止垃圾入库）
  const ingestResult = v.plant_recognized
    ? await ingestFromTranscript(parsed.transcript, v.plant_name).catch(() => null)
    : null;

  // M4 养成（只有产出可信知识才解锁，避免乱加株）
  await hooks.onStage?.("生成养护方案中");
  const verifiedOk =
    v.plant_recognized && v.verification.some((x) => x.verdict !== "uncertain");
  const learn = recordLearning(userId, v.plant_name, verifiedOk);

  // 卡4 下一步待办 / 卡5 知识关联（识别到植物才给）
  const next_todo = v.plant_recognized
    ? buildNextTodo(v.plant_name, v.care_plan)
    : undefined;
  const knowledge_link = v.plant_recognized
    ? buildKnowledgeLink(v.plant_name, v.care_plan, learn.state.garden)
    : undefined;

  const latency = (Date.now() - t0) / 1000;

  return {
    status: "done",
    plant_name: v.plant_name,
    plant_recognized: v.plant_recognized,
    care_plan: v.care_plan,
    video_insights: buildVideoInsights(parsed.claims),
    verification: v.verification,
    correct_plan: buildCorrectPlan(v.care_plan),
    care_calendar: buildCareCalendar(v.plant_name, v.care_plan, v.verification),
    plant_profile: buildPlantProfile(v.plant_name, v.care_plan, v.verification, next_todo),
    pet_growth: buildPetGrowth(v.plant_name, learn.new_plant_unlocked, learn.garden_progress),
    visual_findings: parsed.frames,
    next_todo,
    knowledge_link,
    kb_ingested: ingestResult
      ? { tips_added: ingestResult.ingested_tips.length, source_count: ingestResult.source_count }
      : undefined,
    achievement: {
      new_plant_unlocked: learn.new_plant_unlocked,
      garden_progress: learn.garden_progress,
      milestone_triggered: learn.milestone_triggered,
      milestone_name: learn.milestone_name,
      pet_level_up: learn.pet_level_up,
      pet_stage: learn.pet_stage,
      learned_count: learn.state.learned_count,
    },
    latency_sec: Number(latency.toFixed(2)),
  };
}

function buildVideoInsights(claims: string[]): VideoInsightItem[] {
  // 画面识别(frames)不再混入此表——交由卡1 的"火眼金睛"HERO 块单独呈现，更惊艳。
  const items = claims.map((claim) => ({
    dimension: inferDimension(claim),
    suggestion: claim,
  }));
  return dedupeByDimension(items).slice(0, 6);
}

function inferDimension(text: string): string {
  if (/浇|水|湿|干透|积水/.test(text)) return "浇水";
  if (/光|晒|阳台|散射|暴晒|阴/.test(text)) return "光照";
  if (/通风|空气|闷|流通/.test(text)) return "通风";
  if (/肥|缓释|液肥|施/.test(text)) return "施肥";
  if (/盆|土|颗粒|换盆/.test(text)) return "土壤/换盆";
  if (/剪|修剪|繁殖|扦插|叶插/.test(text)) return "繁殖/修剪";
  return "其他";
}

function dedupeByDimension(items: VideoInsightItem[]): VideoInsightItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.dimension}:${item.suggestion}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function buildCorrectPlan(plan: CarePlan): CorrectPlanItem[] {
  return [
    { item: "浇水", suggestion: plan.watering },
    { item: "光照", suggestion: plan.light },
    { item: "施肥", suggestion: plan.fertilizer },
    { item: "换盆", suggestion: plan.repotting },
    { item: "通风", suggestion: "放在空气流通处，避免闷养和长期潮湿" },
    { item: "观察", suggestion: "看叶片是否发软发皱、土壤是否长期潮湿" },
  ];
}

function buildCareCalendar(
  plant: string,
  plan: CarePlan,
  verification: VerificationItem[]
): CareCalendarDay[] {
  const hasWaterRisk = verification.some(
    (item) => item.verdict === "wrong" && /浇|水|湿|积水/.test(item.claim)
  );
  return [
    { day: "Day 1", task: "检查盆土：还湿就先别浇，记下今天的干湿状态" },
    { day: "Day 2", task: `按${plant}喜好摆位——${plan.light}` },
    { day: "Day 3", task: `观察${plant}叶片是否发软、发皱或变色` },
    { day: "Day 4", task: hasWaterRisk ? `土完全干透再浇透（本株节奏：${plan.watering}）` : `按方案浇水：${plan.watering}` },
    { day: "Day 5", task: "不急着浇水，只记录盆土湿度和精神状态" },
    { day: "Day 6", task: "检查是否徒长发黄，必要时按上面的光照微调位置" },
    { day: "Day 7", task: `回顾一周状态，可按需施肥：${plan.fertilizer}` },
  ];
}

function buildPlantProfile(
  plant: string,
  plan: CarePlan,
  verification: VerificationItem[],
  nextTodo?: NextTodo
): PlantProfileItem[] {
  const wrongClaims = verification.filter((item) => item.verdict === "wrong");
  const riskTags = [
    plan.watering.includes("忌") || plan.watering.includes("怕") ? "怕积水" : "控水观察",
    "需要通风",
    plan.light.includes("暴晒") || wrongClaims.some((item) => /晒|光|阳台/.test(item.claim)) ? "光照循序渐进" : "明亮散射光",
  ];
  return [
    { label: "植物名称", value: plant === "多肉" ? "宿舍多肉" : `${plant}档案` },
    { label: "位置", value: "窗边明亮处" },
    { label: "当前状态", value: "新手养护中" },
    { label: "浇水习惯", value: wrongClaims.some((item) => /浇|水|湿/.test(item.claim)) ? "之前可能浇得偏勤" : plan.watering },
    { label: "下次提醒", value: nextTodo ? `${nextTodo.due_in}检查盆土` : "7 天后检查状态" },
    { label: "风险标签", value: riskTags.join("、") },
  ];
}

function buildPetGrowth(
  plant: string,
  unlocked: string | null,
  progress: string
): PetGrowthItem[] {
  return [
    { action: "分享一条养花视频", feedback: `学会一条${plant}知识` },
    { action: "建立植物档案", feedback: unlocked ? `解锁「${unlocked}」图鉴` : `春日花谱进度 ${progress}` },
    { action: "正确浇水一次", feedback: "花园经验 +1" },
    { action: "完成 7 天观察", feedback: "解锁小芽成长" },
    { action: "连续养护成功", feedback: "小花开放" },
  ];
}

/** 从养护方案的浇水频率推出"下一步待办"，把方案落成何时该做什么。 */
function buildNextTodo(plant: string, plan: CarePlan): NextTodo {
  const m = plan.watering.match(/(\d+\s*-\s*\d+|\d+)\s*天/);
  const due = m ? `${m[1].replace(/\s+/g, "")} 天后` : "近期";
  return {
    action: `记得给${plant}浇水`,
    due_in: due,
    reason: plan.watering,
  };
}

/** 关联标签 → 人话关系描述（卡5 知识网生长用）。 */
const LINK_TAGS: { tag: string; relation: string }[] = [
  { tag: "散射光", relation: "都喜明亮散射光、忌强光暴晒" },
  { tag: "暴晒", relation: "都怕强光暴晒灼伤叶片" },
  { tag: "耐半阴", relation: "都耐半阴，适合室内养" },
  { tag: "湿润", relation: "都喜湿润、要保持盆土微湿" },
  { tag: "耐旱", relation: "都偏耐旱、宁干勿湿" },
  { tag: "怕涝", relation: "都怕涝烂根、浇水要克制" },
  { tag: "积水", relation: "都忌积水、排水要好" },
  { tag: "薄肥", relation: "都讲究薄肥勤施、忌浓肥" },
  { tag: "酸性", relation: "都喜酸性土壤" },
];

/**
 * 把当前植物接到用户已学的某株上，让"知识网在生长"被感知。
 * 纯关键词标签匹配（DESIGN：图谱是视觉外壳，后端仍 RAG/Markdown）。
 */
function buildKnowledgeLink(
  plant: string,
  plan: CarePlan,
  garden: string[]
): KnowledgeLink | undefined {
  const mine = JSON.stringify(plan);
  for (const other of garden) {
    if (other === plant) continue;
    const k = retrieveKnowledge(other);
    if (!k) continue;
    const theirs = JSON.stringify(k.care_plan);
    const hit = LINK_TAGS.find((t) => mine.includes(t.tag) && theirs.includes(t.tag));
    if (hit) return { related_to: other, relation: hit.relation };
  }
  return undefined;
}
