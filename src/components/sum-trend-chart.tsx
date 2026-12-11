"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type SumPointChart = {
  issue: string;
  date: string;
  sum: number;
};

export function SumTrendChart({
  points,
  average,
}: {
  points: SumPointChart[];
  average: number;
}) {
  if (points.length === 0) {
    return <p className="text-sm text-muted">暂无和值走势。</p>;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis
            dataKey="issue"
            minTickGap={28}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={36}
            domain={["auto", "auto"]}
          />
          <Tooltip
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--line)",
              borderRadius: 12,
              color: "var(--ink)",
              fontSize: 12,
            }}
            formatter={(value) => [`${value}`, "和值"]}
            labelFormatter={(_label, payload) => {
              const point = payload?.[0]?.payload as SumPointChart | undefined;
              return point ? `${point.issue} · ${point.date}` : "";
            }}
          />
          <ReferenceLine
            y={average}
            stroke="#fbbf24"
            strokeDasharray="4 4"
            label={{
              value: `均值 ${average.toFixed(1)}`,
              fill: "#fbbf24",
              fontSize: 11,
              position: "insideTopRight",
            }}
          />
          <Line
            type="monotone"
            dataKey="sum"
            stroke="#38bdf8"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
