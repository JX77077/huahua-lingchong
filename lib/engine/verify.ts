// ============================================================================
// M2 甄别 + 结构化引擎 (DESIGN aligned A 方案：两层并存)
//
//   层1 错误清单短路（高精度，管 wrong）：LLM 判要点是否语义命中错误清单
//   层2 KB 正向比对（管 correct）：一致高置信→correct，否则→uncertain
//   植物名识别失败 → fallback：通用 care_plan，verification 全 uncertain
//
// 两条 harness 红线分开保障：
//   误伤率<10% 靠层1只在预策展错误上断 wrong；
//   准确率≥80% 靠层2 KB 正向比对 + fallback。
// ============================================================================

import {
  retrieveKnowledge,
  retrieveErrorList,
  resolvePlantName,
  type ErrorEntry,
  type KbStatement,
} from "../kb";
import { judgeErrorMatch, judgeAgainstKB } from "../llm";
import type { CarePlan, VerificationItem } from "../contract";

const GENERIC_CARE_PLAN: CarePlan = {
  watering: "见干见湿，盆土表面干燥后再浇透，避免积水",
  light: "多数室内植物喜明亮散射光，避免强光暴晒",
  fertilizer: "生长期薄肥勤施，浓肥易烧根",
  repotting: "春秋季换盆，选用疏松透气的培养土",
};

export interface VerifyInput {
  /** 视频里提取出的养护说法（mock fixture 直接给；真 Coze 走 LLM 提取）。 */
  claims: string[];
  /** M1 给的植物名提示（口语名亦可，引擎内部归一）。 */
  plant_hint?: string;
}

export interface VerifyResult {
  plant_name: string;
  plant_recognized: boolean;
  care_plan: CarePlan;
  verification: VerificationItem[];
}

export async function verify(input: VerifyInput): Promise<VerifyResult> {
  const resolved = input.plant_hint
    ? resolvePlantName(input.plant_hint)
    : null;

  // ---- 植物名识别失败 → fallback（评审补的缺口）----
  if (!resolved) {
    return {
      plant_name: input.plant_hint || "未知植物",
      plant_recognized: false,
      care_plan: GENERIC_CARE_PLAN,
      verification: input.claims.map((claim) => ({
        claim,
        verdict: "uncertain" as const,
        confidence: 0.3,
      })),
    };
  }

  const kb = retrieveKnowledge(resolved)!;
  const errorList = retrieveErrorList(resolved);

  // ---- 对每个要点并行两层判定 ----
  const verification = await Promise.all(
    input.claims.map((claim) => judgeOneClaim(claim, errorList, kb.statements))
  );

  return {
    plant_name: resolved,
    plant_recognized: true,
    care_plan: kb.care_plan,
    verification,
  };
}

async function judgeOneClaim(
  claim: string,
  errorList: ErrorEntry[],
  statements: KbStatement[]
): Promise<VerificationItem> {
  // 层1 与层2 并行跑（DESIGN 流程图）
  const [errMatch, kbCmp] = await Promise.all([
    judgeErrorMatch(claim, errorList),
    judgeAgainstKB(claim, statements),
  ]);

  // 层1 命中错误清单 → wrong（高精度短路，优先级最高）
  if (errMatch.matchedIndex >= 0) {
    const entry = errorList[errMatch.matchedIndex];
    return {
      claim,
      verdict: "wrong",
      correct: entry.correct,
      source: entry.source,
      severity: entry.severity,
      confidence: errMatch.confidence,
    };
  }

  // 层2 KB 正向比对 → correct / uncertain（宁漏不误）
  if (kbCmp.verdict === "correct") {
    return {
      claim,
      verdict: "correct",
      source: statements[0]?.source,
      confidence: kbCmp.confidence,
    };
  }

  return { claim, verdict: "uncertain", confidence: kbCmp.confidence };
}
