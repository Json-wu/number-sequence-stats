import * as cheerio from "cheerio";
import { GAME_CODES, type GameName } from "../../lib/constants";
import {
  HISTORY_PAGE_HEADERS,
  publicError,
  requestText,
  sleep,
  REQUEST_INTERVAL_MS,
} from "./http";
import {
  cleanCell,
  dedupeByIssue,
  normalizeDraw,
  parseDate,
  parseIntegerList,
  parseIssue,
  pickLatest,
} from "./normalize";
import type { DrawRecord, FetchOptions } from "./types";

const SHUANGSEQ_PAGE =
  "https://datachart.500.com/ssq/history/newinc/history.php";
const FUCAI3D_PAGE = "https://datachart.500.com/sd/history/inc/history.php";
const QILECAI_PAGE = "https://datachart.500.com/qlc/history/newinc/history.php";
const KUAILEBA_PAGE = "https://datachart.500.com/kl8/history/newinc/history.php";

const SHUANGSEQ_FULL_RANGE = { start: "03001", end: "99999" };
// 期号是 7 位。上限写成 99999 时页面是空表，所以放到 2099999。
const FUCAI3D_FULL_RANGE = { start: "2002001", end: "2099999" };
const QILECAI_FULL_RANGE = { start: "07001", end: "99999" };
const KUAILEBA_FULL_RANGE = { start: "2020001", end: "2099999" };

type HistoryRange = {
  start: string;
  end: string;
};

function buildPageUrl(page: string, range: HistoryRange): string {
  const url = new URL(page);
  url.searchParams.set("start", range.start);
  url.searchParams.set("end", range.end);
  return url.toString();
}

function recentShuangseqRange(now = new Date()): HistoryRange {
  const startYear = now.getFullYear() - 1;
  const start = `${String(startYear % 100).padStart(2, "0")}001`;
  return { start, end: "99999" };
}

function recentFucai3dRange(now = new Date()): HistoryRange {
  const year = now.getFullYear();
  return { start: `${year - 1}001`, end: `${year + 1}999` };
}

function recentKuailebaRange(now = new Date()): HistoryRange {
  const year = now.getFullYear();
  return { start: `${year - 1}001`, end: `${year + 1}999` };
}

function readCells($: cheerio.CheerioAPI, row: ReturnType<cheerio.CheerioAPI>): string[] {
  return row
    .find("td")
    .toArray()
    .map((cell) => cleanCell($(cell).text()));
}

function dataRows($: cheerio.CheerioAPI) {
  const scoped = $("#tdata tr");
  if (scoped.length > 0) {
    return scoped;
  }
  return $("#tablelist tr");
}

export function parseShuangseqHtml(html: string): DrawRecord[] {
  const $ = cheerio.load(html);
  const records: DrawRecord[] = [];

  dataRows($).each((_, element) => {
    const row = $(element);
    const cells = readCells($, row);
    const issue = parseIssue(cells[0] ?? "");
    const date = [...cells].reverse().map(parseDate).find(Boolean);
    if (!issue || !date) {
      return;
    }

    const redTexts = row
      .find("td.t_cfont2")
      .toArray()
      .map((cell) => cleanCell($(cell).text()));
    const blueText = row
      .find("td.t_cfont4")
      .toArray()
      .map((cell) => cleanCell($(cell).text()))
      .find((value) => /^\d+$/.test(value));

    const main = (redTexts.length === 6 ? redTexts : cells.slice(1, 7))
      .map((value) => parseIntegerList(value)?.[0])
      .filter((value): value is number => value !== undefined);
    const specialNumber = blueText
      ? parseIntegerList(blueText)?.[0]
      : parseIntegerList(cells[7] ?? "")?.[0];

    const record = normalizeDraw(
      GAME_CODES.shuangseq,
      issue,
      date,
      main,
      specialNumber === undefined ? [] : [specialNumber],
    );
    if (record) {
      records.push(record);
    }
  });

  return records;
}

export function parseQilecaiHtml(html: string): DrawRecord[] {
  const $ = cheerio.load(html);
  const records: DrawRecord[] = [];

  dataRows($).each((_, element) => {
    const row = $(element);
    const cells = readCells($, row);
    const issue = parseIssue(cells[0] ?? "");
    const date = [...cells].reverse().map(parseDate).find(Boolean);
    if (!issue || !date) {
      return;
    }

    const redTexts = row
      .find("td.t_cfont2")
      .toArray()
      .map((cell) => cleanCell($(cell).text()));
    const blueText = row
      .find("td.t_cfont4")
      .toArray()
      .map((cell) => cleanCell($(cell).text()))
      .find((value) => /^\d+$/.test(value));
    const main = (redTexts.length === 7 ? redTexts : cells.slice(1, 8))
      .map((value) => parseIntegerList(value)?.[0])
      .filter((value): value is number => value !== undefined);
    const specialNumber = blueText
      ? parseIntegerList(blueText)?.[0]
      : parseIntegerList(cells[8] ?? "")?.[0];

    const record = normalizeDraw(
      GAME_CODES.qilecai,
      issue,
      date,
      main,
      specialNumber === undefined ? [] : [specialNumber],
    );
    if (record) {
      records.push(record);
    }
  });

  return records;
}

function collectKuailebaNumbers(values: number[]): number[] {
  const numbers: number[] = [];
  for (const value of values) {
    if (value < 1 || value > 80 || numbers.includes(value)) {
      continue;
    }
    numbers.push(value);
    if (numbers.length === 20) {
      break;
    }
  }
  return numbers;
}

export function parseKuailebaHtml(html: string): DrawRecord[] {
  const $ = cheerio.load(html);
  const records: DrawRecord[] = [];

  dataRows($).each((_, element) => {
    const row = $(element);
    const cells = readCells($, row);
    const issue = cells.map(parseIssue).find((value) => value && value.length >= 7);
    const date = [...cells].reverse().map(parseDate).find(Boolean);
    if (!issue || !date) {
      return;
    }

    const ballTexts = row
      .find("td.t_cfont2, td.cfont2")
      .toArray()
      .map((cell) => cleanCell($(cell).text()));
    const fromBalls = collectKuailebaNumbers(
      ballTexts.flatMap((value) => parseIntegerList(value) ?? []),
    );
    const fromCells = collectKuailebaNumbers(
      cells.flatMap((value) => parseIntegerList(value) ?? []),
    );
    const main = fromBalls.length === 20 ? fromBalls : fromCells;

    const record = normalizeDraw(GAME_CODES.kuaileba, issue, date, main, []);
    if (record) {
      records.push(record);
    }
  });

  return records;
}

export function parseFucai3dHtml(html: string): DrawRecord[] {
  const $ = cheerio.load(html);
  const records: DrawRecord[] = [];

  dataRows($).each((_, element) => {
    const row = $(element);
    const cells = readCells($, row);
    const issue = cells.map(parseIssue).find(Boolean);
    const date = [...cells].reverse().map(parseDate).find(Boolean);
    if (!issue || !date) {
      return;
    }

    const grouped = row
      .find("td.cfont2, td.t_cfont2")
      .toArray()
      .map((cell) => cleanCell($(cell).text()))
      .find((value) => /^\d( \d){2}$/.test(value));
    const main =
      (grouped ? parseIntegerList(grouped) : null) ??
      cells
        .slice(1, 4)
        .map((value) => parseIntegerList(value)?.[0])
        .filter((value): value is number => value !== undefined);

    const record = normalizeDraw(GAME_CODES.fucai3d, issue, date, main ?? [], []);
    if (record) {
      records.push(record);
    }
  });

  return records;
}

async function fetchHistoryPage(
  gameType: GameName,
  page: string,
  range: HistoryRange,
  latestOnly: boolean,
  parse: (html: string) => DrawRecord[],
  timeoutMs?: number,
): Promise<DrawRecord[]> {
  console.log(
    `[${gameType}] 正在请求${latestOnly ? "最近开奖" : "历史页面"}`,
  );

  let html: string;
  try {
    html = await requestText(buildPageUrl(page, range), HISTORY_PAGE_HEADERS, timeoutMs);
  } catch (error) {
    const reason = publicError(error);
    throw new Error(`[${gameType}] 历史页面请求失败：${reason}`);
  }

  const parsed = parse(html);
  const deduped = dedupeByIssue(parsed);
  if (deduped.duplicateCount > 0) {
    console.log(`[${gameType}] 合并重复期号 ${deduped.duplicateCount} 条`);
  }

  const records = latestOnly ? pickLatest(deduped.records) : deduped.records;
  if (records.length === 0) {
    throw new Error(`[${gameType}] 历史页面没有解析到开奖记录`);
  }

  console.log(
    latestOnly
      ? `[${gameType}] 最新期号 ${records[0]?.issue}`
      : `[${gameType}] 解析完成，有效 ${records.length} 条`,
  );
  return records;
}

export async function fetchShuangseq(
  options?: FetchOptions,
): Promise<DrawRecord[]> {
  const latestOnly = options?.latestOnly ?? false;
  return fetchHistoryPage(
    GAME_CODES.shuangseq,
    SHUANGSEQ_PAGE,
    latestOnly ? recentShuangseqRange() : SHUANGSEQ_FULL_RANGE,
    latestOnly,
    parseShuangseqHtml,
    options?.timeoutMs,
  );
}

export async function fetchQilecai(options?: FetchOptions): Promise<DrawRecord[]> {
  const latestOnly = options?.latestOnly ?? false;
  return fetchHistoryPage(
    GAME_CODES.qilecai,
    QILECAI_PAGE,
    latestOnly ? recentShuangseqRange() : QILECAI_FULL_RANGE,
    latestOnly,
    parseQilecaiHtml,
    options?.timeoutMs,
  );
}

export async function fetchKuaileba(options?: FetchOptions): Promise<DrawRecord[]> {
  const latestOnly = options?.latestOnly ?? false;
  return fetchHistoryPage(
    GAME_CODES.kuaileba,
    KUAILEBA_PAGE,
    latestOnly ? recentKuailebaRange() : KUAILEBA_FULL_RANGE,
    latestOnly,
    parseKuailebaHtml,
    options?.timeoutMs,
  );
}

export async function fetchFucai3d(
  options?: FetchOptions,
): Promise<DrawRecord[]> {
  const latestOnly = options?.latestOnly ?? false;
  return fetchHistoryPage(
    GAME_CODES.fucai3d,
    FUCAI3D_PAGE,
    latestOnly ? recentFucai3dRange() : FUCAI3D_FULL_RANGE,
    latestOnly,
    parseFucai3dHtml,
    options?.timeoutMs,
  );
}

export async function fetchAll(options?: FetchOptions): Promise<DrawRecord[]> {
  const shuangseq = await fetchShuangseq(options);
  await sleep(REQUEST_INTERVAL_MS);
  const qilecai = await fetchQilecai(options);
  await sleep(REQUEST_INTERVAL_MS);
  const kuaileba = await fetchKuaileba(options);
  await sleep(REQUEST_INTERVAL_MS);
  const fucai3d = await fetchFucai3d(options);
  return [...shuangseq, ...qilecai, ...kuaileba, ...fucai3d];
}
