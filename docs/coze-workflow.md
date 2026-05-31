# Coze 工作流搭建蓝图 — M1 视频解析「眼睛」

> 用途：在 coze.cn 从零搭出 M1 工作流，发布成 API，接进后端 `parseViaCoze()`。
> 边界铁律：**Coze 只把视频看懂变文字，不做甄别、不抽 claims**。甄别(M2)、claims 抽取、养成(M4)全在后端——这是「纯 Coze 工作流做不出来」的护城河，别让 Coze 越界。

---

## 一、契约（两端钉死，先约定再搭）

### 入参（开始节点）
| 变量名 | 类型 | 说明 |
|--------|------|------|
| `video_url` | String | 抖音分享链接（已验证可取流） |

> ⚠️ 变量名**必须**是 `video_url`，与后端 `parameters: { video_url }` 一致，否则联调取不到值。

### 出参（结束节点）
```json
{
  "transcript": "视频字幕/口播全文",
  "frames": [
    { "timestamp": "1:23", "finding": "肥料：奥绿318S 缓释肥（画面出现，口播未提及）" }
  ],
  "duration_sec": 38,
  "plant_hint": "多肉"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `transcript` | String | ✅ | 字幕+口播全文，**非空**是验收红线 |
| `frames` | Array<{timestamp, finding}> | ✅(可空数组) | 画面识别到、但口播没念的信息（肥料牌子/品种）。这是演示 wow 点 |
| `duration_sec` | Number | ✅ | 视频时长秒，决定是否预缓存 |
| `plant_hint` | String | ⬜ | 顺手识别的植物名；给了后端直接用，不给后端从 transcript 兜底探测 |

> 后端 `normalizeCozeOutput()` 做了字段别名容错（`transcript/subtitle/text`、`frames/visual_findings`、`finding/description/desc`），命名小变动不会立刻打架，但**以本表为准**最稳。

---

## 二、节点拓扑

```
┌─────────────┐
│  开始 Start  │  输入: video_url (String)
└──────┬──────┘
       ▼
┌──────────────────────────┐
│ ① 抖音链接解析（插件）      │  分享短链/口令 → 可直链视频 URL + 时长
│   coze 商店「抖音/视频解析」 │  （已验证可取流；若插件直接给字幕更省一步）
└──────┬───────────────────┘
       ▼
┌──────────────────────────┐
│ ② 豆包·视频理解（大模型）   │  视频 → 字幕(ASR) + 关键帧画面描述
│   多模态，输入视频URL+提示词 │
└──────┬───────────────────┘
       ▼
┌──────────────────────────┐
│ ③ 代码节点 / LLM 节点 整形 │  把②的原始输出收口成出参 JSON
│   组装 {transcript,frames, │  （纯结构化，不做对错判断）
│        duration_sec,plant} │
└──────┬───────────────────┘
       ▼
┌─────────────┐
│  结束 End    │  输出: transcript, frames, duration_sec, plant_hint
└─────────────┘
```

> 若①的解析插件已经直接返回字幕，②可只负责「抽帧画面识别」，①+② 各管 M1a(字幕,可靠) / M1b(画面,增强)——与 DESIGN 第136行的 M1a/M1b 拆分对齐。

---

## 三、节点配置要点

### ② 豆包·视频理解 — 提示词
让模型同时产出三样，但**只描述、不判断对错**：

```
你是视频内容理解助手。对这条养花视频，输出三部分：
1. transcript：完整字幕/口播文字，保留作者原话，不改写不评价。
2. frames：画面里出现、但口播没有念出来的关键物体（肥料牌子、植物品种、工具），
   每条带时间戳，格式 {"timestamp":"分:秒","finding":"描述"}。没有则空数组。
3. plant_hint：视频主要讲的植物名（如「多肉」「绿萝」），认不出留空。

铁律：只客观描述你看到/听到的，绝不判断养护建议的对错（对错由下游负责）。
```

### ③ 整形节点（推荐用代码节点，确定性高）
把②的输出映射成出参 JSON。代码节点（JS）示意：

```javascript
async function main({ params }) {
  const v = params.video || {};       // ② 的输出
  return {
    transcript: String(v.transcript || ""),
    frames: Array.isArray(v.frames) ? v.frames.map(f => ({
      timestamp: String(f.timestamp || ""),
      finding: String(f.finding || "")
    })).filter(f => f.finding) : [],
    duration_sec: Number(v.duration_sec || params.duration || 0),
    plant_hint: v.plant_hint || ""
  };
}
```

---

## 四、发布 + 拿凭证

1. 工作流右上角 **发布** → 选「作为 API/工作流」发布。
2. 记下 **workflow_id**（URL 或发布弹窗里）。
3. coze.cn → 扫码登录 → 个人设置 → **API 授权** → 新建 **个人访问令牌(PAT)**，勾选工作流执行权限，复制 token。
4. 把两个值给后端（见下）。

---

## 五、接进后端（已实现，填 env 即生效）

接入点：`lib/engine/parse.ts` 的 `parseViaCoze()` → `runCozeWorkflow()`。**代码已写好**，设环境变量即从 mock/降级切到真 Coze，无需改代码。

本地 `.env.local`（或 Vercel 控制台环境变量）：
```bash
COZE_API_TOKEN=pat_xxxxxxxx        # 第四步的 PAT
COZE_WORKFLOW_ID=7xxxxxxxxxxxxxxx  # 第四步的 workflow_id
# COZE_API_BASE=https://api.coze.cn # 可选，默认即国内站；国际站填 api.coze.com
```

设了之后：
- 后端 POST `https://api.coze.cn/v1/workflow/run`，body `{workflow_id, parameters:{video_url}}`。
- 解析返回的 `data`（JSON 字符串）→ `normalizeCozeOutput()` 容错映射 → `ParsedVideoFull`。
- claims 由后端 `extractClaims()` 从 transcript 抽（不在 Coze 做）。
- 60s 超时保护；失败抛错 → task runner 标 `error` → 前端弹「我没看清，把文案贴给我？」。

---

## 六、联调验收清单

- [ ] 真实抖音养花链接 → `transcript` 非空且内容相关（M1 红线）
- [ ] 单条解析 < 30s（超了 demo 走预缓存）
- [ ] `frames` 至少在「文竹/多肉」案例上识别出画面肥料/品种（wow 点）
- [ ] `duration_sec` 数值正确
- [ ] 设 env 后 `npm run dev`，前端分享链接 → 走真 Coze；不设 → 自动降级粘贴文案
- [ ] Coze 故意填错 workflow_id → 前端优雅显示 error，不白屏

---

## 七、降级预案（DESIGN 标的唯一翻车级风险已缓解）

| 情况 | 行为 |
|------|------|
| 没配 token | 后端把输入当「粘贴文案」处理，植物名探测 + 启发式 claims，甄别照常可用 |
| 配了但取流失败/超时 | 抛错 → 前端「把文案贴给我？」文本框（非报错弹窗） |
| 现场网络差 | 关键 demo 走 `fixtures/videos.json` 预缓存（`preset:multi_succulent` 等），秒出不依赖网络 |
