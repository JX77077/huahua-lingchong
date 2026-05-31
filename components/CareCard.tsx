"use client";

import React, { useState } from "react";
import type { CarePlan } from "@/lib/contract";

const ROWS: { key: keyof CarePlan; icon: string; label: string }[] = [
  { key: "watering", icon: "💧", label: "浇水" },
  { key: "light", icon: "☀️", label: "光照" },
  { key: "fertilizer", icon: "🌱", label: "施肥" },
  { key: "repotting", icon: "🪴", label: "换盆" },
];

// 卡1 养护方案（绿）：浇水/光照/施肥/换盆 四宫格。
export default function CareCard({
  plantName,
  plan,
  onAction,
}: {
  plantName: string;
  plan: CarePlan;
  onAction?: (msg: string) => void;
}) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="pixel-card overflow-hidden border-leaf-500">
      <div className="bg-leaf-500 px-3 py-2 text-white sm:px-4">
        <span className="font-pixel text-[11px] leading-relaxed min-[380px]:text-xs">🌿 {plantName} 养护方案</span>
      </div>

      <div className="grid grid-cols-1 gap-px bg-leaf-100 min-[380px]:grid-cols-2">
        {ROWS.map((r) => (
          <div key={r.key} className="bg-[#fffdf7] p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-leaf-700">
              <span className="text-base">{r.icon}</span>
              {r.label}
            </div>
            <div className="mt-1 break-words text-sm leading-snug">{plan[r.key]}</div>
          </div>
        ))}
      </div>

      <div className="p-3">
        <button
          disabled={saved}
          onClick={() => {
            setSaved(true);
            onAction?.("📖 已存进养护手册");
          }}
          className="pixel-btn min-h-11 w-full bg-leaf-500 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {saved ? "✓ 已存进养护手册" : "📖 保存到养护手册"}
        </button>
      </div>
    </div>
  );
}
