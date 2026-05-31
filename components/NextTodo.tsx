"use client";

import React, { useState } from "react";
import type { NextTodo as NextTodoType } from "@/lib/contract";

// 卡4 下一步待办（橙·养成钩子）：把养护方案落成"何时该做什么"。
export default function NextTodo({
  todo,
  onAction,
}: {
  todo: NextTodoType;
  onAction?: (msg: string) => void;
}) {
  const [added, setAdded] = useState(false);
  return (
    <div className="pixel-card overflow-hidden border-amber-500">
      <div className="bg-amber-500 px-3 py-2 text-white sm:px-4">
        <span className="font-pixel text-[11px] min-[380px]:text-xs">⏰ 下一步待办</span>
      </div>
      <div className="p-3">
        <div className="flex items-start gap-3 rounded-lg border-2 border-amber-300 bg-amber-50 p-3">
          <div className="flex min-h-10 shrink-0 flex-col items-center justify-center rounded-md bg-amber-400 px-2.5 py-1 text-white">
            <span className="font-pixel text-[10px] leading-tight">{todo.due_in}</span>
          </div>
          <div className="min-w-0">
            <div className="break-words text-sm font-bold text-amber-900">{todo.action}</div>
            {todo.reason && (
              <div className="mt-0.5 text-[11px] leading-snug text-amber-700/80">{todo.reason}</div>
            )}
          </div>
        </div>
        <button
          disabled={added}
          onClick={() => {
            setAdded(true);
            onAction?.("⏰ 已加入提醒");
          }}
          className="pixel-btn mt-2 min-h-11 w-full bg-amber-500 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {added ? "✓ 已加入提醒" : "⏰ 加入提醒"}
        </button>
      </div>
    </div>
  );
}
