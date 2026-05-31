// 卡2.5 — 知识录入卡：展示从视频提取的要点，让用户感知"知识库在生长"
"use client";

interface Props {
  plant: string;
  tips: string[];
  sourceCount: number;
  onAction?: (msg: string) => void;
}

export default function IngestedCard({ plant, tips, sourceCount, onAction }: Props) {
  if (!tips.length) return null;
  return (
    <div className="pixel-card w-full p-4" onClick={() => onAction?.("📖 知识已录入！")}>

      <div className="mb-2 flex items-center gap-2">
        <span className="text-base">📖</span>
        <span className="text-sm font-bold text-leaf-900">
          {plant}的知识已录入图鉴
        </span>
        <span className="ml-auto pixel-chip bg-leaf-200 px-2 py-0.5 text-[10px] font-bold text-leaf-700">
          第{sourceCount}条视频
        </span>
      </div>
      <ul className="space-y-1">
        {tips.map((tip, i) => (
          <li key={i} className="flex gap-2 text-xs text-leaf-800">
            <span className="mt-0.5 shrink-0 text-leaf-500">▸</span>
            <span>{tip}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
