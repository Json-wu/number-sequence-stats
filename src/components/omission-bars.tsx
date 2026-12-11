"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type OmissionBar = {
  label: string;
  omission: number;
  pool: string;
};

export function OmissionBars({ items }: { items: OmissionBar[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted">暂无遗漏数据。</p>;
  }

  let mainHighlighted = 0;
  const data = items.map((item) => {
    const special = item.pool === "特号";
    let fill = "#71717a";
    if (special) {
      fill = "#3b82f6";
    } else if (mainHighlighted < 10) {
      fill = "#fb7185";
      mainHighlighted += 1;
    }
    return { ...item, id: `${special ? "s" : "m"}-${item.label}`, fill };
  });

  return (
    <div className="h-72 w-full min-w-0 overflow-x-auto">
      <div className="h-full" style={{ minWidth: Math.max(320, items.length * 28) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis
              dataKey="id"
              interval={0}
              tickLine={false}
              axisLine={false}
              tick={(props) => {
                const item = data[props.index ?? -1];
                return (
                  <text
                    x={Number(props.x ?? 0)}
                    y={Number(props.y ?? 0)}
                    dy={12}
                    textAnchor="middle"
                    fill={item?.pool === "特号" ? "#3b82f6" : "var(--muted)"}
                    fontSize={11}
                  >
                    {item?.label}
                  </text>
                );
              }}
            />
            <YAxis
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <Tooltip
              cursor={{ fill: "rgba(148, 163, 184, 0.12)" }}
              contentStyle={{
                background: "var(--card)",
                border: "1px solid var(--line)",
                borderRadius: 12,
                color: "var(--ink)",
                fontSize: 12,
              }}
              formatter={(value, _name, item) => {
                const payload = item.payload as OmissionBar;
                return [`${value} 期`, `${payload.pool}遗漏`];
              }}
            />
            <Bar dataKey="omission" isAnimationActive={false} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
