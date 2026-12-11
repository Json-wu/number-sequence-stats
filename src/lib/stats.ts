import "server-only";

import { GAME_CONFIG, type GameName } from "@/lib/constants";
import { sumNumbers } from "@/lib/format";
import { getDb } from "@/lib/mongodb";
import { cacheKeys, getRedis } from "@/lib/redis";

const CACHE_TTL_SECONDS = 60 * 60;
const CACHE_VERSION = 1;

export type LatestDraw = {
  issue: string;
  date: string;
  main: number[];
  special: number[];
};

export type NumberCount = {
  number: number;
  count: number;
};

export type FrequencyResult = {
  gameType: GameName;
  periods: number;
  main: NumberCount[];
  special: NumberCount[];
};

export type NumberOmission = {
  number: number;
  omission: number;
};

export type OmissionResult = {
  gameType: GameName;
  main: NumberOmission[];
  special: NumberOmission[];
};

export type SumPoint = {
  issue: string;
  date: string;
  main: number[];
  special: number[];
  sum: number;
};

export type SumTrend = {
  gameType: GameName;
  periods: number;
  points: SumPoint[];
  average: number;
};

type Versioned<T> = T & { version: number };

type DrawRow = {
  issue?: string;
  date?: string;
  main?: number[];
  special?: number[];
};

function normalizePeriods(periods: number): number {
  if (!Number.isFinite(periods)) {
    return 1;
  }
  return Math.min(500, Math.max(1, Math.floor(periods)));
}

async function readCache<T>(key: string): Promise<T | null> {
  try {
    const cached = await getRedis().get(key);
    return cached ? (JSON.parse(cached) as T) : null;
  } catch {
    return null;
  }
}

async function writeCache(key: string, value: unknown): Promise<void> {
  try {
    await getRedis().set(key, JSON.stringify(value), "EX", CACHE_TTL_SECONDS);
  } catch {
    // 缓存写失败时直接使用数据库结果。
  }
}

async function drawsCollection() {
  const db = await getDb();
  return db.collection<DrawRow & { gameType: GameName }>("draw_results");
}

function asDraw(row: DrawRow): LatestDraw {
  return {
    issue: row.issue ?? "",
    date: row.date ?? "",
    main: row.main ?? [],
    special: row.special ?? [],
  };
}

function countPool(
  draws: LatestDraw[],
  min: number,
  max: number,
  pick: (draw: LatestDraw) => number[],
): NumberCount[] {
  const counts = new Map<number, number>();
  for (let number = min; number <= max; number += 1) {
    counts.set(number, 0);
  }
  for (const draw of draws) {
    for (const number of pick(draw)) {
      if (counts.has(number)) {
        counts.set(number, (counts.get(number) ?? 0) + 1);
      }
    }
  }
  return [...counts].map(([number, count]) => ({ number, count }));
}

function omissionPool(
  drawsNewestFirst: LatestDraw[],
  min: number,
  max: number,
  pick: (draw: LatestDraw) => number[],
): NumberOmission[] {
  const seen = new Map<number, number>();
  drawsNewestFirst.forEach((draw, index) => {
    for (const number of pick(draw)) {
      if (number >= min && number <= max && !seen.has(number)) {
        seen.set(number, index);
      }
    }
  });

  const total = drawsNewestFirst.length;
  const result: NumberOmission[] = [];
  for (let number = min; number <= max; number += 1) {
    result.push({ number, omission: seen.get(number) ?? total });
  }
  return result;
}

export async function getLatestDraw(gameType: GameName): Promise<LatestDraw | null> {
  const cached = await readCache<LatestDraw>(cacheKeys.latest(gameType));
  if (cached && typeof cached.issue === "string" && Array.isArray(cached.main)) {
    return { ...cached, special: cached.special ?? [] };
  }

  try {
    const collection = await drawsCollection();
    const latest = await collection.findOne(
      { gameType },
      {
        sort: { issue: -1 },
        projection: { _id: 0, issue: 1, date: 1, main: 1, special: 1 },
      },
    );
    if (!latest) {
      return null;
    }
    const draw = asDraw(latest);
    await writeCache(cacheKeys.latest(gameType), draw);
    return draw;
  } catch {
    console.error(`[${gameType}] 读取最新开奖失败`);
    return null;
  }
}

async function recentDraws(gameType: GameName, periods: number): Promise<LatestDraw[]> {
  const collection = await drawsCollection();
  const rows = await collection
    .find(
      { gameType },
      { projection: { _id: 0, issue: 1, date: 1, main: 1, special: 1 } },
    )
    .sort({ issue: -1 })
    .limit(periods)
    .toArray();
  return rows.map(asDraw);
}

export async function getFrequency(
  gameType: GameName,
  periods: number,
): Promise<FrequencyResult | null> {
  const windowSize = normalizePeriods(periods);
  const key = cacheKeys.frequency(gameType, windowSize);
  const cached = await readCache<Versioned<FrequencyResult>>(key);
  if (
    cached?.version === CACHE_VERSION &&
    cached.gameType === gameType &&
    cached.periods === windowSize &&
    Array.isArray(cached.main)
  ) {
    return cached;
  }

  try {
    const rule = GAME_CONFIG[gameType];
    const draws = await recentDraws(gameType, windowSize);
    const result: Versioned<FrequencyResult> = {
      version: CACHE_VERSION,
      gameType,
      periods: windowSize,
      main: countPool(draws, rule.mainMin, rule.mainMax, (draw) => draw.main),
      special:
        rule.specialCount > 0
          ? countPool(draws, rule.specialMin, rule.specialMax, (draw) => draw.special)
          : [],
    };
    await writeCache(key, result);
    return result;
  } catch {
    console.error(`[${gameType}] 读取出现次数失败`);
    return null;
  }
}

export async function getOmission(gameType: GameName): Promise<OmissionResult | null> {
  const key = cacheKeys.omission(gameType);
  const cached = await readCache<Versioned<OmissionResult>>(key);
  if (
    cached?.version === CACHE_VERSION &&
    cached.gameType === gameType &&
    Array.isArray(cached.main)
  ) {
    return cached;
  }

  try {
    const collection = await drawsCollection();
    const rows = await collection
      .find({ gameType }, { projection: { _id: 0, main: 1, special: 1 } })
      .sort({ issue: -1 })
      .toArray();
    const draws = rows.map((row) => asDraw(row));
    const rule = GAME_CONFIG[gameType];
    const result: Versioned<OmissionResult> = {
      version: CACHE_VERSION,
      gameType,
      main: omissionPool(draws, rule.mainMin, rule.mainMax, (draw) => draw.main),
      special:
        rule.specialCount > 0
          ? omissionPool(draws, rule.specialMin, rule.specialMax, (draw) => draw.special)
          : [],
    };
    await writeCache(key, result);
    return result;
  } catch {
    console.error(`[${gameType}] 读取遗漏失败`);
    return null;
  }
}

export async function getSumTrend(gameType: GameName, periods: number): Promise<SumTrend | null> {
  const windowSize = normalizePeriods(periods);
  const key = cacheKeys.sum(gameType, windowSize);
  const cached = await readCache<Versioned<SumTrend>>(key);
  if (
    cached?.version === CACHE_VERSION &&
    cached.gameType === gameType &&
    cached.periods === windowSize &&
    Array.isArray(cached.points)
  ) {
    return cached;
  }

  try {
    const newestFirst = await recentDraws(gameType, windowSize);
    const points = newestFirst
      .slice()
      .reverse()
      .map((draw) => ({
        issue: draw.issue,
        date: draw.date,
        main: draw.main,
        special: draw.special,
        sum: sumNumbers(draw.main),
      }));
    const average =
      points.length === 0
        ? 0
        : points.reduce((total, point) => total + point.sum, 0) / points.length;
    const result: Versioned<SumTrend> = {
      version: CACHE_VERSION,
      gameType,
      periods: windowSize,
      points,
      average,
    };
    await writeCache(key, result);
    return result;
  } catch {
    console.error(`[${gameType}] 读取和值失败`);
    return null;
  }
}

export async function getRecentHistory(gameType: GameName, periods: number): Promise<LatestDraw[]> {
  const windowSize = normalizePeriods(periods);
  try {
    const newestFirst = await recentDraws(gameType, windowSize);
    return newestFirst.slice().reverse();
  } catch {
    console.error(`[${gameType}] 读取近期记录失败`);
    return [];
  }
}

export type BacktestPoint = {
  issue: string;
  date: string;
  bestMainHits: number;
  specialHit: boolean;
  avgMainHits: number;
};

export async function getBacktestSeries(gameType: GameName): Promise<BacktestPoint[]> {
  try {
    const db = await getDb();
    const rows = await db
      .collection<BacktestPoint & { gameType: GameName }>("backtest_results")
      .find(
        { gameType },
        {
          projection: {
            _id: 0,
            issue: 1,
            date: 1,
            bestMainHits: 1,
            specialHit: 1,
            avgMainHits: 1,
          },
        },
      )
      .sort({ issue: 1 })
      .toArray();
    return rows.map((row) => ({
      issue: row.issue,
      date: row.date,
      bestMainHits: row.bestMainHits,
      specialHit: row.specialHit,
      avgMainHits: row.avgMainHits,
    }));
  } catch {
    console.error(`[${gameType}] 读取回测结果失败`);
    return [];
  }
}
