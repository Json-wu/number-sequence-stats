import { formatGameChoices, GAME_CODES, resolveGameName, type GameName } from "../lib/constants";
import { closeMongoClient, getDb } from "../lib/mongodb";
import { generatePredictions, type HistoryDraw, type PredictionGroup } from "../lib/predictor";
import { scoreGroups } from "../lib/model/engine";
import { loadLocalEnv } from "./load-env";

type BacktestArgs = {
  latestOnly: boolean;
  game?: GameName;
  from: number;
  to: number | "latest";
};

type StoredDraw = HistoryDraw;

type BacktestDocument = {
  gameType: GameName;
  issue: string;
  date: string;
  bestMainHits: number;
  specialHit: boolean;
  avgMainHits: number;
};

const USAGE = `用法：
  npm run backtest -- --game=大勒头 --from=200
  npm run backtest -- --game=霜色球 --from=200 --to=latest
  npm run backtest -- --latest

--game    序列名称，也接受拼音 key：${formatGameChoices()}
--from    从历史第几期开始，含本期，默认 200
--to      结束期序，或 latest。默认 latest
--latest  只回测每个序列的最新一期；已回测则跳过。可不带 --game`;

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function readOption(argv: string[], index: number, name: string): { value: string; next: number } {
  const arg = argv[index] ?? "";
  if (arg.startsWith(`${name}=`)) {
    return { value: arg.slice(name.length + 1), next: index };
  }
  if (arg === name) {
    const value = argv[index + 1];
    if (!value) {
      throw new Error(`${name} 缺少取值\n${USAGE}`);
    }
    return { value, next: index + 1 };
  }
  throw new Error(`无法识别的参数：${arg}\n${USAGE}`);
}

export function parseBacktestArgs(argv: string[]): BacktestArgs {
  let game: GameName | undefined;
  let from = 200;
  let to: number | "latest" = "latest";
  let latestOnly = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (arg === "--latest") {
      latestOnly = true;
      continue;
    }
    if (arg === "--game" || arg.startsWith("--game=")) {
      const read = readOption(argv, index, "--game");
      index = read.next;
      const resolved = resolveGameName(safeDecode(read.value));
      if (!resolved) {
        throw new Error(`无法识别的序列：${read.value}。可选：${formatGameChoices()}\n${USAGE}`);
      }
      game = resolved;
      continue;
    }
    if (arg === "--from" || arg.startsWith("--from=")) {
      const read = readOption(argv, index, "--from");
      index = read.next;
      from = Number(read.value);
      continue;
    }
    if (arg === "--to" || arg.startsWith("--to=")) {
      const read = readOption(argv, index, "--to");
      index = read.next;
      to = read.value === "latest" ? "latest" : Number(read.value);
      continue;
    }
    throw new Error(`无法识别的参数：${arg}\n${USAGE}`);
  }

  if (!latestOnly && !game) {
    throw new Error(`请指定 --game，或使用 --latest\n${USAGE}`);
  }
  if (!latestOnly && (!Number.isInteger(from) || from < 31)) {
    throw new Error(`--from 需要大于等于 31 的整数\n${USAGE}`);
  }
  if (!latestOnly && to !== "latest" && (!Number.isInteger(to) || to < from)) {
    throw new Error(`--to 需要是 latest，或大于等于 --from 的整数\n${USAGE}`);
  }
  return { latestOnly, game, from, to };
}

function scoreIssue(game: GameName, groups: PredictionGroup[], actual: StoredDraw): Pick<BacktestDocument, "bestMainHits" | "specialHit" | "avgMainHits"> {
  const score = scoreGroups(game, groups, actual);
  return { bestMainHits: score.bestMainHits, avgMainHits: score.avgMainHits, specialHit: score.bestSpecialHits > 0 };
}

function summarize(rows: BacktestDocument[]): void {
  if (rows.length === 0) {
    console.log("没有可汇总的回测结果");
    return;
  }
  const averageBest =
    rows.reduce((total, row) => total + row.bestMainHits, 0) / rows.length;
  const averageHits = rows.reduce((total, row) => total + row.avgMainHits, 0) / rows.length;
  const specialHits = rows.filter((row) => row.specialHit).length;
  const buckets = { 0: 0, 1: 0, 2: 0, "3+": 0 };
  for (const row of rows) {
    if (row.bestMainHits <= 0) {
      buckets[0] += 1;
    } else if (row.bestMainHits === 1) {
      buckets[1] += 1;
    } else if (row.bestMainHits === 2) {
      buckets[2] += 1;
    } else {
      buckets["3+"] += 1;
    }
  }
  console.log(`平均主号最大重合数 ${averageBest.toFixed(3)}`);
  console.log(`平均主号重合数 ${averageHits.toFixed(3)}`);
  console.log(`特号命中率 ${((specialHits / rows.length) * 100).toFixed(1)}%（10 组中任一特号命中）`);
  console.log(
    `重合数分布 0: ${buckets[0]}，1: ${buckets[1]}，2: ${buckets[2]}，3+: ${buckets["3+"]}`,
  );
}

async function loadHistory(game: GameName): Promise<StoredDraw[]> {
  const db = await getDb();
  const draws = await db
    .collection<StoredDraw & { gameType: GameName }>("draw_results")
    .find(
      { gameType: game },
      { projection: { _id: 0, issue: 1, date: 1, main: 1, special: 1 } },
    )
    .sort({ issue: 1 })
    .toArray();
  return draws.map((draw) => ({
    issue: draw.issue,
    date: draw.date,
    main: draw.main ?? [],
    special: draw.special ?? [],
  }));
}

export async function runLatestBacktest(game?: GameName): Promise<void> {
  const db = await getDb();
  const results = db.collection<BacktestDocument>("backtest_factor_results");
  await results.createIndex({ gameType: 1, issue: 1 }, { unique: true });
  const games = game ? [game] : (Object.values(GAME_CODES) as GameName[]);

  for (const name of games) {
    const history = await loadHistory(name);
    const actual = history.at(-1);
    if (!actual || history.length < 31) {
      console.log(`[${name}] 历史不足，跳过最新一期`);
      continue;
    }
    const existing = await results.findOne(
      { gameType: name, issue: actual.issue },
      { projection: { _id: 1 } },
    );
    if (existing) {
      console.log(`[${name}] 最新一期 ${actual.issue} 已回测，跳过`);
      continue;
    }
    const groups = generatePredictions(name, history.slice(0, -1), 10);
    const score = scoreIssue(name, groups, actual);
    await results.insertOne({
      gameType: name,
      issue: actual.issue,
      date: actual.date,
      ...score,
    });
    console.log(
      `[${name}] 已回测最新一期 ${actual.issue}，最大重合 ${score.bestMainHits}，平均重合 ${score.avgMainHits.toFixed(3)}`,
    );
  }
}

export async function runBacktest(args: BacktestArgs): Promise<void> {
  if (!args.game) {
    throw new Error(`请指定 --game\n${USAGE}`);
  }
  const game = args.game;
  const db = await getDb();
  const results = db.collection<BacktestDocument>("backtest_factor_results");
  await results.createIndex({ gameType: 1, issue: 1 }, { unique: true });

  const history = await loadHistory(game);
  const start = args.from - 1;
  const end = args.to === "latest" ? history.length : Math.min(history.length, args.to);
  if (start >= history.length) {
    throw new Error(`[${game}] 历史只有 ${history.length} 期，开始期序超出范围`);
  }

  const window = history.slice(start, end);
  const existing = await results
    .find({ gameType: game, issue: { $in: window.map((draw) => draw.issue) } }, { projection: { issue: 1 } })
    .toArray();
  const done = new Set(existing.map((row) => row.issue));
  const pending = window.filter((draw) => !done.has(draw.issue));
  console.log(`[${game}] 区间 ${window.length} 期，已有 ${done.size} 期，待回测 ${pending.length} 期`);

  const batch: BacktestDocument[] = [];
  const flush = async () => {
    if (batch.length === 0) {
      return;
    }
    await results.insertMany(batch, { ordered: false });
    batch.length = 0;
  };

  let finished = 0;
  for (let index = start; index < end; index += 1) {
    const actual = history[index];
    if (!actual || done.has(actual.issue)) {
      continue;
    }
    const groups = generatePredictions(game, history.slice(0, index), 10);
    const score = scoreIssue(game, groups, actual);
    batch.push({
      gameType: game,
      issue: actual.issue,
      date: actual.date,
      ...score,
    });
    finished += 1;
    if (batch.length >= 100) {
      await flush();
    }
    if (finished % 200 === 0 || finished === pending.length) {
      console.log(`[${game}] 已回测 ${finished}/${pending.length}`);
    }
  }
  await flush();

  const stored = await results
    .find(
      { gameType: game, issue: { $in: window.map((draw) => draw.issue) } },
      { projection: { _id: 0, bestMainHits: 1, specialHit: 1, avgMainHits: 1 } },
    )
    .toArray();
  console.log(`[${game}] 汇总 ${stored.length} 期`);
  summarize(stored);
}

async function main(): Promise<void> {
  loadLocalEnv();
  try {
    const args = parseBacktestArgs(process.argv.slice(2));
    if (args.latestOnly) {
      await runLatestBacktest(args.game);
    } else {
      await runBacktest(args);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeMongoClient();
  }
}

const invokedPath = process.argv[1]?.replaceAll("\\", "/") ?? "";
if (invokedPath.endsWith("/src/scripts/backtest.ts")) {
  void main();
}
