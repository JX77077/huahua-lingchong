# Harness 评测系统设计

> 只给一个模块做：M2 甄别+结构化引擎。
> 原因：它是唯一"输出不确定、质量需反复验证"的模块。其余 UI/动画是确定性模块，用 checklist 即可，不需要 harness。
> 24h 里时间宝贵，harness 只投在刀刃上。

---

## 为什么只给甄别模块做 Harness

| 模块 | 输出性质 | 需要 Harness? |
|------|---------|--------------|
| M2 甄别引擎 | 不确定（AI 判真伪可能错） | ✅ 必须 |
| M1 视频解析 | 半确定（Coze 黑盒） | 🟡 简单冒烟测试 |
| M3-M7 其余 | 确定（渲染/状态/动画） | ❌ checklist 即可 |

甄别模块如果判错（把对的养护说成错的），现场被评委当场抓到会非常尴尬。**这是产品可信度的核心，必须用评测量化它的质量。**

---

## 评测集设计

### 10 条测试视频（开赛初准备）

| # | 视频主题 | 埋的点 | 期望甄别结果 |
|---|---------|--------|------------|
| 1 | 多肉养护 | "每天浇水" | wrong（应7-10天） |
| 2 | 绿萝养护 | 正确的散射光建议 | correct |
| 3 | 月季施肥 | "大量施浓肥" | wrong（烧根） |
| 4 | 君子兰 | 正确的浇水频率 | correct |
| 5 | 发财树 | "暴晒促生长" | wrong（喜散光） |
| 6 | 吊兰 | 正确的繁殖方法 | correct |
| 7 | 百合 | 模糊/有争议的建议 | uncertain |
| 8 | 茉莉 | 正确的修剪建议 | correct |
| 9 | 栀子 | "黄叶就多浇水" | wrong（可能涝） |
| 10 | 文竹 | 画面有肥料牌子没念出 | 测画面识别 |

**5 条含错误 + 4 条正确 + 1 条画面识别测试。**

---

## 评测指标

```python
# 评测脚本伪代码（harness 核心）

test_cases = load_10_test_videos()
results = []

for case in test_cases:
    output = run_pipeline(case.video_url)  # 跑完整 M1→M3→M2
    results.append({
        "case_id": case.id,
        "expected": case.expected_verdict,
        "actual": output.verdict,
        "correct": output.verdict == case.expected_verdict,
        "false_alarm": (case.expected == "correct" and output.verdict == "wrong"),  # 误伤!
        "latency_sec": output.latency,
        "visual_hit": case.has_visual and output.visual_findings != []
    })

# 关键指标
accuracy = mean(r["correct"] for r in results)           # 目标 ≥80%
false_alarm_rate = mean(r["false_alarm"] for r in results)  # 目标 <10% 最关键
avg_latency = mean(r["latency_sec"] for r in results)    # 决定是否预缓存
visual_hit_rate = ...                                     # 画面识别命中
```

---

## 三条红线指标

| 指标 | 目标 | 不达标后果 |
|------|------|----------|
| **误伤率**（把对的说成错的） | **<10%** | 现场评委试一条正确视频被判错，可信度崩 |
| 甄别准确率 | ≥80% | 整体不可信 |
| 平均解析延迟 | 记录用 | >30s 则 demo 必须预缓存 |

**误伤率是第一红线。** 安全策略：M2 的 prompt 里强调"宁可标 uncertain 不可误判 correct 为 wrong"。

---

## 开发期使用方式（频繁评测）

```
每次改动 M2 的 prompt 或逻辑后：
  1. 跑 harness（10 条测试集）
  2. 看 3 条红线指标
  3. 误伤率 >10% → 立即调保守度，不准进下一阶段
  4. 记录这次改动的指标变化（简单 txt 表格即可）

频率：Phase 2 开发 M2 期间，每次 prompt 迭代都跑一次
```

**这就是"频繁给模块设计评测标准"的落地**——不是给每个模块都做框架，而是给最关键的甄别模块建一个 10 条测试集，每次改动都量化质量，确保不退化。

---

## 其余模块的"评测" = 冒烟 checklist

不值得做 harness，但每个模块完成时过一遍：

**M1 视频解析冒烟**：
- [ ] 真实抖音链接能解析
- [ ] 输出非空相关

**M5 精灵动画冒烟**：
- [ ] 3 状态切换正常
- [ ] 移动端正常

**端到端冒烟**（最重要，Phase 3 末跑）：
- [ ] 分享链接 → 出完整结果 < 30 秒
- [ ] 养成反馈正确触发
- [ ] 90 秒演示脚本能完整走通

---

## 时间投入预算

- 准备 10 条测试集：30 分钟（开赛初，和知识库种子一起做）
- 写 harness 脚本：30 分钟（简单 Python，跑测试集打分）
- 每次评测运行：5 分钟

**总投入 < 1.5 小时，但能保证甄别质量不翻车。这是 24h 里最值的投资。**
