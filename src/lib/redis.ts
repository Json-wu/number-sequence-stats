import Redis from "ioredis";
import type { GameName } from "./constants";

export const cacheKeys = {
  stats(gameType: GameName): string {
    return `cache:stats:${gameType}`;
  },
  latest(gameType: GameName): string {
    return `cache:latest:${gameType}`;
  },
  frequency(gameType: GameName, periods: number): string {
    return `cache:stats:${gameType}:frequency:${periods}`;
  },
  omission(gameType: GameName): string {
    return `cache:stats:${gameType}:omission`;
  },
  sum(gameType: GameName, periods: number): string {
    return `cache:stats:${gameType}:sum:${periods}`;
  },
};

const globalForRedis = globalThis as typeof globalThis & {
  redis?: Redis;
};

export function getRedis(): Redis {
  const url = process.env.REDIS_URL;
  if (!url) {
    throw new Error("缺少环境变量 REDIS_URL");
  }

  if (!globalForRedis.redis) {
    globalForRedis.redis = new Redis(url, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      enableReadyCheck: true,
      connectTimeout: 3000,
      commandTimeout: 2500,
      retryStrategy(times) {
        if (times > 2) {
          return null;
        }
        return 200;
      },
    });
    // Cache callers already handle failures and fall back to MongoDB.
    globalForRedis.redis.on("error", () => {});
  }

  return globalForRedis.redis;
}

export async function closeRedis(): Promise<void> {
  const client = globalForRedis.redis;
  globalForRedis.redis = undefined;
  if (!client) {
    return;
  }

  try {
    await client.quit();
  } catch {
    client.disconnect();
  }
}
