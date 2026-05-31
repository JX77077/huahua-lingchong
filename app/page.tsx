"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Pet, { type PetMood } from "@/components/Pet";
import ShareInput from "@/components/ShareInput";
import Garden from "@/components/Garden";
import KnowledgeGraph, { type KbMemoryPlant } from "@/components/KnowledgeGraph";
import AIThinkingTheater from "@/components/AIThinkingTheater";
import {
  CareCalendarCard,
  CorrectPlanCard,
  PetGrowthCard,
  PlantProfileCard,
  VideoInsightCard,
} from "@/components/SixCareCards";
import Verification from "@/components/Verification";
import NextTodo from "@/components/NextTodo";
import KnowledgeLink from "@/components/KnowledgeLink";
import VisualDetective from "@/components/VisualDetective";
import type { ResultDone, ResultResponse, Stage } from "@/lib/contract";
import type { PetState } from "@/lib/pet/state";

const USER_ID = "demo_user_01";
type Phase = "idle" | "thinking" | "result";
type PetView = PetState & { mood_now?: PetMood; stage?: string };
type Weather = "sunny" | "cloudy" | "rainy" | "overcast" | "foggy" | "windy" | "snowy";
type DayPeriod = "morning" | "day" | "dusk" | "night";

// 点击精灵的随机反应：每次挑一个不同的额外动作 + 台词 + 上浮表情。
type Reaction = { anim: string; dur: number; line: string; burst: string };
const POKE_REACTIONS: Reaction[] = [
  { anim: "pet-jump", dur: 600, line: "哈哈，跳一个给你看！", burst: "✨" },
  { anim: "animate-poke", dur: 420, line: "嘿，别戳啦 😆", burst: "💚" },
  { anim: "pet-wiggle", dur: 520, line: "痒痒痒～别挠我啦 😝", burst: "🎵" },
  { anim: "pet-spin", dur: 720, line: "转个圈圈～🌀", burst: "🌿" },
  { anim: "pet-nod", dur: 520, line: "我在认真当你的养花大脑哦", burst: "⭐" },
  { anim: "pet-jump", dur: 600, line: "想长大！再喂我点视频嘛～", burst: "💚" },
];
const WEATHER_OPTIONS: { value: Weather; label: string }[] = [
  { value: "sunny", label: "☀️ 晴天" },
  { value: "cloudy", label: "☁️ 多云" },
  { value: "rainy", label: "🌧 雨天" },
  { value: "overcast", label: "🌫 阴天" },
  { value: "foggy", label: "🌁 雾天" },
  { value: "windy", label: "🍃 大风" },
  { value: "snowy", label: "❄️ 雪天" },
];

export default function Home() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState<Stage>("queued");
  const [result, setResult] = useState<ResultDone | null>(null);
  const [pet, setPet] = useState<PetView | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feed, setFeed] = useState<{ msg: string; key: number } | null>(null);
  const [petAnim, setPetAnim] = useState("");
  const [pokeLine, setPokeLine] = useState<string | null>(null);
  const [pokeBurst, setPokeBurst] = useState<{ emoji: string; key: number } | null>(null);
  const lastReaction = useRef(-1);
  const animToken = useRef(0);
  const [showGarden, setShowGarden] = useState(false);
  const [gardenTab, setGardenTab] = useState<"garden" | "graph">("garden");
  const [kbMemory, setKbMemory] = useState<KbMemoryPlant[]>([]);
  const [activeCard, setActiveCard] = useState(0);
  const [envTime, setEnvTime] = useState("09:00");
  const [weather, setWeather] = useState<Weather>("sunny");
  const feedKey = useRef(0);
  const cardScroller = useRef<HTMLDivElement | null>(null);

  const loadPet = useCallback(async () => {
    const r = await fetch(`/api/pet?user_id=${USER_ID}`);
    setPet(await r.json());
  }, []);

  const loadKb = useCallback(async () => {
    try {
      const r = await fetch("/api/kb");
      const data = await r.json();
      setKbMemory(data.memory_plants ?? []);
    } catch {}
  }, []);

  useEffect(() => {
    loadPet();
  }, [loadPet]);

  useEffect(() => {
    if (phase !== "result") return;
    setActiveCard(0);
    window.requestAnimationFrame(() => {
      cardScroller.current?.scrollTo({ left: 0 });
    });
  }, [phase, result?.latency_sec]);

  // 行动按钮 → 喂养精灵：上浮气泡 + 精灵弹一下
  const triggerFeed = useCallback((msg: string) => {
    feedKey.current += 1;
    const k = feedKey.current;
    setFeed({ msg, key: k });
    setPetAnim("animate-poke");
    window.setTimeout(() => setPetAnim(""), 450);
    window.setTimeout(() => setFeed((f) => (f && f.key === k ? null : f)), 1200);
  }, []);

  const pokePet = useCallback(() => {
    // 随机挑一个反应，避开上一次，连点更有惊喜。
    let idx = Math.floor(Math.random() * POKE_REACTIONS.length);
    if (POKE_REACTIONS.length > 1 && idx === lastReaction.current) {
      idx = (idx + 1) % POKE_REACTIONS.length;
    }
    lastReaction.current = idx;
    const r = POKE_REACTIONS[idx];

    // token 保证只有"最近一次点击"控制动画清除，连点不会被旧定时器打断。
    const token = (animToken.current += 1);

    // 先清空再于下一帧重新挂上，强制一次性动画从头重放。
    setPetAnim("");
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        if (animToken.current === token) setPetAnim(r.anim);
      })
    );
    window.setTimeout(() => {
      if (animToken.current === token) setPetAnim("");
    }, r.dur + 80);

    setPokeLine(r.line);
    window.setTimeout(() => {
      if (animToken.current === token) setPokeLine(null);
    }, 1400);

    const burstKey = token;
    setPokeBurst({ emoji: r.burst, key: burstKey });
    window.setTimeout(
      () => setPokeBurst((b) => (b && b.key === burstKey ? null : b)),
      900
    );
  }, []);

  const submit = useCallback(
    async (videoUrl: string) => {
      setError(null);
      setResult(null);
      setHighlight(null);
      setPokeLine(null);
      setPhase("thinking");
      setStage("解析视频中");
      try {
        const a = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ video_url: videoUrl, user_id: USER_ID }),
        });
        const { task_id } = await a.json();

        for (let i = 0; i < 80; i++) {
          await new Promise((r) => setTimeout(r, 700));
          const res = await fetch(`/api/result/${task_id}`);
          const data: ResultResponse = await res.json();
          if (data.status === "processing") {
            setStage(data.stage);
          } else if (data.status === "done") {
            setResult(data);
            setHighlight(data.achievement.new_plant_unlocked);
            await loadPet();
            loadKb();
            setPhase("result");
            return;
          } else {
            setError(data.message);
            setPhase("idle");
            return;
          }
        }
        setError("处理超时，请重试");
        setPhase("idle");
      } catch (e: any) {
        setError(e?.message ?? "网络错误");
        setPhase("idle");
      }
    },
    [loadPet]
  );

  const reset = useCallback(async () => {
    await fetch("/api/pet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    setResult(null);
    setHighlight(null);
    setError(null);
    setPhase("idle");
    await loadPet();
  }, [loadPet]);

  const scrollToCard = useCallback(
    (index: number) => {
      const scroller = cardScroller.current;
      if (!scroller) return;
      const count = scroller.children.length;
      const next = Math.max(0, Math.min(index, count - 1));
      const target = scroller.children[next] as HTMLElement | undefined;
      if (target) {
        const left =
          target.getBoundingClientRect().left -
          scroller.getBoundingClientRect().left +
          scroller.scrollLeft;
        scroller.scrollTo({ left, behavior: "smooth" });
      }
      setActiveCard(next);
    },
    []
  );

  const syncActiveCard = useCallback(() => {
    const scroller = cardScroller.current;
    if (!scroller) return;
    const current = scroller.scrollLeft;
    const next = Array.from(scroller.children).reduce(
      (best, child, index) => {
        const el = child as HTMLElement;
        const left =
          el.getBoundingClientRect().left -
          scroller.getBoundingClientRect().left +
          scroller.scrollLeft;
        const distance = Math.abs(left - current);
        return distance < best.distance ? { index, distance } : best;
      },
      { index: 0, distance: Number.POSITIVE_INFINITY }
    ).index;
    setActiveCard(next);
  }, []);

  const mood = deriveMood(phase, result, pet);
  const speech = pokeLine ?? deriveSpeech(phase, stage, result, mood);
  const spring = pet?.codex_progress?.["spring_flowers"] ?? "0/5";
  const stageLabel = pet?.stage ?? "种子";

  // 结果卡片（依次滑入）
  const cards: React.ReactNode[] = [];
  const cardTitles: string[] = [];
  if (phase === "result" && result) {
    cards.push(<VideoInsightCard key="insight" plantName={result.plant_name} insights={result.video_insights} visualFindings={result.visual_findings} />);
    cardTitles.push("视频重点");

    if (result.verification && result.verification.length > 0) {
      cards.push(<Verification key="verify" items={result.verification} onAction={triggerFeed} />);
      cardTitles.push("真伪甄别");
    }

    cards.push(<CorrectPlanCard key="plan" plan={result.correct_plan} />);
    cardTitles.push("正确养法");

    if (result.visual_findings && result.visual_findings.length > 0) {
      cards.push(<VisualDetective key="visual" findings={result.visual_findings} onAction={triggerFeed} />);
      cardTitles.push("画面侦探");
    }

    cards.push(<CareCalendarCard key="calendar" days={result.care_calendar} onAction={triggerFeed} />);
    cardTitles.push("7 天计划");

    cards.push(<PlantProfileCard key="profile" profile={result.plant_profile} onAction={triggerFeed} />);
    cardTitles.push("植物档案");

    if (result.next_todo) {
      cards.push(<NextTodo key="todo" todo={result.next_todo} onAction={triggerFeed} />);
      cardTitles.push("今日待办");
    }

    cards.push(<PetGrowthCard key="growth" result={result} growth={result.pet_growth} onAction={triggerFeed} />);
    cardTitles.push("宠物成长");

    if (result.knowledge_link) {
      cards.push(<KnowledgeLink key="link" link={result.knowledge_link} plantName={result.plant_name} onViewGraph={() => { setGardenTab("graph"); setShowGarden(true); }} />);
      cardTitles.push("知识关联");
    }
  }

  return (
    <>
    <EnvironmentBackdrop time={envTime} weather={weather} />
    <main className="safe-bottom relative z-10 mx-auto flex min-h-[100svh] w-full max-w-md flex-col px-3 sm:px-4">
      {/* ── 顶栏：图鉴进度 + 花园入口（常驻）── */}
      <header className="sticky top-0 z-20 -mx-3 mb-1 flex flex-col gap-2 bg-gradient-to-b from-white/70 via-white/35 to-transparent px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-[2px] sm:-mx-4 sm:px-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 min-[380px]:gap-2">
            <span className="font-pixel text-[9px] text-leaf-900 min-[380px]:text-[10px]">📖 春日花谱</span>
            <span className="pixel-chip bg-white px-2 py-0.5 text-[11px] font-bold text-leaf-700 min-[380px]:text-xs">{spring}</span>
            <span className="pixel-chip bg-leaf-300 px-2 py-0.5 text-[9px] font-bold text-leaf-900 min-[380px]:text-[10px]">{stageLabel}</span>
          </div>
          <button
            onClick={() => { setGardenTab("garden"); setShowGarden(true); }}
            className="pixel-chip min-h-10 shrink-0 bg-white px-3 py-1 text-xs font-bold text-leaf-700"
          >
            🌿 花园
          </button>
        </div>
        {/* 环境控制：折叠，演示时不抢戏 */}
        <details className="group">
          <summary className="cursor-pointer list-none text-[10px] text-leaf-700/50 hover:text-leaf-700/80 transition-colors">
            <span className="group-open:hidden">🌤 环境</span>
            <span className="hidden group-open:inline">🌤 环境 ▾</span>
          </summary>
          <div className="pt-1">
            <EnvironmentControls
              time={envTime}
              weather={weather}
              onTimeChange={setEnvTime}
              onWeatherChange={setWeather}
            />
          </div>
        </details>
      </header>

      {/* ── 宠物舞台区 ── */}
      <section className="relative mb-2 flex flex-col items-center">
        <button
          type="button"
          aria-label="戳一戳养花灵宠"
          className={`relative cursor-pointer select-none appearance-none border-0 bg-transparent p-0 ${petAnim}`}
          onClick={pokePet}
        >
          <Pet mood={mood} />
          {pokeBurst && (
            <div
              key={`poke-${pokeBurst.key}`}
              className="feed-float pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 text-2xl"
            >
              {pokeBurst.emoji}
            </div>
          )}
          {feed && (
            <div key={feed.key} className="feed-float pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-leaf-700 px-2 py-0.5 text-xs font-bold text-white">
              {feed.msg}
            </div>
          )}
          {phase === "result" && result?.achievement?.pet_level_up && (
            <div className="levelup-burst pointer-events-none absolute inset-x-0 top-0 text-center text-lg">✨🌟✨</div>
          )}
          {phase === "result" && highlight && (
            <div className="plant-grow pointer-events-none absolute -right-2 bottom-8 text-2xl">🌱</div>
          )}
        </button>
        <SpeechBubble text={speech} />
      </section>

      {/* ── 卡片区 ── */}
      <section className="flex-1">
        {phase === "idle" && <ShareInput disabled={false} onSubmit={submit} />}

        {/* ── AI 研读剧场（替代进度条）── */}
        {phase === "thinking" && <AIThinkingTheater stage={stage} />}

        {error && (
          <div className="mt-3 rounded-lg border-2 border-red-400 bg-red-50 p-3 text-sm text-red-700">{error}</div>
        )}

        {/* ── 结果横划卡片（左右滑动）── */}
        {phase === "result" && result && (
          <div className="mt-2 space-y-2.5">
            {/* 结果头：植物名 + 耗时 + KB 入库提示 */}
            <div className="result-card-enter flex items-center justify-between rounded-lg border-2 border-leaf-900 bg-leaf-50 px-3 py-2" style={{ animationDelay: "0ms" }}>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="font-pixel text-[11px] text-leaf-900">
                  🌿 {result.plant_name} · 研读完成
                </span>
                {result.kb_ingested && (
                  <span className="text-[10px] text-orange-600">
                    📚 +{result.kb_ingested.tips_added} 条知识入库 · 第 {result.kb_ingested.source_count} 条视频
                  </span>
                )}
              </div>
              <span className="shrink-0 text-[10px] text-leaf-700/60">{result.latency_sec}s</span>
            </div>

            {/* 卡片横向滑动 */}
            <div
              ref={cardScroller}
              onScroll={syncActiveCard}
              className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-3 pb-1 sm:-mx-4 sm:px-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {cards.map((card, i) => (
                <div
                  key={i}
                  className="result-card-enter w-[86%] shrink-0 snap-center min-[420px]:w-[78%]"
                  style={{ animationDelay: `${(i + 1) * 120}ms` }}
                >
                  {card}
                </div>
              ))}
            </div>

            {/* 当前卡片标题 + 滑动指示点 */}
            {cards.length > 1 && (
              <div className="flex flex-col items-center gap-1.5">
                <span className="font-pixel text-[10px] text-leaf-700">
                  {cardTitles[activeCard]} · {activeCard + 1}/{cards.length}
                </span>
                <div className="flex items-center justify-center gap-1.5">
                  {cards.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={`跳到第 ${i + 1} 张：${cardTitles[i]}`}
                      onClick={() => scrollToCard(i)}
                      className={`h-2 rounded-full transition-all ${
                        i === activeCard ? "w-5 bg-leaf-500" : "w-2 bg-leaf-300"
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {!result.plant_recognized && (
              <p className="text-center text-[11px] text-leaf-700/60">
                未识别到具体植物，已给通用养护建议
              </p>
            )}

            <button
              onClick={() => { setPhase("idle"); setResult(null); }}
              className="pixel-btn result-card-enter min-h-[56px] w-full bg-leaf-500 py-3 text-base font-bold text-white"
              style={{ animationDelay: `${(cards.length + 1) * 120}ms` }}
            >
              再分享一条 ↺
            </button>
          </div>
        )}
      </section>

      {/* 演练重置：只在长按时可见，演示时不出戏 */}
      <button onClick={reset} className="mx-auto mt-2 block text-[10px] text-transparent hover:text-leaf-700/30 transition-colors select-none">
        ·
      </button>

      {/* ── 花园页（滑出覆盖层）── */}
      {showGarden && pet && (
        <div className="fixed inset-0 z-30 flex items-end bg-black/30" onClick={() => setShowGarden(false)}>
          <div
            className="card-enter safe-bottom max-h-[88svh] w-full overflow-y-auto rounded-t-2xl border-t-[3px] border-leaf-900 bg-[#f5fbef] p-3 sm:p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex min-w-0 gap-2">
                <button
                  onClick={() => setGardenTab("garden")}
                  className={`pixel-chip min-h-10 px-3 py-1 text-xs font-bold ${gardenTab === "garden" ? "bg-leaf-300 text-leaf-900" : "bg-white text-leaf-700"}`}
                >
                  🌿 我的花园
                </button>
                <button
                  onClick={() => { setGardenTab("graph"); loadKb(); }}
                  className={`pixel-chip min-h-10 px-3 py-1 text-xs font-bold ${gardenTab === "graph" ? "bg-purple-200 text-purple-900" : "bg-white text-leaf-700"}`}
                >
                  🔗 知识网
                </button>
              </div>
              <button onClick={() => setShowGarden(false)} className="min-h-10 min-w-10 text-sm font-bold text-leaf-700">✕</button>
            </div>
            {gardenTab === "garden" ? (
              <Garden state={pet} highlightPlant={highlight} />
            ) : (
              <div className="pixel-card p-3 sm:p-4">
                <div className="mb-2 font-pixel text-xs text-leaf-900">我的知识网</div>
                <KnowledgeGraph plants={pet.garden} kbMemory={kbMemory} />
              </div>
            )}
          </div>
        </div>
      )}
    </main>
    </>
  );
}

function EnvironmentControls({
  time,
  weather,
  onTimeChange,
  onWeatherChange,
}: {
  time: string;
  weather: Weather;
  onTimeChange: (time: string) => void;
  onWeatherChange: (weather: Weather) => void;
}) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
      <label className="pixel-chip flex min-h-9 shrink-0 items-center gap-1.5 bg-white/90 px-2 py-1 text-xs font-bold text-leaf-700">
        <span>🕒</span>
        <input
          type="text"
          inputMode="numeric"
          maxLength={5}
          value={time}
          onChange={(e) => onTimeChange(e.target.value.replace(/[^\d:]/g, "").slice(0, 5))}
          placeholder="09:00"
          className="w-[82px] appearance-none bg-transparent text-xs font-bold outline-none"
        />
      </label>
      <label className="pixel-chip flex min-h-9 shrink-0 items-center gap-1.5 bg-white/90 px-2 py-1 text-xs font-bold text-leaf-700">
        <select
          value={weather}
          onChange={(e) => onWeatherChange(e.target.value as Weather)}
          className="w-[88px] appearance-none bg-transparent text-xs font-bold outline-none"
        >
          {WEATHER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span aria-hidden>⌄</span>
      </label>
    </div>
  );
}

function EnvironmentBackdrop({ time, weather }: { time: string; weather: Weather }) {
  const period = derivePeriod(time);
  return (
    <div className={`env-backdrop env-${period} weather-${weather}`} aria-hidden="true">
      <div className="sky-orb" />
      <div className="env-stars">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="env-cloud cloud-a" />
      <div className="env-cloud cloud-b" />
      <div className="env-cloud cloud-c" />
      <div className="env-rain rain-back" />
      <div className="env-rain rain-front" />
      <div className="env-snow" />
      <div className="env-fog fog-a" />
      <div className="env-fog fog-b" />
      <div className="env-leaf leaf-a">▪</div>
      <div className="env-leaf leaf-b">▪</div>
      <div className="env-leaf leaf-c">▪</div>
    </div>
  );
}

function derivePeriod(time: string): DayPeriod {
  const hour = Number(time.match(/^\d{1,2}/)?.[0] ?? 9);
  if (hour >= 5 && hour < 8) return "morning";
  if (hour >= 8 && hour < 16) return "day";
  if (hour >= 16 && hour < 19) return "dusk";
  return "night";
}

function deriveMood(phase: Phase, result: ResultDone | null, pet: PetView | null): PetMood {
  if (phase === "thinking") return "thinking";
  if (phase === "result" && result) {
    if (result.achievement?.milestone_triggered) return "celebrate";
    if (result.verification.some((v) => v.verdict === "wrong" && (v.severity ?? 1) >= 3)) return "serious";
    if (result.verification.some((v) => v.verdict === "wrong")) return "alert";
    return "happy";
  }
  return (pet?.mood_now as PetMood) ?? "idle";
}

function deriveSpeech(phase: Phase, stage: Stage, result: ResultDone | null, mood: PetMood): string {
  if (phase === "idle") {
    return mood === "wilting" ? "我有点想长大了…喂我点知识吧 🥺" : "把你刷到的养花视频分享给我吧 🌱";
  }
  if (phase === "thinking") {
    return (
      {
        queued: "咦？一株新植物的知识！让我研读一下…",
        解析视频中: "正在看视频画面和字幕… 🔍",
        比对知识库中: "翻翻园艺图鉴，比对一下…",
        生成养护方案中: "整理养护方案中…",
        done: "研读完啦！",
      } as Record<Stage, string>
    )[stage];
  }
  if (!result) return "";
  if (result.achievement?.milestone_triggered)
    return `集齐「${result.achievement.milestone_name}」啦！太棒了！🎉`;
  if (result.verification.some((v) => v.verdict === "wrong"))
    return "等等！这条有几处要当心哦 👇";
  return "研读完啦！这条挺靠谱，收进图鉴！";
}

function SpeechBubble({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="pixel-card relative mt-1 max-w-full px-3 py-2 text-center text-xs font-bold leading-relaxed text-leaf-900 min-[380px]:px-4 min-[380px]:text-sm">
      {text}
      <span className="absolute -top-2 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-l-[3px] border-t-[3px] border-leaf-900 bg-[#fffdf7]" />
    </div>
  );
}

function ThinkingBar({ stage }: { stage: Stage }) {
  const steps: Stage[] = ["解析视频中", "比对知识库中", "生成养护方案中"];
  const idx = Math.max(0, steps.indexOf(stage));
  const pct = ((idx + 1) / steps.length) * 100;
  return (
    <div className="pixel-card mt-3 p-4">
      <div className="mb-2 text-center text-sm font-bold text-leaf-700">
        {stage} ({idx + 1}/{steps.length})
      </div>
      <div className="progress-track h-4">
        <div className="progress-fill h-full" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
