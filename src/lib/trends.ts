import type { GameName } from "@/lib/constants";
import { getDb } from "@/lib/mongodb";
import { cacheKeys, getRedis } from "@/lib/redis";

const CACHE_TTL_SECONDS = 60 * 60;
const HISTORY_VERSION = 2;

export type StoredDraw = {
  issue: string;
  date: string;
  main: number[];
  special: number[];
};

export type { LatestDraw } from "@/lib/stats";
export { getLatestDraw } from "@/lib/stats";

export type DrawHistory = {
  gameType: GameName;
  total: number;
  draws: StoredDraw[];
};

type CachedHistory = DrawHistory & {
  version: number;
};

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

function drawsCollection() {
  return getDb().then((db) => db.collection<StoredDraw>("draw_results"));
}

export async function getDrawHistory(gameType: GameName): Promise<DrawHistory | null> {
  const cached = await readCache<CachedHistory>(cacheKeys.stats(gameType));
  if (
    cached?.version === HISTORY_VERSION &&
    cached.gameType === gameType &&
    Array.isArray(cached.draws)
  ) {
    return cached;
  }

  try {
    const collection = await drawsCollection();
    const [total, draws] = await Promise.all([
      collection.countDocuments({ gameType }),
      collection
        .find(
          { gameType },
          { projection: { _id: 0, issue: 1, date: 1, main: 1, special: 1 } },
        )
        .sort({ issue: 1 })
        .toArray(),
    ]);
    const history: CachedHistory = {
      version: HISTORY_VERSION,
      gameType,
      total,
      draws: draws.map((draw) => ({
        issue: draw.issue,
        date: draw.date,
        main: draw.main,
        special: draw.special ?? [],
      })),
    };
    const latest = history.draws.at(-1) ?? null;
    await Promise.all([
      writeCache(cacheKeys.stats(gameType), history),
      writeCache(cacheKeys.latest(gameType), latest),
    ]);
    return history;
  } catch {
    console.error(`[${gameType}] 读取走势失败`);
    return null;
  }
}
