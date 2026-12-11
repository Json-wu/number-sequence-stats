import { cacheKeys, closeRedis, getRedis } from "../lib/redis";
import { loadLocalEnv } from "./load-env";
import { printFetchSummary, runFetchHistory, type GameSummary } from "./fetch-history";
import { runModelCycle } from "../lib/model/store";
import { closeMongoClient } from "../lib/mongodb";

async function clearGameCache(summaries: GameSummary[]): Promise<void> {
  const succeeded = summaries.filter((summary) => !summary.error);
  if (succeeded.length === 0) {
    return;
  }

  const redis = getRedis();
  for (const summary of succeeded) {
    const keys = new Set<string>([
      cacheKeys.stats(summary.gameType),
      cacheKeys.latest(summary.gameType),
    ]);
    let cursor = "0";
    do {
      const [next, found] = await redis.scan(
        cursor,
        "MATCH",
        `${cacheKeys.stats(summary.gameType)}*`,
        "COUNT",
        100,
      );
      cursor = next;
      for (const key of found) {
        keys.add(key);
      }
    } while (cursor !== "0");

    const removed = [...keys];
    await redis.del(...removed);
    console.log(`[${summary.gameType}] 已清除缓存 ${removed.join("，")}`);
  }
}

async function main(): Promise<void> {
  loadLocalEnv();
  let summaries: GameSummary[] = [];

  try {
    summaries = await runFetchHistory({ mode: "update" });
    printFetchSummary(summaries);
    try { await clearGameCache(summaries); } catch {
      console.error("缓存清理失败，将等待缓存自然过期");
    }
    for (const summary of summaries.filter(item => !item.error)) {
      try {
        const result = await runModelCycle(summary.gameType);
        console.log(`[${summary.gameType}] 模型核验 ${result.settled} 期，${result.created ? "已保存新预测" : result.reason ?? "无新预测"}`);
      } catch {
        console.error(`[${summary.gameType}] 模型闭环更新失败`);
        process.exitCode = 1;
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeRedis();
    await closeMongoClient();
  }

  if (summaries.some((summary) => summary.error)) {
    process.exitCode = 1;
  }
}

void main();
