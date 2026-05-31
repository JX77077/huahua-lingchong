"use client";

import React from "react";
import type { PetState } from "@/lib/pet/state";

const PLANT_EMOJI: Record<string, string> = {
  多肉: "🌵", 绿萝: "🪴", 月季: "🌹", 君子兰: "🌷", 发财树: "🌳",
  吊兰: "🌿", 茉莉: "🌼", 百合: "🌸", 栀子: "🤍", 文竹: "🎍",
};

export default function Garden({
  state,
  highlightPlant,
}: {
  state: PetState;
  highlightPlant?: string | null;
}) {
  const spring = state.codex_progress["spring_flowers"] ?? "0/5";
  const [have, total] = spring.split("/").map(Number);
  const pct = total ? (have / total) * 100 : 0;

  return (
    <div className="pixel-card p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-pixel text-[11px] text-leaf-900 min-[380px]:text-xs">我的小花园</span>
        <span className="text-xs font-bold text-leaf-700">
          已学会 {state.learned_count} 种
        </span>
      </div>

      {/* 花园格子 */}
      <div className="mb-3 grid grid-cols-4 gap-2 min-[380px]:grid-cols-5">
        {state.garden.length === 0 && (
          <div className="col-span-4 py-3 text-center text-xs text-leaf-700/60 min-[380px]:col-span-5">
            还没有植物，分享视频解锁第一株吧～
          </div>
        )}
        {state.garden.map((p) => (
          <div
            key={p}
            className={`flex aspect-square flex-col items-center justify-center rounded-lg border-2 ${
              highlightPlant === p
                ? "plant-grow border-leaf-500 bg-leaf-100 shadow-[2px_2px_0_#2c4d12]"
                : "border-leaf-300 bg-leaf-50"
            }`}
          >
            <span className="text-xl min-[380px]:text-2xl">{PLANT_EMOJI[p] ?? "🌱"}</span>
            <span className="max-w-full truncate px-1 text-[10px] text-leaf-700">{p}</span>
          </div>
        ))}
      </div>

      {/* 春日花谱进度 */}
      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-bold text-leaf-700">
          <span>📖 春日花谱</span>
          <span>{spring}</span>
        </div>
        <div className="progress-track h-4">
          <div className="progress-fill h-full" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}
