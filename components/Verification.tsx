"use client";

import React, { useState } from "react";
import type { VerificationItem } from "@/lib/contract";

// 三种 verdict 的视觉区分；severity>=3 的 wrong 走"谣言/严肃"强提示。
function style(item: VerificationItem) {
  if (item.verdict === "correct") {
    return { icon: "✅", border: "border-leaf-500", bg: "bg-leaf-50", tag: "靠谱", tagBg: "bg-leaf-500" };
  }
  if (item.verdict === "wrong") {
    const serious = (item.severity ?? 1) >= 3;
    return serious
      ? { icon: "⛔", border: "border-red-500", bg: "bg-red-50", tag: "谣言·当心", tagBg: "bg-red-500" }
      : { icon: "⚠️", border: "border-amber-500", bg: "bg-amber-50", tag: "有误", tagBg: "bg-amber-500" };
  }
  return { icon: "❓", border: "border-gray-300", bg: "bg-gray-50", tag: "待确认", tagBg: "bg-gray-400" };
}

// 卡2 甄别预警（红·差异化核心）：错误说法划掉，正确说法高亮。
export default function Verification({
  items,
  onAction,
}: {
  items: VerificationItem[];
  onAction?: (msg: string) => void;
}) {
  const [remembered, setRemembered] = useState(false);
  if (items.length === 0) return null;
  const hasWrong = items.some((i) => i.verdict === "wrong");

  return (
    <div className={`pixel-card overflow-hidden ${hasWrong ? "border-red-500" : "border-leaf-500"}`}>
      <div className={`${hasWrong ? "bg-red-500" : "bg-leaf-500"} px-3 py-2 text-white sm:px-4`}>
        <span className="font-pixel text-[11px] min-[380px]:text-xs">⚠️ 真伪甄别</span>
      </div>
      <div className="space-y-2.5 p-3">
        {items.map((item, i) => {
          const s = style(item);
          const isWrong = item.verdict === "wrong";
          return (
            <div key={i} className={`rounded-lg border-2 ${s.border} ${s.bg} p-3`}>
              <div className="flex flex-col gap-2 min-[380px]:flex-row min-[380px]:items-start min-[380px]:justify-between">
                <div className="flex min-w-0 items-start gap-2 text-sm font-bold">
                  <span className="shrink-0">{s.icon}</span>
                  <span className={`min-w-0 break-words ${isWrong ? "text-gray-500 line-through decoration-red-500 decoration-2" : "text-leaf-900"}`}>
                    视频说：{item.claim}
                  </span>
                </div>
                <span className={`pixel-chip ${s.tagBg} w-fit shrink-0 px-2 py-0.5 text-[10px] font-bold text-white`}>
                  {s.tag}
                </span>
              </div>
              {isWrong && item.correct && (
                <div className="mt-1.5 rounded-md bg-red-100 px-2 py-1.5 text-sm font-bold text-red-700">
                  ✔ 正确做法：{item.correct}
                </div>
              )}
              {item.source && (
                <div className="mt-1 text-[11px] text-leaf-700/70">
                  来源：{item.source}
                  {typeof item.confidence === "number" && ` · 置信度 ${(item.confidence * 100).toFixed(0)}%`}
                </div>
              )}
            </div>
          );
        })}
        {hasWrong && (
          <button
            disabled={remembered}
            onClick={() => {
              setRemembered(true);
              onAction?.("🛡️ 避坑 +1");
            }}
            className="pixel-btn min-h-11 w-full bg-red-500 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {remembered ? "✓ 记住了，避坑 +1" : "🛡️ 我记住了"}
          </button>
        )}
      </div>
    </div>
  );
}
