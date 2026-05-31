"use client";

import React, { useState } from "react";
import type { VisualFinding } from "@/lib/contract";

// 卡3 画面侦探（蓝·最强WOW）：识别画面里出现、口播没念的信息。
// "侦探破案"语气：强调"它看到了你没看到的"。
export default function VisualDetective({
  findings,
  onAction,
}: {
  findings: VisualFinding[];
  onAction?: (msg: string) => void;
}) {
  const [added, setAdded] = useState(false);
  if (!findings || findings.length === 0) return null;

  return (
    <div className="pixel-card overflow-hidden border-blue-500">
      <div className="bg-blue-500 px-3 py-2 text-white sm:px-4">
        <span className="font-pixel text-[11px] min-[380px]:text-xs">📷 画面侦探</span>
      </div>
      <div className="space-y-2 p-3">
        {findings.map((f, i) => (
          <div key={i} className="rounded-lg border-2 border-blue-300 bg-blue-50 p-3">
            <div className="break-words text-sm font-bold leading-snug text-blue-900">
              🔎 我在视频{" "}
              <span className="rounded bg-blue-200 px-1 font-mono text-xs text-blue-800">
                {f.timestamp}
              </span>{" "}
              看到了你没注意的——
            </div>
            <div className="mt-1 break-words text-sm leading-snug text-blue-800">{f.finding}</div>
          </div>
        ))}
        <button
          disabled={added}
          onClick={() => {
            setAdded(true);
            onAction?.("🛒 已加入购物清单");
          }}
          className="pixel-btn min-h-11 w-full bg-blue-500 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {added ? "✓ 已加入购物清单" : "🛒 加入购物清单"}
        </button>
      </div>
    </div>
  );
}
