// ============================================================================
// 前后端共享契约 (spec.md 契约 A/B + DESIGN aligned 的 severity 字段)
// 前端按这些类型 mock，后端按这些类型产出。改动此文件需前后端同步。
// ============================================================================

/** 甄别结论，只有三值 (DESIGN aligned 第 63 行收口)。 */
export type Verdict = "correct" | "wrong" | "uncertain";

/** 任务处理阶段，前端用来显示"研读"动画的进度文案。 */
export type Stage =
  | "queued"
  | "解析视频中"
  | "比对知识库中"
  | "生成养护方案中"
  | "done";

// ---------------------------------------------------------------------------
// 契约 A: 前端 → 后端 提交视频
// ---------------------------------------------------------------------------

export interface AnalyzeRequest {
  /** 抖音视频链接，或（降级路径）粘贴的视频文案，或预设案例 id (preset:xxx)。 */
  video_url: string;
  user_id: string;
}

export interface AnalyzeResponse {
  task_id: string;
  status: "processing";
}

// ---------------------------------------------------------------------------
// 契约 B: 前端轮询结果
// ---------------------------------------------------------------------------

export interface CarePlan {
  watering: string;
  light: string;
  fertilizer: string;
  repotting: string;
}

export interface VideoInsightItem {
  dimension: string;
  suggestion: string;
}

export interface CorrectPlanItem {
  item: string;
  suggestion: string;
}

export interface CareCalendarDay {
  day: string;
  task: string;
}

export interface PlantProfileItem {
  label: string;
  value: string;
}

export interface PetGrowthItem {
  action: string;
  feedback: string;
}

export interface VerificationItem {
  /** 视频里的说法。 */
  claim: string;
  verdict: Verdict;
  /** verdict=wrong 时给出的正确做法。 */
  correct?: string;
  /** 知识来源，增强可信度。 */
  source?: string;
  /** 模型置信度 0-1。 */
  confidence?: number;
  /**
   * 错误清单策展优先级，驱动 UI 强弱提示 (DESIGN aligned 第 65 行)。
   * severity>=3 → PRD 的"谣言/严肃"反应；低 severity → 普通"⚠️提醒"。
   */
  severity?: 1 | 2 | 3;
}

export interface VisualFinding {
  /** 视频时间戳，如 "1:23"。 */
  timestamp: string;
  /** 画面识别出的、口播没念出的信息（肥料牌子/品种等）。 */
  finding: string;
}

export interface Achievement {
  /** 本次解锁的新植物，没有则 null。 */
  new_plant_unlocked: string | null;
  /** 图鉴进度，如 "4/5"。 */
  garden_progress: string;
  /** 是否触发集齐里程碑（现场获得感时刻）。 */
  milestone_triggered: boolean;
  /** 里程碑名称，如 "春日花谱"。 */
  milestone_name?: string;
  /** 本次喂养是否让精灵成长阶段跃迁（WOW3 升级特效）。 */
  pet_level_up?: boolean;
  /** 精灵当前成长阶段：种子→发芽→小苗→开花→结果。 */
  pet_stage?: PetStage;
  /** 累计学会的知识数（驱动成长阶段）。 */
  learned_count?: number;
}

/** 精灵成长阶段，随累计学到的知识量推进（养成可视化）。 */
export type PetStage = "种子" | "发芽" | "小苗" | "开花" | "结果";

/** 卡4 下一步待办：把养护方案落成"何时该做什么"，钩住明日复访。 */
export interface NextTodo {
  /** 待办文案，如 "记得给多肉浇水"。 */
  action: string;
  /** 何时，如 "7-10 天后"。 */
  due_in: string;
  /** 为什么这么做（强化可信 + 教育）。 */
  reason?: string;
}

/** 卡5 知识关联：把这条知识接到用户已学的知识网上，让"知识网生长"被感知。 */
export interface KnowledgeLink {
  /** 关联到的、已学过的植物/知识。 */
  related_to: string;
  /** 关联关系描述，如 "都喜散射光、忌暴晒"。 */
  relation: string;
}

/** 处理中的结果。 */
export interface ResultProcessing {
  status: "processing";
  stage: Stage;
}

/** 完成的结果（契约 B 完整体）。 */
export interface ResultDone {
  status: "done";
  plant_name: string;
  /** 植物名识别失败时为 false，verification 全 uncertain（fallback）。 */
  plant_recognized: boolean;
  care_plan: CarePlan;
  /** 卡1：视频重点提取，我看懂了什么。 */
  video_insights: VideoInsightItem[];
  verification: VerificationItem[];
  /** 卡3：正确方案，整理为可执行项目列表。 */
  correct_plan: CorrectPlanItem[];
  /** 卡4：7 天养护日历。 */
  care_calendar: CareCalendarDay[];
  /** 卡5：植物档案。 */
  plant_profile: PlantProfileItem[];
  /** 卡6：宠物成长反馈。 */
  pet_growth: PetGrowthItem[];
  visual_findings: VisualFinding[];
  achievement: Achievement;
  /** 卡4 下一步待办（识别到植物时给）。 */
  next_todo?: NextTodo;
  /** 卡5 知识关联（与已学知识有交集时给）。 */
  knowledge_link?: KnowledgeLink;
  /** M3 知识录入结果（识别到植物时给）。 */
  kb_ingested?: { tips_added: number; source_count: number };
  /** 端到端耗时（秒），harness 记录用。 */
  latency_sec: number;
}

export interface ResultError {
  status: "error";
  message: string;
}

export type ResultResponse = ResultProcessing | ResultDone | ResultError;

// ---------------------------------------------------------------------------
// 内部类型：M1 视频解析输出（Coze / mock 共用）
// ---------------------------------------------------------------------------

export interface ParsedVideo {
  transcript: string;
  frames: VisualFinding[];
  duration_sec: number;
  /** 预解析出的植物名（mock fixture 直接给；真 Coze 走 M2 提取）。 */
  plant_hint?: string;
}
