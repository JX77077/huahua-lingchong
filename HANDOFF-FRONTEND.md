# 前端交接 — 养花灵宠 UI 收尾任务
> 给前端队友 / AI 前端 agent 的完整上下文。直接复制本文件内容作为提示词。
> 截止：演示前（今天）。工程量估计：2-3 小时人工，或 30 分钟 CC。

---

## 一、项目一句话

把抖音养花视频分享给"像素精灵"，精灵帮你验证、结构化成养护方案，边学边养成精灵花园。

**演示关键路径**（90 秒内必须跑通）：
```
粘贴视频链接/文案 → 精灵"研读"动画(15-30s) → 5张卡片依次滑出 → 精灵花园+1株
```

---

## 二、后端现有 API（已全部就绪）

### 2.1 提交分析任务
```
POST /api/analyze
Body: { "video_url": "preset:case1_duorou_wrong", "user_id": "demo_user_01" }
返回: { "task_id": "abc123", "status": "processing" }
```

### 2.2 轮询结果（700ms 间隔，最多 80 次）
```
GET /api/result/{task_id}
```

**处理中**（前端展示研读动画）:
```json
{
  "status": "processing",
  "stage": "解析视频中" | "比对知识库中" | "生成养护方案中"
}
```

**完成**（前端渲染 5 张卡）:
```typescript
{
  status: "done",
  plant_name: string,           // "多肉"
  plant_recognized: boolean,    // 是否识别到植物
  care_plan: {                  // 卡1 养护方案
    watering: string,
    light: string,
    fertilizer: string,
    repotting: string
  },
  ingested_tips: string[],      // 卡2.5 知识录入（1-6条）
  source_count: number,         // 该植物累计喂养视频数
  visual_findings: [            // 卡3 画面侦探（可能为空数组）
    { timestamp: string, finding: string }
  ],
  achievement: {                // 养成结果（必有）
    new_plant_unlocked: string | null,
    garden_progress: string,    // "4/5"
    milestone_triggered: boolean,
    milestone_name?: string,
    pet_level_up?: boolean,     // WOW3 升级特效触发
    pet_stage?: "种子"|"发芽"|"小苗"|"开花"|"结果",
    learned_count?: number
  },
  next_todo?: {                 // 卡4 下一步待办（有植物时给）
    action: string,             // "记得给多肉浇水"
    due_in: string,             // "7-10 天后"
    reason?: string
  },
  knowledge_link?: {            // 卡5 知识关联（与已学植物有交集时给）
    related_to: string,
    relation: string
  },
}
```

### 2.3 宠物状态
```
GET  /api/pet?user_id=demo_user_01   → PetState + mood_now + stage
POST /api/pet { action: "reset" }    → 重置 demo 账号（演练用）
```

**PetState 形状**：
```typescript
{
  user_id: string,
  garden: string[],               // 已解锁植物列表
  codex_progress: { spring_flowers: "4/5" },
  pet_mood: "idle"|"happy"|"alert"|"serious"|"celebrate"|"wilting",
  learned_count: number,
  last_active?: number,           // 时间戳，今日没活跃→wilting
  mood_now: PetMood,              // 当前展示心情（含 wilting 判断）
  stage: "种子"|"发芽"|"小苗"|"开花"|"结果"
}
```

---

## 三、前端现有组件（已实现，可直接用）

| 组件 | 文件 | 状态 | 用途 |
|------|------|------|------|
| PixelSprite | `components/PixelSprite.tsx` | ✅ | SVG 像素灵宠，6表情+蔫态 |
| Pet | `components/Pet.tsx` | ✅ | 灵宠舞台，mood 驱动动画 |
| CareCard | `components/CareCard.tsx` | ✅ | 卡1 养护方案四宫格 |
| IngestedCard | `components/IngestedCard.tsx` | ✅ | 卡2.5 知识录入展示 |
| VisualDetective | `components/VisualDetective.tsx` | ✅ | 卡3 画面侦探 |
| NextTodo | `components/NextTodo.tsx` | ✅ | 卡4 下一步待办 |
| KnowledgeLink | `components/KnowledgeLink.tsx` | ✅ | 卡5 知识关联 |
| Achievement | `components/Achievement.tsx` | ✅ | 养成反馈条 |
| Garden | `components/Garden.tsx` | ✅ | 花园视图 |
| KnowledgeGraph | `components/KnowledgeGraph.tsx` | ✅ | 知识网 SVG |
| ShareInput | `components/ShareInput.tsx` | ✅ | 链接输入栏 |

设计系统（`app/globals.css`）：
- `.pixel-card`：像素风卡片（#fffdf7 底色，3px 深绿 border，4px 投影）
- `.pixel-btn`：按下有位移反馈的像素风按钮
- `.pixel-chip`：圆角标签
- `.card-enter`：卡片从下滑入（`animationDelay` 驱动依次出现）
- `.animate-droop`：蔫态慢摇 + 去饱和
- `.levelup-burst`：升级粒子喷发
- `.plant-grow`：新植物种子→发芽缩放动画
- `.feed-float`：喂养气泡上浮消失
- 颜色：`leaf-900/700/500/300/100`（深绿到浅绿），`amber-400`（里程碑金色）

---

## 四、需要前端完成的任务（今日）

### P0 — 卡片顺序确认

演示期望的卡片出场顺序（从上到下）：

```
① Achievement（养成反馈，最先给成就感）
② CareCard（养护方案）
③ IngestedCard（知识已录入图鉴）
④ VisualDetective（画面侦探，有则展示）
⑤ NextTodo（下一步待办）
⑥ KnowledgeLink（知识关联，有则展示）
```

每张卡用 `card-enter` 类 + `animationDelay: i * 0.15s` 依次滑入。当前 `page.tsx` 第 125-155 行需对照上面顺序微调。

---

### P0 — 演示前端到端冒烟测试

跑这两个 preset，确认全链路无异常：

| 命令 | 期望 |
|------|------|
| `preset:case1_duorou_wrong` | 多肉，养护卡+知识录入+画面侦探+待办 |
| `preset:` 或随机文案 | 未识别植物时，CareCard 显示通用建议，不报错 |

---

### P1 — 两个 WOW 点检查

**WOW1 画面侦探**（技术惊艳）：
- VisualDetective 卡展示"我在 1:23 看到了你没注意的——" 
- 确认组件渲染时间戳和 finding 字段，侦探语气

**WOW2 即时养成**（情感惊艳）：
- `result.achievement.pet_level_up === true` → 顶部 `levelup-burst` 特效已有（`page.tsx:184`）
- 确认 `milestone_triggered` 时 Pet mood 切 `"celebrate"` + 金色Achievement卡出现

---

### P1 — wilting 蔫态视觉

当 `pet.mood_now === "wilting"` 时：
- 精灵走 `animate-droop` 动画（已有 CSS）
- 对话气泡文案："我有点想长大了…喂我点知识吧 🥺"（已有）
- 顶栏 stageLabel chip 颜色变灰（可选，低优）

---

### P2 — 知识图谱可点击（可选）

`KnowledgeGraph` 当前 SVG 已渲染节点和连线，节点是静态的。  
P1 优化：点击某植物节点，浮出该植物的 care_plan 摘要（从 `/api/query?plant=多肉` 取）。  
P2 以下可不做，演示时口头讲"V2 升级"。

---

## 五、完成标准（验收清单）

上场前过一遍：

```
□ npm run dev → localhost:3000 正常启动
□ npm run build → 构建通过（无 TypeScript 报错）
□ 4-6张卡片按顺序依次滑入，animationDelay 有节奏感（不是同时出现）
□ Pet 情绪：idle→thinking→happy/celebrate 随流程切换正确
□ 图鉴进度顶栏正确显示（如 "4/5"）
□ 精灵蔫态（wilting）：重置 demo 账号后，昨天进度显示蔫态 ← 现场演练用
□ "重置 demo 账号" 按钮有效（POST /api/pet { action: "reset" }）
□ 移动端 max-w-md 下无横向滚动条、字体不溢出
```

---

## 六、红线（不能破）

1. **不引入新 npm 依赖**（framer-motion、react-spring 等）——24小时稳定优先
2. **不改 `lib/contract.ts` 里的类型**——前后端共享契约，改了两边都要同步
3. **改完跑一次 `npm run build`**——确认无编译报错再提交

---

## 七、本地跑法

```bash
cd /Users/jx/养花灵宠
npm install
npm run dev    # http://localhost:3000
```

预设 demo 账号（`demo_user_01`）初始状态：春日花谱 4/5，差一株"多肉"集齐。  
分享 `preset:case1_duorou_wrong`（多肉案例）即触发里程碑 → 精灵 celebrate 🎉

---

## 八、快问快答

**Q: 像素精灵要换成真素材吗？**  
A: `PixelSprite.tsx` 是 SVG 规则生成，6 个表情已完整，演示用没问题。有 Lottie/PNG sprite 素材的话可以直接替换 `Pet.tsx` 里的 `<PixelSprite>` 标签，mood 接口不变。

**Q: 知识图谱要做交互吗？**  
A: P2，演示时口头讲"V2 升级计划"即可，不占开发时间。

---

*后端负责人：Felix | 版本：2026-05-30 | 分支：overnight/auto-improve*
