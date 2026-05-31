# RUNBOOK — 像素精灵·养花第二大脑

> 通宵自主搭建产物（2026-05-29 夜）。醒来先读这份，3 分钟上手。
> 项目状态：**端到端可跑的 demo 已就绪，全程 mock 数据驱动**。明天开赛只需接真 Coze + 调参。

---

## 1. 一句话现状

P0 全链路已打通并跑通：**分享视频 → 研读动画 → 养护卡片 + 真伪甄别 + 画面识别 + 精灵养成集齐动画**。
M2 harness 10 条测试集 **100% 通过，误伤率 0%**（mock provider）。

## 2. 怎么跑起来

```bash
cd ~/养花灵宠
npm install          # 已装过可跳过
npm run dev          # 默认 http://localhost:3000（被占则自动 3001）
```

浏览器打开首页 → 点 **🌵 多肉养护(明星案例)** 一键体验完整 90 秒闭环：
研读动画 → 养护卡片 → ⛔"每天浇水"谣言提示 → 📷"奥绿318S"画面识别 → 🎉 集齐春日花谱合成动画。

**现场反复演练**：页面底部「重置 demo 账号」按钮，把花园还原成 4/5 差一株状态。

## 3. 跑 M2 评测（harness）

```bash
# 终端A: npm run dev
# 终端B:
npm run harness                          # 默认打 localhost:3000
BASE_URL=http://localhost:3001 npm run harness   # 端口不同时
```
输出三条红线：准确率≥80% / 误伤率<10% / 平均延迟。结果存 `harness/results/`。
**每次改 M2 的 prompt 或错误清单后都跑一次**（harness.md 的纪律）。

## 4. 今晚是 mock，明天怎么接真的

### 4a. 接真 LLM（M2 甄别 + 画面识别触发判定）
设环境变量即自动从 mock 切到真实模型，**代码不用改**（`lib/llm.ts`）：
```bash
export LLM_API_KEY=你的key
export LLM_BASE_URL=https://ark.cn-beijing.volces.com/api/v3   # 豆包方舟
# 百炼: https://dashscope.aliyuncs.com/compatible-mode/v1
# OpenAI: 留空(默认)
export LLM_MODEL=你的模型ID
npm run dev
```
切换后再跑 `npm run harness`，输出顶部会显示 `provider: real`，分数即真实甄别质量。

#### 模型选型（百炼实测，2026-05-30，18 案例 × 2 跑）

用 `scripts/bench-llm.mjs` 直连百炼横扫（绕过 server 与动画，测干净的模型真实表现）：

| 模型 | 准确率 | 误伤率(第一红线<10%) | 单次调用均/p95 | 抽取质量 | 结论 |
| --- | --- | --- | --- | --- | --- |
| **qwen-max** | **100% / 100%** | **0% / 0%** | ~1.1-1.2s / ~1.9s | 最佳(语义去重) | ✅ **首选** |
| qwen3-max | 100% / 100% | 0% / 0% | ~1.15s / ~1.5-1.75s | 同级 | ✅ 等质量备选 |
| qwen-plus | 94.4% / 94.4% | 5.6% / 5.6% | ~0.8s / ~1.0s | 中(碎片) | ⚠️ 固定误伤1条 correct |
| qwen-flash | 88.9~94.4% | 5.6~11.1% | ~0.6s | 碎片 | ❌ 红线附近抖动,不稳 |
| qwen-turbo | 88.9% | **11.1%** | ~0.4s | 碎片 | ❌ 稳定破第一红线 |

- **结论**：甄别是信任产品，**误伤(把对的说成错的)是第一红线**。旧版小模型(turbo/flash)一致把 correct 误判 wrong，破线或抖动，**不能用于甄别层**。

#### 最新模型复测（2026-05-30，叠加层1 prompt 立场修复后）

层1 prompt 修复（区分"主张错误"vs"反对错误"）+ 最新快照后，再跑标准18条 + 对抗10条：

| 模型 | 标准18条 | 对抗10条(2跑) | 误伤(第一红线) | 单调用均 | 结论 |
| --- | --- | --- | --- | --- | --- |
| **qwen-plus-latest** | 100%/0% | 100% / 100% | **0% / 0%** | 0.77s | ✅ **新首选(稳+快)** |
| qwen3-max | 100%/0% | 100% / 100% | 0% / 0% | 1.01s | ✅ 旗舰,reasoning余量大 |
| qwen3-omni-flash | 100%/0% | 100% / 90% | **0% / 0%** | **0.54s** | ⚡ 最快,误伤恒0但召回偶抖 |
| (旧)qwen-max | 100%/0% | 100% | 0% | 1.1s | ✅ 仍可用 |
| mock 基线 | — | 40% | **60%** | — | ❌ 关键词无法处理否定式,铁证需真模型 |

- **新首选 `qwen-plus-latest`**：双跑稳定 100%/0%，比 qwen-max 快 ~25%。`.env.local` 已设为默认。
- 极速场景可用 `qwen3-omni-flash`(0.54s，误伤恒 0，但难例召回偶尔 90%)；要最大 reasoning 余量用 `qwen3-max`。
- **对抗性 harness**(`harness/adversarial_cases.json` + `scripts/bench-adversarial.mjs`)：10 条"提到错误词但其实正确"的边界陷阱，专测误伤。mock/小模型在此暴露 60% 误伤，是"必须上真模型 + 立场 prompt"的硬证据。
- 跑基准复现：
  ```bash
  LLM_API_KEY=... LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1 \
    node scripts/bench-llm.mjs qwen-plus-latest qwen3-max qwen3-omni-flash   # 标准18条
    node scripts/bench-adversarial.mjs qwen-plus-latest qwen3-max qwen3-omni-flash  # 对抗10条
  ```
  明细落 `harness/results/bench-*.json` / `adversarial.json`。
- **本机已就绪**：`.env.local`(gitignore) 已写好 `qwen-plus-latest` + 百炼 key，`npm run dev` 直接走真模型。

### 4b. 接真 Coze（M1 视频解析）——**代码已就绪，填 env 即生效**
DESIGN 文档标的唯一翻车级风险。实现位置：`lib/engine/parse.ts` 的 `parseViaCoze()` / `runCozeWorkflow()`（**已实现**，非桩）。工作流搭建蓝图见 **`docs/coze-workflow.md`**。
1. 按 `docs/coze-workflow.md` 在 coze.cn 搭工作流（开始节点入参 `video_url`，结束节点出参 `transcript/frames/duration_sec/plant_hint`），发布拿 `workflow_id` + PAT。
2. 设 `COZE_API_TOKEN` + `COZE_WORKFLOW_ID`（可选 `COZE_API_BASE`，默认 `https://api.coze.cn`）。设了就自动从降级切到真 Coze，**无需改代码**。
3. 拿 3-5 条真实抖音养花链接验证 transcript 非空、耗时 <30s。
4. **边界**：Coze 只出字幕+抽帧，**claims 抽取在后端**（`lib/llm.ts` 的 `extractClaims`），甄别仍在 M2。
5. **跑不通的降级**：未配 token → 后端把输入当文案处理（植物探测+启发式 claims，甄别可用）；配了但取流失败 → 抛错，前端「粘贴视频文案」输入框接管；现场网络差 → 走 `fixtures` 预缓存秒出。

## 5. 代码地图

```
lib/contract.ts        前后端共享契约 A/B（含 severity 字段）★改这里要前后端同步
lib/kb/plants.json     M3 正向知识库（10 植物 × 浇水/光照/施肥/换盆 + statements）
lib/kb/errors.json     M3 已知错误清单（层1 用，keywords 支持 "A+B" 与匹配）
lib/kb/index.ts        retrieveKnowledge / retrieveErrorList（V2 换 RAG 只改这里）
lib/llm.ts             ★可插拔 LLM：mock 启发式 + real OpenAI 兼容协议
lib/engine/parse.ts    M1 解析：mock fixtures + 真 Coze 工作流对接(runCozeWorkflow)
lib/engine/verify.ts   ★M2 两层甄别（错误清单短路 + KB 正向比对 + fallback）
lib/pet/state.ts       M4 宠物状态（花园/图鉴/里程碑，JSON 持久化，含 demo 种子）
lib/pet/codex.ts       图鉴定义（春日花谱 = 月季/君子兰/茉莉/栀子/多肉）
lib/pipeline.ts        端到端编排
lib/tasks.ts           异步任务存储（契约A返回id，契约B轮询）
app/api/*              三个路由：analyze / result / pet
app/page.tsx           ★前端主编排（状态机 idle→thinking→result）
components/Pet.tsx      ★像素精灵（纯CSS，6 种心情表情 + 动画）
components/*            ShareInput / CareCard / Verification / Garden / Achievement
fixtures/videos.json   mock 视频解析结果（10 harness 案例 + 多肉明星案例）
harness/run.py         M2 评测脚本（stdlib，已绕过系统代理）
harness/test_cases.json 10 条测试集
```

## 6. 与文档的对应（已落实的关键决策）

- **M2 = 两层并存**（DESIGN A 方案）：层1 错误清单短路判 wrong，层2 KB 正向比对判 correct，其余 uncertain（宁漏不误）。✅
- **verdict 三值**：correct/wrong/uncertain；severity≥3 的 wrong 在 UI 走"谣言·当心"红色强提示。✅
- **KB 不上向量库**（Eng Issue 1）：JSON 直查，留 `retrieveKnowledge` 接口。✅
- **两条红线分开验证**：误伤率靠层1（只在预策展错误上断 wrong）；准确率靠层2 + fallback。✅
- **demo 种子**：demo_user_01 预设 4/5 差一株，分享多肉案例补齐触发里程碑。✅
- **画面识别**作脚本化魔法时刻：预缓存 visual_findings，不承诺任意视频实时识别（DESIGN P2）。✅

## 7. 还没做 / 留给开赛后

- [ ] **接真 Coze**（Day-1 spike，见 4b）— 唯一翻车级风险。
- [ ] 接真 LLM 并用 harness 验真实分数（见 4a）。
- [ ] 像素精灵目前是纯 CSS 合成角色；若有现成 sprite 素材可替换 `components/Pet.tsx`。
- [ ] 部署：`npm run build` 已通过，可 Vercel 一键部署做线上备份（现场仍建议本地跑防网络）。
  - ⚠️ serverless 上 `data/pet-state.json` 文件状态会重置；现场本地跑无碍，且 demo 账号有种子兜底。
- [ ] 海报（5/30 20:30 前，PRD 第 216 行 deadline）。

## 8. 已知小事

- 端口 3000 被占会自动用 3001，harness 记得 `BASE_URL` 对齐。
- 研读动画停顿由 `STAGE_PAUSE_MS` 控制（默认 1200ms/阶段，约 3.6s）；现场想更有"拆盲盒感"可调大。
- mock 的甄别启发式是确定性的（关键词 + 字符重叠代理），仅为今晚 demo 稳定与 harness 出分；真实质量以接 LLM 后的 harness 分数为准。

## 9. 改 KB 的纪律 + 快速自检（通宵新增）

改 `lib/kb/errors.json` 或 `lib/kb/plants.json` 或 `fixtures/` 后，**先秒级自检再起服务**：

```bash
npm run guard      # 零依赖、无需 server，毫秒级；复刻 mock 两层判定，
                   # 对 18 条 harness 直接预测 verdict 并断言==expected
npm run harness    # 起 dev 后做最终确认（与 guard 应逐条一致）
```

- `guard` 是 edit-time 防线，专守第一红线：新加的错误清单 keyword 若会命中某 correct 案例，立刻报红。
- ⚠️ 加错误清单条目时，keyword 必须高精度、且不与该植物任何 correct 说法重叠（误伤红线）。
- ⚠️ 百合刻意**不进**错误清单，是评测里的 uncertain 锚点，别给它加 wrong 条目。
- 加新评测：`harness/test_cases.json` 加一行 + `fixtures/videos.json` 配套 `id` 解析结果（transcript/claims/frames），`npm run guard` 验证三态判定符合预期。

## 10. Vercel 部署（线上备份，非现场主路）

现场主路仍是本地 `npm run dev`（防网络）；线上部署仅作备份/分享链接。

```bash
npm i -g vercel        # 或用 npx vercel
vercel                 # 首次：登录 + 关联项目，框架自动识别为 Next.js
vercel --prod          # 发布生产
```

- 环境变量在 Vercel 控制台或 `vercel env add` 设：`LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL`（接真模型）、`COZE_API_TOKEN` / `COZE_WORKFLOW_ID`（接真 Coze）。不设则线上同样走 mock。
- ⚠️ **serverless 文件系统只读且无状态**：`data/pet-state.json` 的养成进度在线上不会持久化、每次冷启动重置。后果可控——demo 账号 `demo_user_01` 有种子兜底，每次都是「4/5 差一株」的最佳演示态。要真持久化需换 KV/DB（V2）。
- 部署前确保 `npm run build` 绿（当前已通过）。
