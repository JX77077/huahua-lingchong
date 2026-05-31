// ============================================================================
// M1 视频解析 — 抖音链接 → 文字(字幕+画面)。
// 今晚走 mock fixtures；明天 Day-1 spike 把 parseViaCoze 接通即可，接口不变。
// ============================================================================

import fixturesRaw from "../../fixtures/videos.json";
import { detectPlantFromText } from "../kb";
import { extractClaims } from "../llm";
import type { ParsedVideo, VisualFinding } from "../contract";

export interface ParsedVideoFull extends ParsedVideo {
  /** 视频里提取的养护说法，喂给 M2。真 Coze 路径下由 LLM 从 transcript 抽取。 */
  claims: string[];
}

const FIXTURES = fixturesRaw as Record<
  string,
  {
    plant_hint: string;
    duration_sec: number;
    transcript: string;
    frames: VisualFinding[];
    claims?: string[];
  }
>;

/**
 * 已知演示视频 URL → fixture key 映射表。
 * 匹配规则：URL 包含任意一个关键串即命中（短码 / 长 video ID / 关键词均可）。
 * 添加新演示视频：把抖音短码或完整 video ID 加到对应数组里即可。
 */
const DEMO_URL_MAP: Record<string, string> = {
  // 文竹/栀子花/茉莉 盆栽应激（源师傅爱园艺）
  GXpQhwu3yR0: "demo_wenzhu_stress",
  "7636379257145607354": "demo_wenzhu_stress",
  // 多肉新手必看
  demo_duorou: "demo_duorou_care",
  // 绿萝室内养护
  demo_lvluo: "demo_lvluo_indoor",
};

/** 把 video_url 归一到 fixture key。支持 preset: 前缀 / case id / 已知演示 URL。 */
function resolveFixtureKey(videoUrl: string): string | null {
  const raw = videoUrl.replace(/^preset:/, "").trim();
  if (FIXTURES[raw]) return raw;
  if (FIXTURES[`preset_${raw}`]) return `preset_${raw}`;
  // 演示 URL 极速命中
  for (const [pattern, key] of Object.entries(DEMO_URL_MAP)) {
    if (raw.includes(pattern)) return key;
  }
  return null;
}

export async function parseVideo(videoUrl: string): Promise<ParsedVideoFull> {
  const key = resolveFixtureKey(videoUrl);
  if (key) {
    const f = FIXTURES[key];
    const claims = f.claims ?? await extractClaims(f.transcript);
    return {
      transcript: f.transcript,
      frames: f.frames,
      duration_sec: f.duration_sec,
      plant_hint: f.plant_hint,
      claims,
    };
  }
  // 未命中 fixture → 真实 Coze 路径（Day-1 spike 后接通）。
  return parseViaCoze(videoUrl);
}

/**
 * M1 真实解析：接通 Coze 工作流（豆包视频理解）。
 *
 * Coze 只做"把视频看懂变文字"——输出 transcript + frames + duration_sec(+plant_hint)。
 *
 * 支持两种部署形态，按环境变量自动择路：
 *   A) coze.site 应用直连（用户当前部署）：
 *      COZE_RUN_ENDPOINT  完整 run URL，如 https://xxx.coze.site/run
 *      COZE_API_TOKEN     Bearer token
 *      body 直接 {video_url}，返回直接是结果 JSON（或包一层 data/output）。
 *   B) Coze 官方 OpenAPI：
 *      COZE_API_TOKEN     PAT
 *      COZE_WORKFLOW_ID   已发布工作流 ID
 *      COZE_API_BASE      可选，默认 https://api.coze.cn
 *      body {workflow_id, parameters:{video_url}}，返回 {code,msg,data(string)}。
 *
 * 降级：未配 token → 把输入当"粘贴文案"处理（前端 error 态引导粘贴）；
 *       配了但取流/调用失败 → 抛错，由 task runner 标 error，前端弹"把文案贴给我"。
 */
// ---------------------------------------------------------------------------
// 路由：按环境变量优先级选解析路径
// 优先级：豆包方舟 > Coze > 降级(文案)
// ---------------------------------------------------------------------------

function arkConfigured(): boolean {
  return Boolean(
    process.env.ARK_API_KEY && process.env.ARK_VISION_MODEL
  );
}

function cozeConfigured(): boolean {
  return Boolean(
    process.env.COZE_API_TOKEN &&
      (process.env.COZE_RUN_ENDPOINT || process.env.COZE_WORKFLOW_ID)
  );
}

function looksLikeUrl(s: string): boolean {
  return /^https?:\/\//.test(s) || /douyin\.com|v\.douyin|dy\.com/.test(s);
}

async function parseViaCoze(videoUrl: string): Promise<ParsedVideoFull> {
  // ARK/Coze 只处理真实 URL；纯文本粘贴直接走降级文案路径
  if (arkConfigured() && looksLikeUrl(videoUrl)) {
    return parseViaArk(videoUrl);
  }
  if (!cozeConfigured() || !looksLikeUrl(videoUrl)) {
    const transcript = videoUrl;
    const claims = await extractClaims(transcript);
    return {
      transcript,
      frames: [],
      duration_sec: 0,
      plant_hint: detectPlantFromText(transcript) ?? undefined,
      claims,
    };
  }
  const out = await runCozeWorkflow(videoUrl);
  const transcript = out.transcript ?? "";
  const claims = await extractClaims(transcript);
  return {
    transcript,
    frames: out.frames ?? [],
    duration_sec: out.duration_sec ?? 0,
    plant_hint: out.plant_hint || detectPlantFromText(transcript) || undefined,
    claims,
  };
}

/**
 * 豆包方舟视觉模型处理视频：
 *   1. Playwright 用登录态 Chrome 打开抖音页面，拦截视频 CDN URL
 *   2. 用 curl 带 Referer 下载视频（抖音 CDN 防盗链）
 *   3. 转 base64 喂给豆包（直接传 CDN URL 会 403）
 *
 * 环境变量：
 *   ARK_API_KEY        火山方舟 API Key（ark-xxx 格式）
 *   ARK_VISION_MODEL   已开通的视觉模型，如 doubao-seed-1-6-vision-250815
 *   CHROME_USER_DATA   Chrome 配置目录（默认 ~/Library/.../Chrome/Default）
 */
async function parseViaArk(videoUrl: string): Promise<ParsedVideoFull> {
  if (process.env.VERCEL) {
    throw new Error("视频处理需要本地 Docker 环境，Vercel 部署请直接粘贴视频文案。");
  }

  // Step 1: 通过本地 douyin-tiktok-api Docker 服务获取视频直链
  // 不再使用 Playwright — Docker API 是唯一路径，失败给友好提示
  const DOUYIN_API = process.env.DOUYIN_API_URL ?? "http://localhost:8680";
  let cdnUrl: string | null = null;

  /** 从 video 对象提取最小码率 CDN URL（≤20MB 优先） */
  function extractCdnUrl(video: any): string | null {
    const bitRates: any[] = video?.bit_rate ?? [];
    const sorted = bitRates
      .map((br: any) => ({
        size: br?.play_addr?.data_size ?? Infinity,
        urls: br?.play_addr?.url_list ?? [],
      }))
      .filter((b) => b.urls.length > 0)
      .sort((a, b) => a.size - b.size);
    // 优先找 ≤20MB 的，没有就取最小的（后续大小检查会给友好提示）
    const small = sorted.find((b) => b.size <= 20 * 1024 * 1024);
    return (small ?? sorted[0])?.urls[0] ?? video?.play_addr?.url_list?.[0] ?? null;
  }

  // 路径 A: hybrid endpoint（主路径，通用）
  try {
    const apiResp = await fetch(
      `${DOUYIN_API}/api/hybrid/video_data?url=${encodeURIComponent(videoUrl)}`,
      { signal: AbortSignal.timeout(15_000) }
    );
    if (apiResp.ok) {
      const apiData = await apiResp.json();
      if (String(apiData?.code) === "200") {
        const video = apiData?.data?.video ?? {};
        cdnUrl = extractCdnUrl(video);
      }
    }
  } catch {
    // Docker 不可用，走路径 B
  }

  // 路径 B: get_aweme_id → fetch_one_video（A 失败时的备选）
  if (!cdnUrl) {
    try {
      const idResp = await fetch(
        `${DOUYIN_API}/api/douyin/web/get_aweme_id?url=${encodeURIComponent(videoUrl)}`,
        { signal: AbortSignal.timeout(10_000) }
      );
      if (idResp.ok) {
        const idData = await idResp.json();
        const awemeId: string = idData?.data ?? idData?.aweme_id ?? "";
        if (awemeId) {
          const detailResp = await fetch(
            `${DOUYIN_API}/api/douyin/web/fetch_one_video?aweme_id=${encodeURIComponent(awemeId)}`,
            { signal: AbortSignal.timeout(15_000) }
          );
          if (detailResp.ok) {
            const detailData = await detailResp.json();
            const video = detailData?.data?.aweme_detail?.video ?? {};
            cdnUrl = extractCdnUrl(video);
          }
        }
      }
    } catch {
      // 路径 B 也失败
    }
  }

  // Docker API 完全失败 → 降级为文案处理（把 URL 当文案，引导用户粘贴文字）
  // 常见原因：视频已删除 / 私密视频 / 非标准链接 / Docker 服务异常
  if (!cdnUrl) {
    // 诚实降级：把输入当文案处理（与粘贴文案路径一致）
    const { detectPlantFromText } = await import("../kb");
    const { extractClaims } = await import("../llm");
    const hint = detectPlantFromText(videoUrl) ?? undefined;
    const claims = await extractClaims(videoUrl).catch(() => [] as string[]);
    return {
      transcript: hint
        ? `[视频链接解析失败，从链接识别到植物：${hint}]`
        : "[视频链接无法解析，建议直接粘贴视频文案到输入框]",
      frames: [],
      duration_sec: 0,
      plant_hint: hint,
      claims,
    };
  }

  // Step 2: 带 Referer 下载视频（防盗链）— 用 spawnSync 避免 shell injection
  const { spawnSync } = await import("child_process");
  const tmpFile = `/tmp/ark_video_${Date.now()}.mp4`;
  try {
    const result = spawnSync(
      "curl",
      ["-sL", "--max-time", "60", "-H", "Referer: https://www.douyin.com/", "-o", tmpFile, cdnUrl],
      { timeout: 65_000 }
    );
    if (result.status !== 0) {
      throw new Error(result.stderr?.toString() ?? "curl 退出码非0");
    }
  } catch (e: any) {
    throw new Error(`视频下载失败：${e.message}`);
  }

  // Step 3: base64 → 百炼 qwen-omni-turbo（视频理解，不用豆包）
  const { readFileSync, unlinkSync, statSync } = await import("fs");

  // 大小检查：qwen-omni-turbo 字符串限制 28MB，base64 膨胀 ~33%，所以视频需 ≤ 20MB
  const fileSizeMB = statSync(tmpFile).size / (1024 * 1024);
  if (fileSizeMB > 20) {
    try { unlinkSync(tmpFile); } catch {}
    throw new Error(
      `视频文件过大（${fileSizeMB.toFixed(0)}MB），超出 20MB 限制。` +
      "请分享 30 秒以内的短视频，或直接粘贴视频文案。"
    );
  }

  let b64: string;
  try {
    b64 = readFileSync(tmpFile).toString("base64");
  } finally {
    try { unlinkSync(tmpFile); } catch {}
  }

  const llmBase = process.env.LLM_BASE_URL ?? "https://dashscope.aliyuncs.com/compatible-mode/v1";
  const llmKey  = process.env.LLM_API_KEY;
  const visionModel = "qwen-omni-turbo";   // 实测 ~2s，支持 base64 视频
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 120_000);
  try {
    const res = await fetch(`${llmBase}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${llmKey}`,
      },
      body: JSON.stringify({
        model: visionModel,
        modalities: ["text"],
        messages: [{
          role: "user",
          content: [
            { type: "video_url", video_url: { url: `data:video/mp4;base64,${b64}` } },
            {
              type: "text",
              text: "请把视频里所有语音逐字转写成文字，不改写不评价不总结，只输出原话文字。" +
                "如果能识别出植物名，最后另起一行输出：植物：[植物名]",
            },
          ],
        }],
        max_tokens: 1000,
      }),
      signal: ctrl.signal,
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(`LLM HTTP ${res.status}: ${data?.message ?? JSON.stringify(data).slice(0, 200)}`);
    }

    const content: string = data?.choices?.[0]?.message?.content ?? "";
    const plantMatch = content.match(/植物[：:]\s*(.+)$/m);
    const plant_hint = plantMatch
      ? plantMatch[1].split(/[、，,]/)[0].trim()
      : detectPlantFromText(content) ?? undefined;
    const transcript = content.replace(/\n?植物[：:].+$/m, "").trim();
    const claims = await extractClaims(transcript);

    return { transcript, frames: [], duration_sec: 0, plant_hint, claims };
  } catch (e: any) {
    throw new Error(
      e?.name === "AbortError" ? "豆包方舟超时(>120s)" : `豆包方舟错误：${e?.message ?? e}`
    );
  } finally {
    clearTimeout(timeout);
  }
}

/** Coze 工作流结束节点输出（容错映射后的形状）。 */
interface CozeWorkflowOutput {
  transcript?: string;
  frames?: VisualFinding[];
  duration_sec?: number;
  plant_hint?: string;
}

/**
 * 调用 Coze 工作流。按配置自动择路：
 *   A) COZE_RUN_ENDPOINT 存在 → coze.site 直连（同步 JSON），body={video_url}
 *   B) COZE_WORKFLOW_ID 存在  → 官方 stream_run（SSE），参数 {image,video,input}
 */
async function runCozeWorkflow(videoUrl: string): Promise<CozeWorkflowOutput> {
  const siteEndpoint = process.env.COZE_RUN_ENDPOINT;
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 120_000);

  let raw: string;
  try {
    if (siteEndpoint) {
      // Path A: coze.site 同步直连
      const res = await fetch(siteEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.COZE_API_TOKEN}`,
        },
        body: JSON.stringify({ video_url: videoUrl }),
        signal: ctrl.signal,
      });
      raw = await res.text();
      if (!res.ok) {
        const msg = safeJsonParse(raw)?.msg;
        throw new Error(`Coze HTTP ${res.status}${msg ? `: ${msg}` : `: ${raw.slice(0, 200)}`}`);
      }
      return normalizeCozeOutput(unwrapResult(safeJsonParse(raw)));
    } else {
      // Path B: 官方 stream_run（SSE）
      const base = process.env.COZE_API_BASE || "https://api.coze.cn";
      const res = await fetch(`${base}/v1/workflow/stream_run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.COZE_API_TOKEN}`,
        },
        body: JSON.stringify({
          workflow_id: process.env.COZE_WORKFLOW_ID,
          parameters: {
            image: "",
            video: videoUrl,
            input: process.env.COZE_STREAM_INPUT || "",
          },
        }),
        signal: ctrl.signal,
      });
      raw = await res.text();
      if (!res.ok) {
        const msg = safeJsonParse(raw)?.msg;
        throw new Error(`Coze HTTP ${res.status}${msg ? `: ${msg}` : `: ${raw.slice(0, 200)}`}`);
      }
      // SSE → 取 workflow_finished 事件的 outputs
      const outputs = parseSSEOutput(raw);
      return normalizeCozeOutput(outputs);
    }
  } catch (e: any) {
    throw new Error(
      e?.name === "AbortError"
        ? "Coze 解析超时(>120s)，建议改用预缓存或粘贴文案"
        : e?.message?.startsWith("Coze")
          ? e.message
          : `Coze 网络错误：${e?.message ?? e}`
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * 解析 Coze stream_run 的 SSE 响应体。
 *
 * 实测格式：`event: Message\ndata: {content, node_is_finish, node_type, ...}\n\n`
 * content 是逐 token 流，需要拼接成完整文本作为 transcript。
 * 同时兼容旧式 workflow_finished/node_finished 结构化输出（如工作流改版）。
 */
function parseSSEOutput(sseText: string): any {
  const contentChunks: string[] = [];
  const events: { event: string; data: any }[] = [];

  for (const block of sseText.split(/\n\n+/)) {
    if (!block.trim()) continue;
    let eventType = "";
    let dataStr = "";
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) eventType = line.slice(6).trim();
      else if (line.startsWith("data:")) dataStr = line.slice(5).trim();
    }
    if (!dataStr) continue;
    const parsed = safeJsonParse(dataStr);
    events.push({ event: eventType, data: parsed });

    // 收集流式 content chunk（event: Message 格式）
    if (eventType === "Message" && typeof parsed?.content === "string") {
      contentChunks.push(parsed.content);
    }
  }

  // 如果收到了流式 content，把它拼成 transcript 返回（主路径）
  if (contentChunks.length > 0) {
    return { transcript: contentChunks.join("") };
  }

  // 兜底：旧式结构化输出（workflow_finished / node_finished）
  const finished = events.find((e) => e.event === "workflow_finished");
  if (finished?.data?.outputs != null) return finished.data.outputs;
  if (finished?.data != null) return finished.data;
  const lastNode = [...events].reverse().find((e) => e.event === "node_finished");
  if (lastNode?.data?.outputs != null) return lastNode.data.outputs;
  return events[events.length - 1]?.data ?? {};
}

/** 从可能多层包裹的响应里剥出含业务字段(transcript)的对象。 */
function unwrapResult(body: any, depth = 0): any {
  if (depth > 4 || body == null) return body;
  if (typeof body === "string") return unwrapResult(safeJsonParse(body), depth + 1);
  if (typeof body !== "object") return body;
  // 命中业务字段，就是它。
  if ("transcript" in body || "frames" in body || "plant_hint" in body) return body;
  // 否则依次剥常见包裹键。
  for (const k of ["data", "output", "result", "outputs", "data_"]) {
    if (body[k] != null) return unwrapResult(body[k], depth + 1);
  }
  return body;
}

/** 容错解析 JSON 字符串，失败抽取首个 {...} 再试，仍失败返回 {}。 */
function safeJsonParse(s: string): any {
  try {
    return JSON.parse(s);
  } catch {
    const m = s.match(/\{[\s\S]*\}/);
    try {
      return m ? JSON.parse(m[0]) : {};
    } catch {
      return {};
    }
  }
}

/**
 * 把 Coze 结束节点输出容错映射成 CozeWorkflowOutput。
 * 兼容常见字段别名（transcript/subtitle、frames/visual_findings、finding/description 等），
 * 这样工作流端字段命名小幅变动也不至于联调打架。
 */
function normalizeCozeOutput(data: any): CozeWorkflowOutput {
  if (!data || typeof data !== "object") return {};
  const framesRaw = data.frames ?? data.visual_findings ?? data.key_frames ?? [];
  const frames: VisualFinding[] = Array.isArray(framesRaw)
    ? framesRaw
        .map((f: any) => ({
          timestamp: String(f?.timestamp ?? f?.time ?? f?.ts ?? ""),
          // 兼容两种形态：finding/description 字符串，或 objects 数组（{time,objects:[...]}）。
          finding: String(
            f?.finding ??
              f?.description ??
              f?.desc ??
              f?.text ??
              (Array.isArray(f?.objects) ? f.objects.filter(Boolean).join("、") : "") ??
              ""
          ),
        }))
        .filter((f: VisualFinding) => f.finding.trim().length > 0)
    : [];
  const transcript =
    typeof data.transcript === "string"
      ? data.transcript
      : typeof data.subtitle === "string"
        ? data.subtitle
        : typeof data.text === "string"
          ? data.text
          : "";
  return {
    transcript,
    frames,
    duration_sec: Number(data.duration_sec ?? data.duration ?? 0) || 0,
    plant_hint:
      typeof data.plant_hint === "string" && data.plant_hint.trim()
        ? data.plant_hint.trim()
        : undefined,
  };
}
