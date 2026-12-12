import { formatGameChoices, GAME_CODES, GAME_CONFIG, resolveGameName, type GameName } from "../lib/constants";
import { closeMongoClient, getDb } from "../lib/mongodb";
import { loadLocalEnv } from "./load-env";
import { REQUEST_INTERVAL_MS, sleep } from "./sources/http";
import { fetchFucai3d, fetchKuaileba, fetchQilecai, fetchShuangseq } from "./sources/fivehundred";
import { fetchSporttery, isSportteryGame } from "./sources/sporttery";
import { fetchThirdParty, isThirdPartyConfigured } from "./sources/third-party";
import type { DrawDocument, DrawRecord, FetchOptions } from "./sources/types";
import { upsertDraws, type UpsertCounts } from "./upsert-draws";
import { fetchPublicText } from "./sources/public-text";
import { invalidateGameCache } from "../lib/cache-invalidation";
import { closeRedis } from "../lib/redis";

export type FetchMode = "full" | "update";

export type FetchArgs = {
  mode: FetchMode;
  game?: GameName;
};

export type GameSummary = UpsertCounts & {
  gameType: GameName;
  fetched: number;
  error?: string;
};

const USAGE = `用法：
  npm run fetch:history -- --full
  npm run fetch:history -- --update
  npm run fetch:history -- --full --game=大勒头

--full    拉取全部历史
--update  只拉取最新一期
--game    只拉取指定序列，也接受拼音 key：${formatGameChoices()}`;

export function parseFetchArgs(argv: string[]): FetchArgs {
  if (argv.includes("--full") && argv.includes("--update")) {
    throw new Error(`不能同时指定 --full 和 --update\n${USAGE}`);
  }

  let mode: FetchMode | undefined;
  let game: GameName | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--full") {
      mode = "full";
      continue;
    }
    if (arg === "--update") {
      mode = "update";
      continue;
    }

    let gameValue: string | undefined;
    if (arg?.startsWith("--game=")) {
      gameValue = arg.slice("--game=".length);
    } else if (arg === "--game") {
      gameValue = argv[index + 1];
      index += 1;
    } else {
      throw new Error(`无法识别的参数：${arg ?? ""}\n${USAGE}`);
    }

    if (!gameValue) {
      throw new Error(`--game 需要序列名称\n${USAGE}`);
    }

    const resolved = resolveGameName(safeDecode(gameValue));
    if (!resolved) {
      throw new Error(
        `无法识别的序列：${gameValue}。可选：${formatGameChoices()}\n${USAGE}`,
      );
    }
    game = resolved;
  }

  if (!mode) {
    throw new Error(`请指定 --full 或 --update\n${USAGE}`);
  }

  return { mode, game };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function fetchPrimary(
  gameType: GameName,
  options: FetchOptions,
): Promise<DrawRecord[]> {
  if (isSportteryGame(gameType)) {
    return fetchSporttery(gameType, options);
  }
  if (gameType === GAME_CODES.shuangseq) {
    return fetchShuangseq(options);
  }
  if (gameType === GAME_CODES.qilecai) {
    return fetchQilecai(options);
  }
  if (gameType === GAME_CODES.kuaileba) {
    return fetchKuaileba(options);
  }
  return fetchFucai3d(options);
}

export async function fetchGame(
  gameType: GameName,
  options: FetchOptions,
): Promise<DrawRecord[]> {
  try {
    return (await fetchPrimary(gameType, options)).map(record => ({ ...record, source: isSportteryGame(gameType) ? "sporttery" : "500-history" }));
  } catch (error) {
    const reason = error instanceof Error ? error.message : "拉取失败";
    console.error(`[${gameType}] 主源不可用：${reason}；尝试公开文本源`);
    try {
      await sleep(REQUEST_INTERVAL_MS);
      const records = await fetchPublicText(gameType, options);
      console.log(`[${gameType}] 公开文本源有效记录 ${records.length} 条`);
      return records;
    } catch {
      console.error(`[${gameType}] 公开文本源不可用`);
    }
    if (!isThirdPartyConfigured()) {
      throw new Error(
        `${reason}；未配置 THIRD_PARTY_API_URL / THIRD_PARTY_API_KEY，已跳过兜底`,
      );
    }

    console.error(`${reason}；改为请求第三方兜底`);
    await sleep(REQUEST_INTERVAL_MS);
    return fetchThirdParty(gameType, options);
  }
}

export async function runFetchHistory(args: FetchArgs): Promise<GameSummary[]> {
  loadLocalEnv();
  const games = args.game
    ? [args.game]
    : (Object.keys(GAME_CONFIG) as GameName[]);
  const options: FetchOptions = { latestOnly: args.mode === "update" };
  const summaries: GameSummary[] = [];

  try {
    const db = await getDb();
    const collection = db.collection<DrawDocument>("draw_results");
    await collection.createIndex({ gameType: 1, issue: 1 }, { unique: true });
    console.log("已确认 draw_results 的 gameType + issue 唯一索引");

    for (let index = 0; index < games.length; index += 1) {
      const gameType = games[index];
      if (!gameType) {
        continue;
      }
      if (index > 0) {
        await sleep(REQUEST_INTERVAL_MS);
      }

      try {
        const records = await fetchGame(gameType, options);
        const counts = await upsertDraws(collection, records);
        try { await invalidateGameCache(gameType); } catch {
          console.error(`[${gameType}] 缓存失效失败，等待自然过期`);
        }
        summaries.push({ gameType, fetched: records.length, ...counts });
        console.log(
          `[${gameType}] 入库完成：新增 ${counts.inserted}，更新 ${counts.updated}，跳过 ${counts.skipped}`,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "拉取失败";
        console.error(message);
        summaries.push({
          gameType,
          fetched: 0,
          inserted: 0,
          updated: 0,
          skipped: 0,
          error: message,
        });
      }
    }
  } finally {
    await closeMongoClient();
    await closeRedis();
  }

  return summaries;
}

export function printFetchSummary(summaries: GameSummary[]): void {
  console.log("拉取汇总");
  for (const summary of summaries) {
    if (summary.error) {
      console.log(`${summary.gameType}  失败  ${summary.error}`);
      continue;
    }
    console.log(
      `${summary.gameType}  新增 ${summary.inserted}  更新 ${summary.updated}  跳过 ${summary.skipped}`,
    );
  }
}

async function main(): Promise<void> {
  try {
    loadLocalEnv();
    const args = parseFetchArgs(process.argv.slice(2));
    const summaries = await runFetchHistory(args);
    printFetchSummary(summaries);
    if (summaries.some((summary) => summary.error)) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

const invokedPath = process.argv[1]?.replaceAll("\\", "/") ?? "";
if (invokedPath.endsWith("/src/scripts/fetch-history.ts")) {
  void main();
}
