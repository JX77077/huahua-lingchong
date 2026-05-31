"use client";

import React, { useEffect, useReducer, useRef, useState } from "react";

// 知识网可视化（纯 SVG·零依赖·力导向模拟）。
// 节点 = 已学植物 + 养护概念；边 = 植物与其相关概念。
// 运动：连线弹簧把相关节点相互吸引，节点间斥力互相排斥，靠太近碰撞反弹，
//       墙体反弹 + 微热扰动让整张网持续有"互相吸引又互相排斥"的碰撞活力。

// 静态 KB 的概念标签（10 种已知植物的预策展标签）。
const STATIC_PLANT_TAGS: Record<string, string[]> = {
  多肉: ["浇水", "光照", "烂根"],
  绿萝: ["光照", "浇水", "耐阴"],
  月季: ["施肥", "光照", "修剪"],
  君子兰: ["浇水", "施肥", "温度"],
  发财树: ["浇水", "光照", "烂根"],
  吊兰: ["浇水", "繁殖", "耐阴"],
  茉莉: ["光照", "施肥", "修剪"],
  百合: ["施肥", "光照", "种球"],
  栀子: ["施肥", "光照", "黄叶"],
  文竹: ["光照", "湿度", "浇水"],
};

export interface KbMemoryPlant {
  name: string;
  source_count: number;
  care_plan: {
    watering: string;
    light: string;
    fertilizer: string;
    repotting: string;
  };
}

/** 从 care_plan 文本关键词推导概念标签（memory KB 植物用）。 */
function deriveTagsFromCarePlan(plan: KbMemoryPlant["care_plan"]): string[] {
  const text = `${plan.watering} ${plan.light} ${plan.fertilizer} ${plan.repotting}`;
  const tags: string[] = ["浇水", "光照", "施肥"];
  if (/耐阴|耐半阴|半阴/.test(text)) tags.push("耐阴");
  if (/积水|烂根|怕涝/.test(text)) tags.push("烂根");
  if (/湿度|喷雾|湿润/.test(text)) tags.push("湿度");
  if (/温度|[℃°]/.test(text)) tags.push("温度");
  if (/修剪|剪/.test(text)) tags.push("修剪");
  if (/繁殖|扦插|叶插/.test(text)) tags.push("繁殖");
  if (/换盆/.test(text)) tags.push("换盆");
  return tags;
}

/** 合并静态 + memory KB，为每株植物产出概念标签映射。 */
function buildTagMap(
  plants: string[],
  kbMemory: KbMemoryPlant[]
): Record<string, string[]> {
  const memMap = new Map(kbMemory.map((e) => [e.name, e]));
  const tagMap: Record<string, string[]> = {};
  for (const p of plants) {
    if (STATIC_PLANT_TAGS[p]) {
      tagMap[p] = STATIC_PLANT_TAGS[p];
    } else {
      const mem = memMap.get(p);
      tagMap[p] = mem ? deriveTagsFromCarePlan(mem.care_plan) : ["浇水", "光照"];
    }
  }
  return tagMap;
}

const W = 320;
const CENTER = W / 2;
const PLANT_R = 18;
const CONCEPT_R = 16;

// ── 力学参数（针对 320 视口、~16 节点调过）──────────────────────
const REPULSION = 2600;
const SPRING_K = 0.015;
const REST_LEN = 58;
const CENTER_K = 0.02;
const COLLIDE_K = 0.45;
const COLLIDE_PAD = 4;
const DAMPING = 0.9;
const JITTER = 0.22;
const WALL_RESTITUTION = 0.7;
const SPEED_MAX = 3.2;

const BREATHE_AMP = 0.5;
const BREATHE_PERIOD = 3.2;

interface SimNode {
  id: string;
  type: "plant" | "concept";
  r: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function conceptsOf(plants: string[], tagMap: Record<string, string[]>): string[] {
  return Array.from(new Set(plants.flatMap((p) => tagMap[p] ?? [])));
}

function buildNodes(plants: string[], concepts: string[]): SimNode[] {
  const polar = (i: number, n: number, r: number) => {
    const a = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
    return { x: CENTER + r * Math.cos(a), y: CENTER + r * Math.sin(a) };
  };
  const nodes: SimNode[] = [];
  concepts.forEach((c, i) => {
    const p = polar(i, concepts.length, 70);
    nodes.push({ id: c, type: "concept", r: CONCEPT_R, x: p.x, y: p.y, vx: 0, vy: 0 });
  });
  plants.forEach((p, i) => {
    const q = polar(i, plants.length, 130);
    nodes.push({ id: p, type: "plant", r: PLANT_R, x: q.x, y: q.y, vx: 0, vy: 0 });
  });
  return nodes;
}

function buildEdges(
  plants: string[],
  concepts: string[],
  tagMap: Record<string, string[]>
): [number, number][] {
  const conceptIndex = new Map(concepts.map((c, i) => [c, i]));
  const edges: [number, number][] = [];
  plants.forEach((p, pi) => {
    for (const tag of tagMap[p] ?? []) {
      const ci = conceptIndex.get(tag);
      if (ci !== undefined) edges.push([concepts.length + pi, ci]);
    }
  });
  return edges;
}

function step(nodes: SimNode[], edges: [number, number][], t: number): void {
  const n = nodes.length;
  const fx = new Array(n).fill(0);
  const fy = new Array(n).fill(0);

  const breathe = Math.sin((t / BREATHE_PERIOD) * Math.PI * 2);
  const repScale = 1 + BREATHE_AMP * breathe;
  const springScale = 1 - BREATHE_AMP * breathe;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let dx = nodes[i].x - nodes[j].x;
      let dy = nodes[i].y - nodes[j].y;
      let d2 = dx * dx + dy * dy;
      let d = Math.sqrt(d2);
      if (d < 0.01) {
        dx = Math.random() - 0.5;
        dy = Math.random() - 0.5;
        d = 0.01;
        d2 = d * d;
      }
      const ux = dx / d;
      const uy = dy / d;

      const rep = (REPULSION * repScale) / d2;
      fx[i] += ux * rep;
      fy[i] += uy * rep;
      fx[j] -= ux * rep;
      fy[j] -= uy * rep;

      const minD = nodes[i].r + nodes[j].r + COLLIDE_PAD;
      if (d < minD) {
        const push = (minD - d) * COLLIDE_K;
        fx[i] += ux * push;
        fy[i] += uy * push;
        fx[j] -= ux * push;
        fy[j] -= uy * push;
      }
    }
  }

  for (const [a, b] of edges) {
    let dx = nodes[b].x - nodes[a].x;
    let dy = nodes[b].y - nodes[a].y;
    const d = Math.hypot(dx, dy) || 0.01;
    const f = (d - REST_LEN) * SPRING_K * springScale;
    const ux = dx / d;
    const uy = dy / d;
    fx[a] += ux * f;
    fy[a] += uy * f;
    fx[b] -= ux * f;
    fy[b] -= uy * f;
  }

  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    fx[i] += (CENTER - node.x) * CENTER_K;
    fy[i] += (CENTER - node.y) * CENTER_K;
    fx[i] += (Math.random() - 0.5) * JITTER;
    fy[i] += (Math.random() - 0.5) * JITTER;

    node.vx = (node.vx + fx[i]) * DAMPING;
    node.vy = (node.vy + fy[i]) * DAMPING;

    const sp = Math.hypot(node.vx, node.vy);
    if (sp > SPEED_MAX) {
      node.vx *= SPEED_MAX / sp;
      node.vy *= SPEED_MAX / sp;
    }

    node.x += node.vx;
    node.y += node.vy;

    const m = node.r + 2;
    if (node.x < m) { node.x = m; node.vx = -node.vx * WALL_RESTITUTION; }
    else if (node.x > W - m) { node.x = W - m; node.vx = -node.vx * WALL_RESTITUTION; }
    if (node.y < m) { node.y = m; node.vy = -node.vy * WALL_RESTITUTION; }
    else if (node.y > W - m) { node.y = W - m; node.vy = -node.vy * WALL_RESTITUTION; }
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

const ALL_SCAN_CONCEPTS = ["光照", "浇水", "施肥", "温度", "湿度", "修剪", "换盆", "耐阴", "繁殖", "烂根", "排水", "通风"];

export default function KnowledgeGraph({
  plants,
  kbMemory = [],
  scanning = false,
  compact = false,
}: {
  plants: string[];
  kbMemory?: KbMemoryPlant[];
  scanning?: boolean;
  compact?: boolean;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [, render] = useReducer((x: number) => x + 1, 0);
  const [discoveredConcepts, setDiscoveredConcepts] = useState<string[]>([]);
  const scanIdxRef = useRef(0);

  useEffect(() => {
    if (!scanning) { setDiscoveredConcepts([]); return; }
    const timer = setInterval(() => {
      scanIdxRef.current = (scanIdxRef.current + 1) % ALL_SCAN_CONCEPTS.length;
      setDiscoveredConcepts(prev => {
        const next = [...prev, ALL_SCAN_CONCEPTS[scanIdxRef.current]];
        return next.length > 5 ? next.slice(-5) : next;
      });
    }, 850);
    return () => clearInterval(timer);
  }, [scanning]);

  // 构建标签映射（静态 KB + memory KB 合并）
  const tagMap = buildTagMap(plants, kbMemory);
  const concepts = conceptsOf(plants, tagMap);
  const key = plants.join("|");

  // source_count 快查表（节点 id → 已录入视频数）
  const sourceCountMap = new Map(kbMemory.map((e) => [e.name, e.source_count]));

  const keyRef = useRef("");
  const nodesRef = useRef<SimNode[]>([]);
  const edgesRef = useRef<[number, number][]>([]);
  if (keyRef.current !== key) {
    keyRef.current = key;
    nodesRef.current = buildNodes(plants, concepts);
    edgesRef.current = buildEdges(plants, concepts, tagMap);
  }

  useEffect(() => {
    if (reducedMotion || plants.length === 0) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      step(nodesRef.current, edgesRef.current, (now - start) / 1000);
      render();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion, key, plants.length]);

  // 研读模式：动态知识涌现动画
  if (scanning) {
    const H = compact ? 140 : 220;
    return (
      <div className="flex flex-col items-center">
        <svg viewBox={`0 0 200 ${H}`} className="h-auto w-full max-w-[220px]">
          <defs>
            <pattern id="kg-scan-grid" width="16" height="16" patternUnits="userSpaceOnUse">
              <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#dcefce" strokeWidth="0.4" opacity="0.5" />
            </pattern>
            <radialGradient id="kg-scan-node" cx="40%" cy="35%">
              <stop offset="0%" stopColor="#f3e8ff" />
              <stop offset="100%" stopColor="#a855f7" />
            </radialGradient>
            <radialGradient id="kg-scan-center" cx="40%" cy="35%">
              <stop offset="0%" stopColor="#d4f4a8" />
              <stop offset="100%" stopColor="#6fb13a" />
            </radialGradient>
          </defs>
          <rect width={200} height={H} fill="url(#kg-scan-grid)" rx="6" />
          <rect className="kg-scan-line" x={0} y={0} width={200} height={2.5} fill="#a855f7" opacity={0.5} rx={1} />
          <circle cx={100} cy={H / 2} r={26} fill="url(#kg-scan-center)" stroke="#2c4d12" strokeWidth={2} className="kg-glow-ring" />
          <text x={100} y={H / 2 - 5} textAnchor="middle" fontSize={8} fill="#1a3309" fontWeight="bold">AI</text>
          <text x={100} y={H / 2 + 7} textAnchor="middle" fontSize={7} fill="#2c4d12">分析中</text>
          {discoveredConcepts.map((concept, i) => {
            const angle = (i / 6) * Math.PI * 2 - Math.PI / 2;
            const cx = 100 + 66 * Math.cos(angle);
            const cy = H / 2 + 58 * Math.sin(angle);
            return (
              <g key={`${concept}-${i}`}>
                <line x1={100} y1={H / 2} x2={cx} y2={cy}
                  stroke="#c8b6e2" strokeWidth={1.5} strokeDasharray="4 3"
                  className="kg-edge-pulse" style={{ animationDelay: `${i * 0.18}s` }} />
                <circle cx={cx} cy={cy} r={14} fill="url(#kg-scan-node)" stroke="#7e22ce" strokeWidth={1.5}
                  className="kg-discover" style={{ animationDelay: `${i * 0.12}s` }} />
                <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize={8} fill="#4c1d95" fontWeight="bold">{concept}</text>
              </g>
            );
          })}
        </svg>
        <div className="mt-1 font-pixel text-[9px] text-purple-700/80 animate-pulse">正在提取知识概念...</div>
      </div>
    );
  }

  if (plants.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-leaf-700/60">
        还没有知识节点～喂第一条视频，开始织你的知识网 🕸️
      </div>
    );
  }

  const nodes = nodesRef.current;
  const edges = edgesRef.current;
  const memCount = kbMemory.filter((e) => e.source_count > 0).length;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${W} ${W}`} className="h-auto w-full max-w-[300px] min-[380px]:max-w-[320px]">
        <defs>
          <pattern id="kg-bg-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#dcefce" strokeWidth="0.5" opacity="0.5" />
          </pattern>
          <radialGradient id="kg-plant-grad" cx="40%" cy="35%">
            <stop offset="0%" stopColor="#d4f4a8" />
            <stop offset="100%" stopColor="#6fb13a" />
          </radialGradient>
          <radialGradient id="kg-plant-mem-grad" cx="40%" cy="35%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="100%" stopColor="#eab308" />
          </radialGradient>
          <radialGradient id="kg-concept-grad" cx="40%" cy="35%">
            <stop offset="0%" stopColor="#f3e8ff" />
            <stop offset="100%" stopColor="#a855f7" />
          </radialGradient>
          <filter id="kg-plant-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <filter id="kg-concept-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>
        <rect width={W} height={W} fill="url(#kg-bg-grid)" rx="8" />
        {edges.map(([a, b], i) => (
          <line
            key={i}
            className="kg-edge-flow"
            x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y}
            stroke="#c8b6e2" strokeWidth={2} strokeDasharray="8 6"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
        {nodes.map((node, i) => {
          const sc = sourceCountMap.get(node.id) ?? 0;
          const hasMem = sc > 0;
          if (node.type === "concept") {
            return (
              <g key={node.id} filter="url(#kg-concept-glow)">
                <circle cx={node.x} cy={node.y} r={node.r + 4} fill="#a855f7" opacity={0.12} className="kg-glow-ring" />
                <circle cx={node.x} cy={node.y} r={node.r} fill="url(#kg-concept-grad)" stroke="#7e22ce" strokeWidth={1.8} />
                <text x={node.x} y={node.y + 3} textAnchor="middle" fontSize={9} fill="#4c1d95" fontWeight="bold">
                  {node.id}
                </text>
              </g>
            );
          }
          return (
            <g key={node.id} filter="url(#kg-plant-glow)">
              <circle cx={node.x} cy={node.y} r={node.r + 5}
                fill={hasMem ? "#eab308" : "#6fb13a"} opacity={0.15}
                className="kg-glow-ring" style={{ animationDelay: `${i * 0.12}s` }} />
              <circle
                className="kg-node-pop"
                style={{ animationDelay: `${i * 0.08}s` }}
                cx={node.x} cy={node.y} r={node.r}
                fill={hasMem ? "url(#kg-plant-mem-grad)" : "url(#kg-plant-grad)"}
                stroke={hasMem ? "#a16207" : "#2c4d12"} strokeWidth={2.5}
              />
              <text x={node.x} y={node.y + 3.5} textAnchor="middle" fontSize={9.5} fill="#1a3309" fontWeight="bold">
                {node.id}
              </text>
              {/* 视频录入数徽章 */}
              {hasMem && (
                <>
                  <circle cx={node.x + node.r * 0.68} cy={node.y - node.r * 0.68} r={6.5}
                    fill="#f97316" stroke="#fff" strokeWidth={1.5} />
                  <text x={node.x + node.r * 0.68} y={node.y - node.r * 0.68 + 3}
                    textAnchor="middle" fontSize={7} fill="#fff" fontWeight="bold">
                    {sc}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 text-center text-[11px] text-leaf-700/70">
        {plants.length} 株知识 · {concepts.length} 个养护概念
        {memCount > 0 && (
          <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-700">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-orange-500" />
            {memCount} 株有视频录入
          </span>
        )}
      </div>
    </div>
  );
}
