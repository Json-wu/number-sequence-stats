import { GAME_CONFIG, type GameName } from "../../lib/constants";
import type { DrawRecord } from "./types";

const DATE_PATTERN = /^(\d{4}-\d{2}-\d{2})/;

export function cleanCell(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

export function parseIssue(value: string): string | null {
  const issue = cleanCell(value);
  return /^\d+$/.test(issue) ? issue : null;
}

export function parseDate(value: string): string | null {
  const matched = cleanCell(value).match(DATE_PATTERN);
  return matched?.[1] ?? null;
}

function parseIntegerToken(value: string): number | null {
  const token = cleanCell(value);
  if (!/^\d+$/.test(token)) {
    return null;
  }
  return Number.parseInt(token, 10);
}

export function parseIntegerList(value: string): number[] | null {
  const tokens = cleanCell(value).split(" ").filter(Boolean);
  if (tokens.length === 0) {
    return null;
  }

  const numbers: number[] = [];
  for (const token of tokens) {
    const parsed = parseIntegerToken(token);
    if (parsed === null) {
      return null;
    }
    numbers.push(parsed);
  }
  return numbers;
}

function inRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

function hasUniqueNumbers(values: number[]): boolean {
  return new Set(values).size === values.length;
}

export function normalizeDraw(
  gameType: GameName,
  issue: string,
  date: string,
  main: number[],
  special: number[],
): DrawRecord | null {
  const rule = GAME_CONFIG[gameType];
  const normalizedIssue = parseIssue(issue);
  const normalizedDate = parseDate(date);
  if (!normalizedIssue || !normalizedDate) {
    return null;
  }

  if (main.length !== rule.mainCount || special.length !== rule.specialCount) {
    return null;
  }

  if (
    !main.every((value) => inRange(value, rule.mainMin, rule.mainMax)) ||
    !special.every((value) => inRange(value, rule.specialMin, rule.specialMax))
  ) {
    return null;
  }

  if (!rule.ordered && !hasUniqueNumbers(main)) {
    return null;
  }
  if (!hasUniqueNumbers(special)) {
    return null;
  }
  // 七乐彩特别号与基本号同池，双色球与大乐透的两个号码池相互独立。
  if (gameType === "齐勒采" && special.some((value) => main.includes(value))) {
    return null;
  }

  return {
    gameType,
    issue: gameType !== "福采三弟" && gameType !== "块勒八" && /^20\d{5}$/.test(normalizedIssue)
      ? normalizedIssue.slice(2) : normalizedIssue,
    date: normalizedDate,
    main: rule.ordered ? main : [...main].sort((left, right) => left - right),
    special: [...special].sort((left, right) => left - right),
  };
}

export function pickLatest(records: DrawRecord[]): DrawRecord[] {
  let latest: DrawRecord | undefined;
  for (const record of records) {
    if (!latest || Number(record.issue) > Number(latest.issue)) {
      latest = record;
    }
  }
  return latest ? [latest] : [];
}

export function dedupeByIssue(records: DrawRecord[]): {
  records: DrawRecord[];
  duplicateCount: number;
} {
  const byIssue = new Map<string, DrawRecord>();
  let duplicateCount = 0;

  for (const record of records) {
    if (byIssue.has(record.issue)) {
      duplicateCount += 1;
    }
    byIssue.set(record.issue, record);
  }

  return { records: [...byIssue.values()], duplicateCount };
}
