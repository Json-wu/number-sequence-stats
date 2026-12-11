import type { StoredDraw } from "@/lib/trends";

export type BallColor = "red" | "blue" | "green" | "amber";

export type TrendExtra = {
  title: string;
  value: (draw: StoredDraw) => string;
};

export type TrendGroup = {
  id: string;
  title: string;
  headers: string[];
  color: BallColor;
  connect: boolean;
  hits: (draw: StoredDraw) => number[];
};

export type TrendView = {
  id: string;
  name: string;
  result: (draw: StoredDraw) => string;
  extras: TrendExtra[];
  groups: TrendGroup[];
};

export type OmissionCell = {
  text: string;
  hit: boolean;
  omit: number;
};

export type OmissionRow = {
  issue: string;
  weekday: string;
  result: string;
  extras: string[];
  groups: OmissionCell[][];
};

export type OmissionTable = {
  extraTitles: string[];
  groups: Array<Pick<TrendGroup, "id" | "title" | "headers" | "color" | "connect">>;
  rows: OmissionRow[];
  summaries: Array<{ label: string; values: string[] }>;
};

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

function weekday(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) {
    return "";
  }
  return WEEKDAYS[new Date(year, month - 1, day).getDay()] ?? "";
}

function columnStats(cells: OmissionCell[]): {
  count: string;
  average: string;
  maxOmit: string;
  maxRun: string;
} {
  let count = 0;
  let maxOmit = 0;
  let run = 0;
  let maxRun = 0;

  for (const cell of cells) {
    maxOmit = Math.max(maxOmit, cell.omit);
    if (cell.hit) {
      count += 1;
      run += 1;
      maxRun = Math.max(maxRun, run);
    } else {
      run = 0;
    }
  }

  const average = count === 0 ? cells.length : Math.round((cells.length - count) / count);
  return {
    count: String(count),
    average: String(average),
    maxOmit: String(maxOmit),
    maxRun: String(maxRun),
  };
}

export function buildOmissionTable(
  draws: StoredDraw[],
  view: TrendView,
  windowSize: number,
): OmissionTable {
  const misses = view.groups.map((group) => group.headers.map(() => 0));
  const rows: OmissionRow[] = [];

  for (const draw of draws) {
    const groups = view.groups.map((group, groupIndex) => {
      const hitIndexes = new Set(
        group.hits(draw).filter((index) => index >= 0 && index < group.headers.length),
      );
      const missRow = misses[groupIndex] ?? [];
      return group.headers.map((header, index) => {
        if (hitIndexes.has(index)) {
          missRow[index] = 0;
          return { text: header, hit: true, omit: 0 };
        }
        const omit = (missRow[index] ?? 0) + 1;
        missRow[index] = omit;
        return { text: String(omit), hit: false, omit };
      });
    });

    rows.push({
      issue: draw.issue,
      weekday: weekday(draw.date),
      result: view.result(draw),
      extras: view.extras.map((extra) => extra.value(draw)),
      groups,
    });
  }

  const visible = rows.slice(-windowSize);
  const flatColumns = visible.reduce<OmissionCell[][]>((columns, row) => {
    row.groups.forEach((group, groupIndex) => {
      group.forEach((cell, cellIndex) => {
        const offset = view.groups
          .slice(0, groupIndex)
          .reduce((total, item) => total + item.headers.length, cellIndex);
        const column = columns[offset] ?? [];
        column.push(cell);
        columns[offset] = column;
      });
    });
    return columns;
  }, []);

  const stats = flatColumns.map((column) => columnStats(column));
  const summaries = [
    { label: "出现次数", key: "count" },
    { label: "平均遗漏", key: "average" },
    { label: "最大遗漏", key: "maxOmit" },
    { label: "最大连出", key: "maxRun" },
  ].map((item) => ({
    label: item.label,
    values: stats.map((stat) => stat[item.key as keyof typeof stat]),
  }));

  return {
    extraTitles: view.extras.map((extra) => extra.title),
    groups: view.groups.map(({ id, title, headers, color, connect }) => ({
      id,
      title,
      headers,
      color,
      connect,
    })),
    rows: visible,
    summaries,
  };
}
