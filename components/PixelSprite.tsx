"use client";

import React, { useMemo } from "react";
import type { PetMood } from "./Pet";

// ============================================================================
// 像素网格灵宠（纯 SVG·零素材·规则化对称生成）。
// 设计：陶盆小芽精灵 — 圆胖绿身 + 顶芽 + 大眼 + 腮红，6 表情 + 蔫态。
// 后续可替换：若有 sprite sheet/Lottie 素材，把本组件换成 <img>/Lottie 即可，
// Pet.tsx 的 mood 接口不变。
// ============================================================================

const COLS = 18;
const ROWS = 21;
const PX = 9; // 每格渲染像素（9×18=162px 宽，比7×18=126px 更显眼）

const C = {
  out: "#22451a",
  body: "#74c244",
  hi: "#a8e069",
  sh: "#54a02f",
  cheek: "#ff9bb0",
  white: "#ffffff",
  eye: "#1d3812",
  stem: "#4f9a2a",
  leaf: "#8ad94f",
  pot: "#d08a52",
  potHi: "#e3ac7c",
  potDark: "#9c5d30",
  rim: "#dd9c63",
  mouth: "#a23b3b",
};

type Grid = (string | null)[][];

function build(mood: PetMood): Grid {
  const g: Grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const set = (x: number, y: number, c: string | null) => {
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS) g[y][x] = c;
  };

  // ── 顶芽（茎 + 两片叶）──
  set(8, 4, C.stem); set(9, 4, C.stem);
  set(8, 3, C.stem); set(9, 3, C.stem);
  // 左叶
  set(6, 2, C.leaf); set(7, 2, C.leaf); set(7, 3, C.leaf); set(6, 3, C.out); set(5, 2, C.out);
  // 右叶
  set(11, 2, C.leaf); set(10, 2, C.leaf); set(10, 3, C.leaf); set(11, 3, C.out); set(12, 2, C.out);

  // ── 身体（圆角块，规则生成，左右对称）──
  const bx0 = 2, bx1 = 15, by0 = 5, by1 = 15;
  const W = bx1 - bx0, H = by1 - by0, R = 3;
  const inside = (x: number, y: number) => {
    if (x < bx0 || x > bx1 || y < by0 || y > by1) return false;
    const lx = x - bx0, ly = y - by0;
    const inCorner =
      (lx < R && ly < R) || (lx > W - R && ly < R) ||
      (lx < R && ly > H - R) || (lx > W - R && ly > H - R);
    if (!inCorner) return true;
    const cx = lx < R ? R : W - R;
    const cy = ly < R ? R : H - R;
    return (lx - cx) ** 2 + (ly - cy) ** 2 <= R * R + 1;
  };
  for (let y = by0; y <= by1; y++)
    for (let x = bx0; x <= bx1; x++) if (inside(x, y)) set(x, y, C.body);
  // 描边要基于生成完成的身体快照计算，避免遍历时把深色描边一路向内传播。
  const bodyMask = g.map((row) => row.map((c) => c === C.body));
  // 描边：身体格的四邻有非身体 → 边
  const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = by0; y <= by1; y++)
    for (let x = bx0; x <= bx1; x++)
      if (bodyMask[y][x] && nb.some(([dx, dy]) => !bodyMask[y + dy]?.[x + dx]))
        set(x, y, C.out);
  // 高光（左上） + 底部阴影
  for (let y = by0 + 1; y <= by0 + 2; y++)
    for (let x = bx0 + 2; x <= bx0 + 4; x++) if (g[y][x] === C.body) set(x, y, C.hi);
  for (let x = bx0 + 2; x <= bx1 - 2; x++) if (g[by1 - 1][x] === C.body) set(x, by1 - 1, C.sh);

  // ── 腮红（开心/待命/庆祝时）──
  if (mood === "happy" || mood === "idle" || mood === "celebrate") {
    set(4, 11, C.cheek); set(5, 11, C.cheek);
    set(12, 11, C.cheek); set(13, 11, C.cheek);
  }

  // ── 眼睛（左 6 / 右 11，对称，中心 8.5）──
  const eye = (ex: number, ey: number, side: -1 | 1) => {
    if (mood === "happy" || mood === "celebrate") {
      // 弯月笑眼 ^
      set(ex, ey + 1, C.out); set(ex + 1, ey, C.out);
      if (side === 1) { set(ex, ey, C.out); set(ex + 1, ey + 1, null); }
    } else if (mood === "serious") {
      // 怒眉斜线（向内下）
      if (side === -1) { set(ex, ey, C.out); set(ex + 1, ey + 1, C.out); }
      else { set(ex, ey + 1, C.out); set(ex + 1, ey, C.out); }
    } else if (mood === "wilting") {
      // 半闭（低平线）
      set(ex, ey + 2, C.out); set(ex + 1, ey + 2, C.out);
    } else {
      // 圆眼：白底 + 瞳 + 高光
      set(ex, ey, C.white); set(ex + 1, ey, C.white);
      set(ex, ey + 1, C.white); set(ex + 1, ey + 1, C.white);
      if (mood === "alert") { set(ex, ey + 2, C.white); set(ex + 1, ey + 2, C.white); }
      set(ex, ey + 1, C.eye); // 瞳
      set(ex + 1, ey, C.white); // 高光
    }
  };
  eye(6, 8, -1);
  eye(11, 8, 1);

  // ── 嘴 ──
  if (mood === "happy" || mood === "celebrate") {
    set(7, 12, C.out); set(8, 13, C.mouth); set(9, 13, C.mouth); set(10, 12, C.out);
  } else if (mood === "alert") {
    set(8, 12, C.out); set(9, 12, C.out); set(8, 13, C.mouth); set(9, 13, C.mouth);
  } else if (mood === "serious") {
    set(7, 12, C.out); set(8, 12, C.out); set(9, 12, C.out); set(10, 12, C.out);
  } else if (mood === "wilting") {
    set(7, 13, C.out); set(8, 12, C.out); set(9, 12, C.out); set(10, 13, C.out);
  } else {
    set(8, 12, C.out); set(9, 12, C.out); set(8, 13, C.mouth); // 小微笑
  }

  // ── 陶盆 ──
  for (let x = 3; x <= 14; x++) set(x, 16, C.rim);     // 盆沿
  set(2, 16, C.out); set(15, 16, C.out);
  const potRows = [
    { y: 17, x0: 4, x1: 13 },
    { y: 18, x0: 4, x1: 13 },
    { y: 19, x0: 5, x1: 12 },
    { y: 20, x0: 5, x1: 12 },
  ];
  for (const { y, x0, x1 } of potRows) {
    for (let x = x0; x <= x1; x++) set(x, y, y >= 19 ? C.potDark : C.pot);
    set(x0, y, C.out); set(x1, y, C.out);
    if (y === 17) { set(x0 + 1, y, C.potHi); set(x0 + 2, y, C.potHi); }
  }
  for (let x = 5; x <= 12; x++) set(x, 20, C.out); // 盆底边

  return g;
}

export default function PixelSprite({ mood = "idle" }: { mood?: PetMood }) {
  const grid = useMemo(() => build(mood), [mood]);
  return (
    <svg
      viewBox={`0 0 ${COLS * PX} ${ROWS * PX}`}
      width={COLS * PX}
      height={ROWS * PX}
      shapeRendering="crispEdges"
      className="h-full max-h-[147px] w-auto max-w-full overflow-visible drop-shadow-[2px_3px_0_rgba(34,69,26,0.25)]"
    >
      {grid.flatMap((row, y) =>
        row.map((c, x) =>
          c ? <rect key={`${x}-${y}`} x={x * PX} y={y * PX} width={PX} height={PX} fill={c} /> : null
        )
      )}
    </svg>
  );
}
