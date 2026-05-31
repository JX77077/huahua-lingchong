"use client";

import React, { useState } from "react";
import type { KnowledgeLink as KnowledgeLinkType } from "@/lib/contract";

// 卡5 知识关联（紫·知识网生长）：把这条知识接到已学知识网上。
export default function KnowledgeLink({
  link,
  plantName,
  onViewGraph,
}: {
  link: KnowledgeLinkType;
  plantName: string;
  onViewGraph?: () => void;
}) {
  const [pulse, setPulse] = useState(false);
  return (
    <div className="pixel-card overflow-hidden border-purple-500">
      <div className="bg-purple-500 px-3 py-2 text-white sm:px-4">
        <span className="font-pixel text-[11px] min-[380px]:text-xs">🔗 知识关联</span>
      </div>
      <div className="p-3">
        <div className="rounded-lg border-2 border-purple-300 bg-purple-50 p-3">
          {/* 节点—连线—节点 的简易可视化 */}
          <div className="flex items-center justify-center gap-2">
            <span className="max-w-[42%] break-words rounded-full border-2 border-purple-400 bg-white px-2.5 py-1 text-center text-xs font-bold leading-snug text-purple-900">
              {plantName}
            </span>
            <span className="min-w-5 flex-1 border-t-2 border-dashed border-purple-400" />
            <span className="max-w-[42%] break-words rounded-full border-2 border-purple-400 bg-white px-2.5 py-1 text-center text-xs font-bold leading-snug text-purple-900">
              {link.related_to}
            </span>
          </div>
          <div className="mt-2 break-words text-center text-sm text-purple-800">
            和你已学的「{link.related_to}」<span className="font-bold">{link.relation}</span>
          </div>
        </div>
        <button
          onClick={() => {
            setPulse(true);
            onViewGraph?.();
          }}
          className={`pixel-btn mt-2 min-h-11 w-full bg-purple-500 py-2 text-sm font-bold text-white ${pulse ? "animate-poke" : ""}`}
        >
          🔗 查看知识网
        </button>
      </div>
    </div>
  );
}
