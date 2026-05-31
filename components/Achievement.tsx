"use client";

import React from "react";
import type { Achievement as Ach } from "@/lib/contract";

// 养成反馈条：解锁新植物 / 集齐里程碑（现场必触发的获得感时刻）。
export default function Achievement({ ach }: { ach: Ach }) {
  if (ach.milestone_triggered) {
    return (
      <div className="pixel-card animate-pop overflow-hidden">
        <div className="bg-gradient-to-r from-amber-400 to-leaf-500 px-4 py-4 text-center text-white">
          <div className="font-pixel text-sm">🎉 集齐「{ach.milestone_name}」！</div>
          <div className="mt-2 text-sm">
            精灵花园绽放，解锁合成动画 ✨🌸✨
          </div>
          <div className="mt-1 text-xs opacity-90">图鉴 {ach.garden_progress} 全收集</div>
        </div>
      </div>
    );
  }

  if (ach.new_plant_unlocked) {
    return (
      <div className="pixel-card animate-pop bg-leaf-50 p-3 text-center">
        <div className="text-sm font-bold text-leaf-900">
          🌱 图鉴 +1：解锁「{ach.new_plant_unlocked}」
        </div>
        <div className="mt-0.5 text-xs text-leaf-700">
          春日花谱 {ach.garden_progress}，再学一种就集齐！
        </div>
      </div>
    );
  }

  return null;
}
