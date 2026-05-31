# 醒来先读（通宵自动改进总结）

> 时间：2026-05-30 凌晨自跑。规则：每个改动 harness 红线门禁，绿才提交，main 全程未动。
> 所有改动在分支 **`overnight/auto-improve`**，待你 review 后再合。

## 一句话

KB 加厚一倍、评测样本翻倍、加了一道秒级红线守卫、把最高风险的兜底路径修成真能用 —— 全程零密钥、harness 始终 100% 准确 / 0% 误伤、生产 build 绿。**main 干净，随时可回滚。**

## 做了什么（6 个绿提交）

| commit | 内容 |
| --- | --- |
| `2eb3b90` | 闭环脚手架（隔离分支 + backlog + log）|
| `cf8cfed` | **错误清单 5→9 植物**（+绿萝/吊兰/茉莉/文竹，百合按设计保持排除）|
| `e224268` | **KB statements 21→49 条**，每植物补繁殖/施肥/越冬/病害/温度维度 |
| `b936cdc` | **harness 评测 10→18 条**（3 wrong/3 correct/2 uncertain + 配套 fixtures）|
| `fd3431a` | **`npm run guard`** 零依赖红线守卫，无需 server 毫秒级，与 harness 互证 |
| `53e5ebd` | 海报文案草稿 + RUNBOOK §9/§10（改KB纪律+部署）+ 必交物数字更新 |
| `eb99072` | **粘贴文案降级路径补全植物探测** — 最高风险(Coze)兜底从"哑的"修成可用 |

## 关键验证（都已实测）

- `npm run guard` → 18/18，100% 准确、0% 误伤（毫秒级，无需 server）
- `npm run harness` → 18/18，100%/0%（server，与 guard 逐条一致）
- `npm run build` → 生产构建绿
- 粘贴文案实测：`多肉…每天浇水` → 识别多肉+判 wrong/sev3；无植物名文案 → 诚实降级"未知植物"+uncertain

## 追加：百炼真模型已接 + 选型实测（2026-05-30 早）

夜里那版接通了真 Coze（`runCozeWorkflow`）+ `extractClaims`；我用百炼把 5 个模型横扫了一遍（`scripts/bench-llm.mjs`，18 案例 × 2 跑）：

| 模型 | 准确率 | 误伤率(第一红线) | 延迟 | 结论 |
| --- | --- | --- | --- | --- |
| **qwen-max** | 100%/100% | 0%/0% | ~1.1s | ✅ **已设为默认** |
| qwen3-max | 100%/100% | 0%/0% | ~1.15s | ✅ 等质量备选 |
| qwen-plus | 94.4% | 5.6% | ~0.8s | ⚠️ 固定误伤1条 |
| qwen-turbo | 88.9% | **11.1%** | ~0.4s | ❌ 破红线 |
| qwen-flash | 抖动 | 5.6~11.1% | ~0.6s | ❌ 不稳 |

- **甄别层只能用 qwen-max 级**：小模型一致把 correct 误判 wrong（绿萝/文竹），破误伤红线。qwen-max 抽取质量也最好（语义去重）。
- **本机已就绪**：`.env.local`（gitignore）已写 `qwen-max` + 百炼 key，`npm run dev` 直接走真模型。真实 server 端到端实测 **100%/0%**（平均 5.8s 含动画）。
- 复现/换模型对比：`node scripts/bench-llm.mjs <model...>`，明细落 `harness/results/bench-*.json`。

## 怎么处理这条分支

```bash
git log --oneline main..overnight/auto-improve   # 看全部改动
git diff main..overnight/auto-improve            # 看细节

# 满意就合：
git checkout main && git merge --no-ff overnight/auto-improve

# 想回滚（main 从未被动过，直接弃分支即可）：
git checkout main && git branch -D overnight/auto-improve
```

## 没碰的（需要你/密钥/素材，故意没做）

- 接真 Coze（Day-1 spike，需 `COZE_API_TOKEN`）— 但兜底路径已实测可用
- 接真 LLM（需 `LLM_API_KEY`）— 切换后跑 `npm run harness` 即出真实分数
- 像素精灵 sprite 素材替换、海报转视觉（文案已备好 `docs/poster-draft.md`）

> 我停在了无密钥可验证工作的天花板上，没有为了凑数去改不可验证的东西。代码是干净的。
