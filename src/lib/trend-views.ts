import { GAME_CODES, GAME_CONFIG, type GameName } from "@/lib/constants";
import type { TrendGroup, TrendView } from "@/lib/omission";
import type { StoredDraw } from "@/lib/trends";

export const TREND_WINDOWS = [30, 50, 100, 300] as const;
export type TrendWindow = (typeof TREND_WINDOWS)[number];

export function parseTrendWindow(value: string | undefined): TrendWindow {
  const parsed = Number(value);
  return TREND_WINDOWS.includes(parsed as TrendWindow) ? (parsed as TrendWindow) : 50;
}

const DIGIT_HEADERS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const ROAD_HEADERS = ["0", "1", "2"];
const PRIMES = new Set([1, 2, 3, 5, 7]);

function padNumber(value: number, pad: boolean): string {
  return pad ? String(value).padStart(2, "0") : String(value);
}

function headersBetween(min: number, max: number): string[] {
  const pad = max > 9;
  return Array.from({ length: max - min + 1 }, (_, index) => padNumber(min + index, pad));
}

function resultText(draw: StoredDraw, pad: boolean): string {
  return [...draw.main, ...draw.special].map((value) => padNumber(value, pad)).join(" ");
}

function numberHits(values: number[], min: number, count: number): number[] {
  return values
    .map((value) => value - min)
    .filter((index) => index >= 0 && index < count);
}

function zone(min: number, max: number): (draw: StoredDraw) => number[] {
  const count = max - min + 1;
  return (draw) => numberHits(
    draw.main.filter((value) => value >= min && value <= max),
    min,
    count,
  );
}

function specialHits(min: number, max: number): (draw: StoredDraw) => number[] {
  const count = max - min + 1;
  return (draw) => numberHits(draw.special, min, count);
}

function digitGroup(
  id: string,
  title: string,
  color: TrendGroup["color"],
  pick: (draw: StoredDraw) => number | undefined,
): TrendGroup {
  return {
    id,
    title,
    headers: DIGIT_HEADERS,
    color,
    connect: true,
    hits: (draw) => {
      const value = pick(draw);
      return value === undefined ? [] : numberHits([value], 0, 10);
    },
  };
}

function patternGroup(
  id: string,
  title: string,
  labels: [string, string],
  classify: (value: number) => string,
): TrendGroup {
  const headers: string[] = [];
  for (const first of labels) {
    for (const second of labels) {
      for (const third of labels) {
        headers.push(`${first}${second}${third}`);
      }
    }
  }
  return {
    id,
    title,
    headers,
    color: "red",
    connect: true,
    hits: (draw) => {
      const pattern = draw.main.map(classify).join("");
      const index = headers.indexOf(pattern);
      return index >= 0 ? [index] : [];
    },
  };
}

const POSITION_COLORS: Array<TrendGroup["color"]> = ["red", "blue", "green", "amber"];

function positionSpecs(count: number): Array<{ id: string; title: string; color: TrendGroup["color"] }> {
  const named =
    count === 3
      ? [
          ["hundreds", "百位"],
          ["tens", "十位"],
          ["ones", "个位"],
        ]
      : count === 5
        ? [
            ["wan", "万位"],
            ["qian", "千位"],
            ["hundreds", "百位"],
            ["tens", "十位"],
            ["ones", "个位"],
          ]
        : Array.from({ length: count }, (_, index) => [`p${index + 1}`, `${"一二三四五六七八"[index] ?? index + 1}位`]);

  return named.map(([id, title], index) => ({
    id: id ?? `p${index + 1}`,
    title: title ?? `第${index + 1}位`,
    color: POSITION_COLORS[index % POSITION_COLORS.length] ?? "red",
  }));
}

function digitViews(gameType: GameName): TrendView[] {
  const rule = GAME_CONFIG[gameType];
  const positions = positionSpecs(rule.mainCount);
  const result = (draw: StoredDraw) => resultText(draw, false);
  const sumOf = (draw: StoredDraw) => draw.main.reduce((total, value) => total + value, 0);
  const spanOf = (draw: StoredDraw) => Math.max(...draw.main) - Math.min(...draw.main);
  const specialGroup: TrendGroup | null =
    rule.specialCount > 0
      ? {
          id: "special",
          title: "特号",
          headers: headersBetween(rule.specialMin, rule.specialMax),
          color: "blue",
          connect: rule.specialCount === 1,
          hits: specialHits(rule.specialMin, rule.specialMax),
        }
      : null;
  const views: TrendView[] = [
    {
      id: "base",
      name: "基本走势",
      result,
      extras: [],
      groups: [
        ...positions.map((position, index) =>
          digitGroup(position.id, position.title, position.color, (draw) => draw.main[index]),
        ),
        ...(specialGroup ? [specialGroup] : []),
      ],
    },
    ...positions.map((position, index) => ({
      id: position.id,
      name: `${position.title}走势`,
      result,
      extras: [],
      groups: [digitGroup(position.id, position.title, position.color, (draw) => draw.main[index])],
    })),
    {
      id: "sum",
      name: "和值和尾",
      result,
      extras: [
        { title: "和值", value: (draw) => String(sumOf(draw)) },
        { title: "和尾", value: (draw) => String(sumOf(draw) % 10) },
      ],
      groups: [
        digitGroup("tail", "和尾", "amber", (draw) => sumOf(draw) % 10),
      ],
    },
    {
      id: "span",
      name: "跨度走势",
      result,
      extras: [{ title: "跨度", value: (draw) => String(spanOf(draw)) }],
      groups: [digitGroup("span", "跨度", "red", spanOf)],
    },
    {
      id: "road",
      name: "012路综合",
      result,
      extras: [],
      groups: [
        ...positions.map((position, index) => ({
          id: `road-${position.id}`,
          title: position.title,
          headers: ROAD_HEADERS,
          color: position.color,
          connect: true,
          hits: (draw: StoredDraw) => numberHits([((draw.main[index] ?? 0) % 3 + 3) % 3], 0, 3),
        })),
      ],
    },
  ];

  if (specialGroup) {
    views.push({
      id: "special",
      name: "特号走势",
      result,
      extras: [],
      groups: [specialGroup],
    });
  }

  if (rule.mainCount === 3 && rule.specialCount === 0) {
    views.push(
      {
        id: "odd",
        name: "奇偶形态",
        result,
        extras: [],
        groups: [
          patternGroup("odd", "奇偶", ["奇", "偶"], (value) => (value % 2 === 1 ? "奇" : "偶")),
        ],
      },
      {
        id: "size",
        name: "大小形态",
        result,
        extras: [],
        groups: [
          patternGroup("size", "大小", ["大", "小"], (value) => (value >= 5 ? "大" : "小")),
        ],
      },
      {
        id: "prime",
        name: "质合形态",
        result,
        extras: [],
        groups: [
          patternGroup("prime", "质合", ["质", "合"], (value) => (PRIMES.has(value) ? "质" : "合")),
        ],
      },
    );
  }

  return views;
}

function distributionViews(gameType: GameName): TrendView[] {
  const rule = GAME_CONFIG[gameType];
  const pad = rule.mainMax > 9;
  const result = (draw: StoredDraw) => resultText(draw, pad);
  const spanOf = (draw: StoredDraw) =>
    Math.max(...draw.main) - Math.min(...draw.main);
  const spanMax = rule.mainMax - rule.mainMin;
  const zones = ballZones(gameType);

  const mainGroups: TrendGroup[] = zones.map(([title, min, max], index) => ({
    id: `zone-${index}`,
    title: `主号${title}`,
    headers: headersBetween(min, max),
    color: "red",
    connect: false,
    hits: zone(min, max),
  }));
  const specialGroup: TrendGroup | null =
    rule.specialCount > 0
      ? {
          id: "special",
          title: "特号",
          headers: headersBetween(rule.specialMin, rule.specialMax),
          color: "blue",
          connect: rule.specialCount === 1,
          hits: specialHits(rule.specialMin, rule.specialMax),
        }
      : null;

  return [
    {
      id: "base",
      name: "基本走势",
      result,
      extras: [],
      groups: specialGroup ? [...mainGroups, specialGroup] : mainGroups,
    },
    {
      id: "main",
      name: "主号分布",
      result,
      extras: [],
      groups: [
        {
          id: "main",
          title: "主号",
          headers: headersBetween(rule.mainMin, rule.mainMax),
          color: "red",
          connect: false,
          hits: (draw) => numberHits(draw.main, rule.mainMin, rule.mainMax - rule.mainMin + 1),
        },
      ],
    },
    ...(specialGroup
      ? [
          {
            id: "special",
            name: "特号走势",
            result,
            extras: [],
            groups: [specialGroup],
          },
        ]
      : []),
    {
      id: "span",
      name: "跨度走势",
      result,
      extras: [{ title: "跨度", value: (draw) => String(spanOf(draw)) }],
      groups: [
        {
          id: "span",
          title: "跨度",
          headers: headersBetween(0, spanMax),
          color: "amber",
          connect: true,
          hits: (draw) => numberHits([spanOf(draw)], 0, spanMax + 1),
        },
      ],
    },
  ];
}

function ballZones(gameType: GameName): Array<[string, number, number]> {
  if (gameType === GAME_CODES.shuangseq) {
    return [
      ["一区", 1, 11],
      ["二区", 12, 22],
      ["三区", 23, 33],
    ];
  }
  if (gameType === GAME_CODES.daletou) {
    return [
      ["一区", 1, 12],
      ["二区", 13, 24],
      ["三区", 25, 35],
    ];
  }
  if (gameType === GAME_CODES.qilecai) {
    return [
      ["一区", 1, 10],
      ["二区", 11, 20],
      ["三区", 21, 30],
    ];
  }

  const rule = GAME_CONFIG[gameType];
  const width = Math.ceil((rule.mainMax - rule.mainMin + 1) / 4);
  const titles = ["一区", "二区", "三区", "四区"];
  const zones: Array<[string, number, number]> = [];
  for (let index = 0; index < titles.length; index += 1) {
    const min = rule.mainMin + index * width;
    if (min > rule.mainMax) {
      break;
    }
    const title = titles[index];
    if (!title) {
      break;
    }
    zones.push([title, min, Math.min(rule.mainMax, min + width - 1)]);
  }
  return zones;
}

export function trendViews(gameType: GameName): TrendView[] {
  if (GAME_CONFIG[gameType].ordered) {
    return digitViews(gameType);
  }
  return distributionViews(gameType);
}

export function resolveTrendView(gameType: GameName, viewId: string | undefined): TrendView {
  const views = trendViews(gameType);
  return views.find((view) => view.id === viewId) ?? views[0]!;
}
