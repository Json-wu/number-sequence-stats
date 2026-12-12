import { GAME_CODES, type GameName } from "../../lib/constants";
import { publicError, requestJson, sleep, REQUEST_INTERVAL_MS } from "./http";
import { dedupeByIssue, normalizeDraw, pickLatest } from "./normalize";
import type { DrawRecord, FetchOptions } from "./types";

type RemoteRow = {
  issue?: string;
  date?: string;
  main?: number[];
  special?: number[];
};

type RemotePayload = {
  list?: RemoteRow[];
  data?: RemoteRow[];
};

export function isThirdPartyConfigured(): boolean {
  return Boolean(process.env.THIRD_PARTY_API_URL && process.env.THIRD_PARTY_API_KEY);
}

function readRows(payload: RemotePayload): RemoteRow[] {
  if (Array.isArray(payload.list)) {
    return payload.list;
  }
  if (Array.isArray(payload.data)) {
    return payload.data;
  }
  throw new Error("第三方接口返回结构无法识别");
}

export async function fetchThirdParty(
  gameType: GameName,
  options?: FetchOptions,
): Promise<DrawRecord[]> {
  const endpoint = process.env.THIRD_PARTY_API_URL;
  const apiKey = process.env.THIRD_PARTY_API_KEY;
  if (!endpoint || !apiKey) {
    throw new Error(
      `[${gameType}] 未配置 THIRD_PARTY_API_URL 或 THIRD_PARTY_API_KEY`,
    );
  }

  const latestOnly = options?.latestOnly ?? false;
  console.log(`[${gameType}] 正在请求第三方兜底接口`);

  let payload: RemotePayload;
  try {
    const url = new URL(endpoint);
    url.searchParams.set("gameType", gameType);
    url.searchParams.set("latest", latestOnly ? "1" : "0");
    payload = await requestJson<RemotePayload>(url.toString(), {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
    }, options?.timeoutMs);
  } catch (error) {
    throw new Error(`[${gameType}] 第三方接口请求失败：${publicError(error)}`);
  }

  const records: DrawRecord[] = [];
  for (const row of readRows(payload)) {
    if (!row.issue || !row.date || !Array.isArray(row.main)) {
      continue;
    }
    const record = normalizeDraw(
      gameType,
      row.issue,
      row.date,
      row.main,
      Array.isArray(row.special) ? row.special : [],
    );
    if (record) {
      records.push(record);
    }
  }

  const deduped = dedupeByIssue(records);
  const selected = latestOnly ? pickLatest(deduped.records) : deduped.records;
  if (selected.length === 0) {
    throw new Error(`[${gameType}] 第三方接口没有解析到开奖记录`);
  }

  console.log(
    latestOnly
      ? `[${gameType}] 第三方最新期号 ${selected[0]?.issue}`
      : `[${gameType}] 第三方解析完成，有效 ${selected.length} 条`,
  );
  return selected;
}

export async function fetchAll(options?: FetchOptions): Promise<DrawRecord[]> {
  const games = Object.values(GAME_CODES);
  const records: DrawRecord[] = [];

  for (let index = 0; index < games.length; index += 1) {
    if (index > 0) {
      await sleep(REQUEST_INTERVAL_MS);
    }
    const game = games[index];
    if (!game) {
      continue;
    }
    records.push(...(await fetchThirdParty(game, options)));
  }

  return records;
}
