"use client";

import { formatBallNumber } from "@/lib/format";

type HeatCell = {
  number: number;
  count: number;
};

function HeatGrid({
  title,
  cells,
  pad,
  tone,
}: {
  title: string;
  cells: HeatCell[];
  pad: boolean;
  tone: "red" | "blue";
}) {
  if (cells.length === 0) {
    return null;
  }

  const max = Math.max(1, ...cells.map((cell) => cell.count));

  return (
    <div>
      <p className="mb-2 text-xs text-muted">{title}</p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1.5">
        {cells.map((cell) => {
          const ratio = cell.count / max;
          const color = tone === "red" ? "239, 68, 68" : "59, 130, 246";
          const label = formatBallNumber(cell.number, pad);
          return (
            <div key={cell.number} className="group relative">
              <div
                className="flex aspect-square items-center justify-center rounded-lg font-mono text-[11px]"
                style={{
                  backgroundColor: `rgba(${color}, ${0.14 + ratio * 0.86})`,
                  color: ratio > 0.62 ? "#ffffff" : "var(--ink)",
                }}
                title={`${label} 出现 ${cell.count} 次`}
              >
                {label}
              </div>
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-background group-hover:block">
                {label} · {cell.count} 次
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FrequencyHeatmap({
  main,
  special,
  pad,
}: {
  main: HeatCell[];
  special: HeatCell[];
  pad: boolean;
}) {
  if (main.length === 0 && special.length === 0) {
    return <p className="text-sm text-muted">暂无出现次数。</p>;
  }

  return (
    <div className="space-y-4">
      <HeatGrid title="主号" cells={main} pad={pad} tone="red" />
      <HeatGrid title="特号" cells={special} pad={pad} tone="blue" />
    </div>
  );
}
