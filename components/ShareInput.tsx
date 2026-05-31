"use client";

import React, { useState } from "react";

const PRESETS = [
  { id: "preset:multi_succulent", label: "🌵 多肉养护(明星案例)", star: true },
  { id: "case3_yueji_wrong", label: "🌹 月季施肥" },
  { id: "case2_lvluo_correct", label: "🪴 绿萝养护" },
  { id: "case10_wenzhu_visual", label: "🎍 文竹(画面识别)" },
];

export default function ShareInput({
  disabled,
  onSubmit,
}: {
  disabled: boolean;
  onSubmit: (videoUrl: string) => void;
}) {
  const [text, setText] = useState("");

  return (
    <div className="pixel-card p-3 sm:p-4">
      <p className="mb-2 text-sm font-bold text-leaf-900">
        把刷到的养花视频分享给我吧 👇
      </p>

      <div className="mb-3 grid grid-cols-2 gap-2 min-[430px]:flex min-[430px]:flex-wrap">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            disabled={disabled}
            onClick={() => onSubmit(p.id)}
            className={`pixel-chip min-h-10 px-2 py-1.5 text-[11px] font-bold leading-snug min-[380px]:px-3 min-[380px]:text-xs ${
              p.star ? "bg-leaf-300" : "bg-white"
            } disabled:opacity-40`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 min-[380px]:flex-row">
        <input
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          placeholder="粘贴抖音链接或视频文案…"
          className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-leaf-900 px-3 py-2 text-sm outline-none focus:bg-leaf-50"
        />
        <button
          disabled={disabled || !text.trim()}
          onClick={() => onSubmit(text.trim())}
          className="pixel-btn min-h-11 bg-leaf-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-40 min-[380px]:shrink-0"
        >
          研读
        </button>
      </div>
      <p className="mt-2 text-[11px] text-leaf-700/70">
        实时解析约需 20-30 秒，研读动画里精灵正在认真看画面 🔍
      </p>
    </div>
  );
}
