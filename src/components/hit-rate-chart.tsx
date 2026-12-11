"use client";

import { useLayoutEffect, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type HitPoint = {
  issue: string;
  bestMainHits: number;
};

const POINT_WIDTH = 12;
const AXIS_HEIGHT = 28;

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--line)",
  borderRadius: 12,
  color: "var(--ink)",
  fontSize: 12,
};

const axisTick = { fill: "var(--muted)", fontSize: 11 };

function highestHit(points: HitPoint[]): number {
  let max = 1;
  for (const point of points) {
    if (point.bestMainHits > max) {
      max = point.bestMainHits;
    }
  }
  return max;
}

export function HitRateChart({ points }: { points: HitPoint[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [paneHeight, setPaneHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }
    scroller.scrollLeft = scroller.scrollWidth;
    setPaneHeight(scroller.clientHeight);
  }, [points]);

  if (points.length === 0) {
    return (
      <div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={[{ issue: "", bestMainHits: null }]} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="issue" height={AXIS_HEIGHT} tick={axisTick} tickLine={false} axisLine={false} />
              <YAxis domain={[0, 5]} tick={axisTick} tickLine={false} axisLine={false} width={36} />
              <Line dataKey="bestMainHits" stroke="#38bdf8" dot={false} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="text-center text-sm text-muted">暂无回测记录</p>
      </div>
    );
  }

  const chartWidth = points.length * POINT_WIDTH;
  const yMax = highestHit(points);

  return (
    <div className="flex h-64 w-full min-w-0 items-start">
      <div className="w-10 shrink-0" style={{ height: paneHeight ?? "100%" }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={[{ issue: "", bestMainHits: yMax }]} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <XAxis dataKey="issue" height={AXIS_HEIGHT} tick={false} axisLine={false} tickLine={false} />
            <YAxis
              type="number"
              ticks={Array.from({ length: yMax + 1 }, (_, value) => value)}
              domain={[0, yMax]}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <Line dataKey="bestMainHits" stroke="transparent" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div ref={scrollerRef} className="h-full min-w-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-x-contain">
        <div className="h-full" style={{ width: chartWidth, minWidth: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis
                dataKey="issue"
                height={AXIS_HEIGHT}
                minTickGap={72}
                tick={axisTick}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                hide
                width={0}
                type="number"
                ticks={Array.from({ length: yMax + 1 }, (_, value) => value)}
                domain={[0, yMax]}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value) => [`${value}`, "最大重合数"]}
                labelFormatter={(label) => `期号 ${label}`}
              />
              <Line
                type="monotone"
                dataKey="bestMainHits"
                stroke="#38bdf8"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
