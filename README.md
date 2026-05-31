# 像素精灵 · 养花第二大脑 🌱

抖音养花视频 → 可执行养护方案 + 真伪甄别 + 画面识别 + 像素精灵养成。
24h 黑客松项目（抖音 AI 创变者计划·温州站·赛道二）。

## 快速开始

```bash
npm install
npm run dev        # http://localhost:3000
```

打开首页，点「🌵 多肉养护(明星案例)」体验完整闭环。

```bash
npm run harness    # 跑 M2 甄别评测（需 dev 在跑）
```

## 文档

| 文档 | 用途 |
|------|------|
| [项目简介.md](./项目简介.md) | 评审初评第一眼看的（为什么做/做了什么/未来规划） |
| [RUNBOOK.md](./RUNBOOK.md) | 开发上手 + 接 Coze/LLM 步骤 + 代码地图 |
| [PRD.md](./PRD.md) | 完整产品定义 + 优先级铁律 + 90秒脚本 |
| [spec.md](./spec.md) | 模块划分 + 契约 A/B |
| [harness.md](./harness.md) | M2 评测设计 + 三条红线 |
| [DESIGN-养花灵宠-aligned-20260529.md](./DESIGN-养花灵宠-aligned-20260529.md) | 设计对齐（M2 两层甄别决策） |

## 现状

P0 全链路打通，全程 mock 数据驱动可跑。M2 harness 10/10 通过（mock）。
明天开赛只需接真 Coze（M1）+ 接真 LLM（M2），见 RUNBOOK 第 4 节。

## 技术栈

Next.js 14 全栈（前端 + API routes）· TypeScript · Tailwind · Python harness ·
LLM 可插拔（mock / OpenAI 兼容协议：豆包·百炼·OpenAI）。
