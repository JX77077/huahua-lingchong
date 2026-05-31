"use client";

import React, { useState } from "react";
import type {
  CareCalendarDay,
  CorrectPlanItem,
  PetGrowthItem,
  PlantProfileItem,
  ResultDone,
  VideoInsightItem,
  VisualFinding,
} from "@/lib/contract";

export function VideoInsightCard({
  plantName,
  insights,
  visualFindings = [],
}: {
  plantName: string;
  insights: VideoInsightItem[];
  visualFindings?: VisualFinding[];
}) {
  const hasVisual = visualFindings.length > 0;
  return (
    <section className="pixel-card overflow-hidden border-leaf-500">
      <CardHeader tone="leaf" title="🌱 视频重点" subtitle={`${plantName} · ${insights.length || 0} 条`} />
      <div className="space-y-2 p-3">
        <PetLine>视频讲了啥，我先拎出来。</PetLine>
        <CompactRows
          columns={["养护维度", "视频里提到的建议"]}
          rows={insights.length > 0 ? insights.map((item) => [item.dimension, item.suggestion]) : [["内容", "这条视频没有提取到明确养护建议"]]}
          initialCount={4}
        />
        {hasVisual && <VisualFindingsHero findings={visualFindings} />}
      </div>
    </section>
  );
}

/** 画面识别 HERO：博主口播没念、但画面里被抓到的关键信息（抖音场景独有的惊艳点）。 */
function VisualFindingsHero({ findings }: { findings: VisualFinding[] }) {
  return (
    <div className="rounded-lg border-2 border-amber-400 bg-gradient-to-b from-amber-50 to-[#fffdf7] p-3">
      <div className="flex items-center gap-1.5">
        <span className="font-pixel text-[11px] text-amber-900">👁 精灵的火眼金睛</span>
        <span className="pixel-chip bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-amber-950">
          画面 {findings.length} 处
        </span>
      </div>
      <div className="mt-1 text-[11px] font-bold leading-snug text-amber-800/80">
        口播没提，画面里识别到：
      </div>
      <div className="mt-2 space-y-1.5">
        {findings.map((f, index) => (
          <div key={index} className="flex items-start gap-2">
            <span className="pixel-chip shrink-0 bg-amber-500 px-1.5 py-0.5 font-pixel text-[10px] text-white">
              {f.timestamp || "画面"}
            </span>
            <span className="min-w-0 break-words text-sm leading-snug text-leaf-900">{f.finding}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CorrectPlanCard({
  plan,
}: {
  plan: CorrectPlanItem[];
}) {
  return (
    <section className="pixel-card overflow-hidden border-leaf-500">
      <CardHeader tone="leaf" title="✅ 正确养法" subtitle="照这几步做" />
      <div className="space-y-2 p-3">
        <PetLine>不用记视频，照这个养就行。</PetLine>
        <CompactRows columns={["项目", "建议"]} rows={plan.map((item) => [item.item, item.suggestion])} initialCount={4} />
      </div>
    </section>
  );
}

export function CareCalendarCard({
  days,
  onAction,
}: {
  days: CareCalendarDay[];
  onAction?: (msg: string) => void;
}) {
  const [added, setAdded] = useState(false);
  return (
    <section className="pixel-card overflow-hidden border-amber-500">
      <CardHeader tone="amber" title="📅 7 天计划" subtitle="每天一步" />
      <div className="space-y-2 p-3">
        <PetLine>别急着浇，按天来。</PetLine>
        <CompactRows columns={["时间", "任务"]} rows={days.map((day) => [day.day, day.task])} initialCount={3} />
        <button
          disabled={added}
          onClick={() => {
            setAdded(true);
            onAction?.("📅 7 天计划已加入");
          }}
          className="pixel-btn min-h-11 w-full bg-amber-500 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {added ? "✓ 已加入 7 天计划" : "📅 加入 7 天计划"}
        </button>
      </div>
    </section>
  );
}

export function PlantProfileCard({
  profile,
  onAction,
}: {
  profile: PlantProfileItem[];
  onAction?: (msg: string) => void;
}) {
  const [saved, setSaved] = useState(false);
  return (
    <section className="pixel-card overflow-hidden border-blue-500">
      <CardHeader tone="blue" title="🪴 植物档案" subtitle="已记住" />
      <div className="space-y-2 p-3">
        <PetLine>记进档案，下次结合这盆给建议。</PetLine>
        <CompactRows columns={["档案项", "内容"]} rows={profile.map((item) => [item.label, item.value])} initialCount={3} />
        <button
          disabled={saved}
          onClick={() => {
            setSaved(true);
            onAction?.("🪴 档案已建立");
          }}
          className="pixel-btn min-h-11 w-full bg-blue-500 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {saved ? "✓ 已建立植物档案" : "🪴 保存植物档案"}
        </button>
      </div>
    </section>
  );
}

export function PetGrowthCard({
  result,
  growth,
  onAction,
}: {
  result: ResultDone;
  growth: PetGrowthItem[];
  onAction?: (msg: string) => void;
}) {
  const [claimed, setClaimed] = useState(false);
  const achievement = result.achievement;
  const link = result.knowledge_link;
  return (
    <section className="pixel-card overflow-hidden border-purple-500">
      <CardHeader tone="purple" title="🌸 宠物成长" subtitle={`图鉴 ${achievement.garden_progress}`} />
      <div className="space-y-2 p-3">
        <PetLine>你养真植物，我的花园跟着长。</PetLine>
        {achievement.milestone_triggered && (
          <div className="rounded-lg border-2 border-amber-300 bg-amber-50 p-3 text-center">
            <div className="font-pixel text-[11px] leading-relaxed text-amber-900">
              集齐「{achievement.milestone_name}」！
            </div>
            <div className="mt-1 text-sm font-bold text-amber-800">精灵花园绽放，图鉴 {achievement.garden_progress}</div>
          </div>
        )}
        {link && (
          <div className="rounded-lg border-2 border-purple-300 bg-purple-50 p-3">
            <div className="font-pixel text-[11px] text-purple-900">🔗 知识网 · {achievement.garden_progress}</div>
            <div className="mt-1.5 break-words text-sm font-bold leading-snug text-purple-900">
              {result.plant_name} ↔ 「{link.related_to}」
            </div>
            <div className="mt-1 break-words text-sm leading-snug text-purple-800/90">{link.relation}</div>
          </div>
        )}
        <CompactRows columns={["用户行为", "宠物反馈"]} rows={growth.map((item) => [item.action, item.feedback])} initialCount={3} />
        <button
          disabled={claimed}
          onClick={() => {
            setClaimed(true);
            onAction?.("🌸 成长能量 +1");
          }}
          className="pixel-btn min-h-11 w-full bg-purple-500 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {claimed ? "✓ 成长能量已领取" : "🌸 领取成长能量"}
        </button>
      </div>
    </section>
  );
}

function CompactRows({
  columns,
  rows,
  initialCount = 3,
}: {
  columns: [string, string];
  rows: string[][];
  initialCount?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleRows = expanded ? rows : rows.slice(0, initialCount);
  const hasMore = rows.length > initialCount;
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border-2 border-leaf-900 bg-[#fffdf7]">
        <div className="grid grid-cols-[76px_1fr] bg-leaf-100 text-xs font-bold text-leaf-900 min-[390px]:grid-cols-[92px_1fr]">
          <div className="border-r-2 border-leaf-900 px-2 py-2">{columns[0]}</div>
          <div className="px-2 py-2">{columns[1]}</div>
        </div>
        {visibleRows.map((row, index) => (
          <div
            key={index}
            className="grid grid-cols-[76px_1fr] border-t-2 border-leaf-100 text-sm min-[390px]:grid-cols-[92px_1fr]"
          >
            <div className="border-r-2 border-leaf-100 px-2 py-2 font-bold text-leaf-700">{row[0]}</div>
            <div className="break-words px-2 py-2 leading-snug text-leaf-900">{row[1]}</div>
          </div>
        ))}
      </div>
      {hasMore && (
        <button
          onClick={() => setExpanded((value) => !value)}
          className="mx-auto block min-h-9 px-3 text-xs font-bold text-leaf-700 underline"
        >
          {expanded ? "收起" : `展开 ${rows.length - initialCount} 条`}
        </button>
      )}
    </div>
  );
}

function CardHeader({
  tone,
  title,
  subtitle,
}: {
  tone: "leaf" | "red" | "amber" | "blue" | "purple";
  title: string;
  subtitle: string;
}) {
  const bg = {
    leaf: "bg-leaf-500",
    red: "bg-red-500",
    amber: "bg-amber-500",
    blue: "bg-blue-500",
    purple: "bg-purple-500",
  }[tone];
  return (
    <div className={`${bg} px-3 py-2 text-white sm:px-4`}>
      <div className="font-pixel text-[11px] leading-relaxed min-[390px]:text-xs">{title}</div>
      <div className="mt-0.5 text-xs font-bold opacity-90">{subtitle}</div>
    </div>
  );
}

function PetLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border-2 border-leaf-300 bg-leaf-50 px-3 py-2 text-sm font-bold leading-snug text-leaf-900">
      {children}
    </div>
  );
}
