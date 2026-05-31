"use client";

import React from "react";
import PixelSprite from "./PixelSprite";

export type PetMood =
  | "idle"
  | "thinking"
  | "happy"
  | "alert"
  | "serious"
  | "celebrate"
  | "wilting";

// 每种心情对应一段贴合情绪的专属动作。
const MOOD_ANIM: Record<PetMood, string> = {
  idle: "pet-idle",
  thinking: "pet-think",
  happy: "pet-happy",
  alert: "pet-alert",
  serious: "pet-serious",
  celebrate: "pet-celebrate",
  wilting: "animate-droop",
};

// 像素灵宠舞台：PixelSprite（网格角色）+ 心情动画 + 氛围特效。
export default function Pet({ mood = "idle" }: { mood?: PetMood }) {
  const anim = MOOD_ANIM[mood] ?? "pet-idle";

  return (
    <div className="relative flex h-40 w-40 items-center justify-center min-[380px]:h-48 min-[380px]:w-48">
      {(mood === "happy" || mood === "celebrate") && <Sparkles />}
      {mood === "celebrate" && <Confetti />}

      <div className={anim}>
        <PixelSprite mood={mood} />
      </div>

      {/* 研读时的放大镜道具 */}
      {mood === "thinking" && (
        <div
          className="absolute right-3 top-8 text-2xl animate-float"
          style={{ animationDuration: "1.4s" }}
        >
          🔍
        </div>
      )}
      {/* 严肃/惊讶时的感叹气泡 */}
      {(mood === "serious" || mood === "alert") && (
        <div className="absolute right-4 top-6 animate-pop text-2xl font-black text-red-500">!</div>
      )}
    </div>
  );
}

function Sparkles() {
  return (
    <>
      {["top-2 left-4", "top-8 right-3", "bottom-14 left-2"].map((pos, i) => (
        <span
          key={i}
          className={`absolute ${pos} text-lg animate-sparkle`}
          style={{ animationDelay: `${i * 0.3}s` }}
        >
          ✨
        </span>
      ))}
    </>
  );
}

function Confetti() {
  const bits = ["🌸", "🎉", "🌿", "⭐", "🌼", "🎊"];
  return (
    <>
      {bits.map((b, i) => (
        <span
          key={i}
          className="absolute text-lg animate-float"
          style={{
            left: `${8 + i * 15}%`,
            top: `${(i % 3) * 16}%`,
            animationDelay: `${i * 0.2}s`,
            animationDuration: "1.6s",
          }}
        >
          {b}
        </span>
      ))}
    </>
  );
}
