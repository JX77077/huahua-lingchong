"use client";

import React, { useState, useEffect } from "react";
import type { Stage } from "@/lib/contract";
import KnowledgeGraph from "./KnowledgeGraph";

// ============================================================================
// AI 研读剧场 — 替代枯燥进度条，把 15-30s 等待变成「看故事」体验。
// 三幕结构 + 滚动发现词条 + 知识节点涌现，让用户感受到 AI 在认真工作。
// ============================================================================

const STEPS = [
  { key: "解析视频中", label: "看视频", icon: "📺" },
  { key: "比对知识库中", label: "查图鉴", icon: "📚" },
  { key: "生成养护方案中", label: "出方案", icon: "✍️" },
] as const;

const MESSAGES: Record<string, string[]> = {
  "解析视频中": [
    "📺 逐帧扫描视频内容...",
    "🔍 提取画面与字幕信息...",
    "🌿 识别植物特征中...",
    "🎬 分析博主口播内容...",
    "📷 捕获画面里的细节...",
  ],
  "比对知识库中": [
    "📚 翻查《园艺养护全书》...",
    "🔬 比对权威种植标准...",
    "⚠️ 发现可疑说法！核实中...",
    "✅ 确认靠谱养护建议...",
    "🌱 匹配植物习性数据...",
    "📖 核查施肥浇水规律...",
  ],
  "生成养护方案中": [
    "✍️ 整理浇水时间表...",
    "☀️ 计算最佳光照方案...",
    "📅 生成 7 天养护计划...",
    "🪴 完善植物档案...",
    "💚 即将完成，稍等片刻...",
  ],
};

const COUNTDOWN_START = 25;

export default function AIThinkingTheater({ stage }: { stage: Stage }) {
  const [msgIdx, setMsgIdx] = useState(0);
  const [visible, setVisible] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_START);

  const messages = MESSAGES[stage] ?? MESSAGES["解析视频中"];
  const stepIdx = Math.max(0, STEPS.findIndex((s) => s.key === stage));

  // 切 stage 时重置消息
  useEffect(() => {
    setMsgIdx(0);
    setVisible(true);
  }, [stage]);

  // 倒计时：25s 起，每秒 -1，到 0 停（只挂一次，整段研读共享）
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s <= 0 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // 每 2.4s 切一条发现词条，fade 过渡
  useEffect(() => {
    const timer = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setMsgIdx((i) => (i + 1) % messages.length);
        setVisible(true);
      }, 220);
    }, 2400);
    return () => clearInterval(timer);
  }, [messages.length, stage]);

  const currentMsg = messages[msgIdx];

  return (
    <div className="mt-3 flex flex-col gap-2">
      {/* ── 三幕进度步骤 ── */}
      <div className="pixel-card overflow-hidden">
        <div className="flex items-center justify-between bg-leaf-50 px-3 py-3">
          {STEPS.map((s, i) => {
            const done = i < stepIdx;
            const active = i === stepIdx;
            return (
              <React.Fragment key={s.key}>
                <div className="flex flex-col items-center gap-1">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-lg leading-none transition-all ${
                      active
                        ? "scale-110 border-leaf-900 bg-leaf-500 text-white shadow-[2px_2px_0_#1a3309]"
                        : done
                        ? "border-leaf-400 bg-leaf-100 text-leaf-400"
                        : "border-dashed border-leaf-300 bg-transparent text-leaf-300"
                    }`}
                  >
                    {done ? "✓" : s.icon}
                  </span>
                  <span
                    className={`font-pixel text-[8px] ${
                      active ? "text-leaf-900" : done ? "text-leaf-400" : "text-leaf-300"
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div
                    className={`mx-1.5 h-0.5 flex-1 rounded ${
                      done ? "bg-leaf-400" : "bg-leaf-200"
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* ── 高对比发现词条 panel（深色全宽）── */}
        <div className="bg-[#1a3309] px-4 py-3.5">
          <div className="flex min-h-[56px] items-center gap-3">
            <span className="ai-pulse-dot" />
            <span
              className="text-base font-bold leading-snug text-white transition-opacity duration-200"
              style={{ opacity: visible ? 1 : 0 }}
            >
              {currentMsg}
            </span>
          </div>
          <div className="mt-1.5 text-xs font-medium text-leaf-200/80">
            预计还需 {Math.max(0, Math.round(secondsLeft))}s...
          </div>
        </div>
      </div>

      {/* ── 知识节点实时涌现 ── */}
      <div className="pixel-card overflow-hidden p-2.5">
        <div className="mb-1.5 font-pixel text-[9px] text-purple-700">
          🔬 知识概念涌现中
        </div>
        <KnowledgeGraph plants={[]} scanning={true} compact={true} />
      </div>
    </div>
  );
}
