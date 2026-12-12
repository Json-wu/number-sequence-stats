import { GAME_CODES, GAME_CONFIG, type GameName } from "../../lib/constants";
import {
  publicError,
  requestJson,
  sleep,
  SPORTTERY_HEADERS,
  REQUEST_INTERVAL_MS,
} from "./http";
import { dedupeByIssue, normalizeDraw, parseIntegerList, pickLatest } from "./normalize";
import type { DrawRecord, FetchOptions } from "./types";

const HISTORY_ENDPOINT =
  "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry";
const PAGE_SIZE = 100;

const GAME_NO: Partial<Record<GameName, string>> = {
  [GAME_CODES.daletou]: "85",
  [GAME_CODES.pailisan]: "35",
  [GAME_CODES.pailiwu]: "350133",
  [GAME_CODES.qixingcai]: "04",
};

type HistoryRow = {
  lotteryDrawNum?: string;
  lotteryDrawTime?: string;
  lotteryDrawResult?: string;
};

type HistoryResponse = {
  success?: boolean;
  errorCode?: string;
  value?: {
    list?: HistoryRow[];
    pageNo?: number;
    pages?: number;
  };
};

export function isSportteryGame(gameType: GameName): boolean {
  return GAME_NO[gameType] !== undefined;
}

function readResultNumbers(value: string, total: number): number[] | null {
  const spaced = parseIntegerList(value.replace(/,/g, " "));
  if (spaced && spaced.length === total) {
    return spaced;
  }

  const compact = value.replace(/\D/g, "");
  if (compact.length === total) {
    return [...compact].map((char) => Number(char));
  }
  return null;
}

export function parseSportteryRow(gameType: GameName, row: HistoryRow): DrawRecord | null {
  const rule = GAME_CONFIG[gameType];
  const total = rule.mainCount + rule.specialCount;
  const numbers = readResultNumbers(row.lotteryDrawResult ?? "", total);
  if (!numbers) {
    return null;
  }

  return normalizeDraw(
    gameType,
    row.lotteryDrawNum ?? "",
    row.lotteryDrawTime ?? "",
    numbers.slice(0, rule.mainCount),
    numbers.slice(rule.mainCount),
  );
}

function buildPageUrl(gameNo: string, pageNo: number): string {
  const url = new URL(HISTORY_ENDPOINT);
  url.searchParams.set("gameNo", gameNo);
  url.searchParams.set("provinceId", "0");
  url.searchParams.set("pageSize", String(PAGE_SIZE));
  url.searchParams.set("isVerify", "1");
  url.searchParams.set("pageNo", String(pageNo));
  return url.toString();
}

async function fetchPages(gameType: GameName, latestOnly: boolean, timeoutMs?: number): Promise<DrawRecord[]> {
  const gameNo = GAME_NO[gameType];
  if (!gameNo) {
    throw new Error(`[${gameType}] 没有对应的历史接口`);
  }

  const parsed: DrawRecord[] = [];
  let pageNo = 1;
  let pages = 1;

  while (pageNo <= pages && pageNo <= 500) {
    if (pageNo > 1) {
      await sleep(REQUEST_INTERVAL_MS);
    }

    let payload: HistoryResponse;
    try {
      payload = await requestJson<HistoryResponse>(
        buildPageUrl(gameNo, pageNo),
        SPORTTERY_HEADERS,
        timeoutMs,
      );
    } catch (error) {
      const reason = publicError(error);
      throw new Error(`[${gameType}] 历史接口请求失败：${reason}`);
    }

    if (payload.success === false) {
      const code = payload.errorCode ? `（${payload.errorCode}）` : "";
      throw new Error(`[${gameType}] 历史接口返回失败${code}`);
    }

    const list = payload.value?.list ?? [];
    pages = Number(payload.value?.pages ?? pageNo);
    if (!Number.isFinite(pages) || pages < 1) {
      pages = pageNo;
    }

    let invalid = 0;
    for (const row of list) {
      const record = parseSportteryRow(gameType, row);
      if (record) {
        parsed.push(record);
      } else {
        invalid += 1;
      }
    }

    console.log(
      `[${gameType}] 第 ${pageNo}/${pages} 页，取得 ${list.length} 条，有效 ${list.length - invalid} 条`,
    );

    if (latestOnly || list.length === 0) {
      break;
    }
    pageNo += 1;
  }

  const deduped = dedupeByIssue(parsed);
  if (deduped.duplicateCount > 0) {
    console.log(`[${gameType}] 合并重复期号 ${deduped.duplicateCount} 条`);
  }

  const records = latestOnly ? pickLatest(deduped.records) : deduped.records;
  if (records.length === 0) {
    throw new Error(`[${gameType}] 历史接口没有解析到开奖记录`);
  }

  if (latestOnly) {
    console.log(`[${gameType}] 最新期号 ${records[0]?.issue}`);
  }

  return records;
}

export async function fetchSporttery(
  gameType: GameName,
  options?: FetchOptions,
): Promise<DrawRecord[]> {
  return fetchPages(gameType, options?.latestOnly ?? false, options?.timeoutMs);
}

export async function fetchAll(options?: FetchOptions): Promise<DrawRecord[]> {
  return fetchSporttery(GAME_CODES.daletou, options);
}
