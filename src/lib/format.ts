export type BallKind = "main" | "special";
export type BallSize = "sm" | "md" | "lg";

const SIZE_CLASS: Record<BallSize, string> = {
  sm: "h-7 w-7 text-[11px]",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-base sm:h-16 sm:w-16 sm:text-lg",
};

const TONE_CLASS: Record<BallKind, string> = {
  main: "bg-red-500 text-white",
  special: "bg-blue-500 text-white",
};

export function formatBallNumber(value: number, pad: boolean): string {
  return pad ? String(value).padStart(2, "0") : String(value);
}

export function ballClass(kind: BallKind, size: BallSize = "md"): string {
  return [
    "inline-flex shrink-0 items-center justify-center rounded-full font-mono font-semibold tabular-nums shadow-sm",
    SIZE_CLASS[size],
    TONE_CLASS[kind], "number-ball", kind === "special" ? "special" : "", `ball-${size}`,
  ].join(" ");
}

export function oddEvenRatio(numbers: number[]): string {
  let odd = 0;
  let even = 0;
  for (const value of numbers) {
    if (value % 2 === 0) {
      even += 1;
    } else {
      odd += 1;
    }
  }
  return `${odd}:${even}`;
}

/** 大于等于该值记为大，其余记为小。 */
export function bigSmallThreshold(min: number, max: number): number {
  return Math.ceil((min + max) / 2);
}

export function sizeRatio(numbers: number[], bigAt: number): string {
  let big = 0;
  let small = 0;
  for (const value of numbers) {
    if (value >= bigAt) {
      big += 1;
    } else {
      small += 1;
    }
  }
  return `${big}:${small}`;
}

export function sumNumbers(numbers: number[]): number {
  return numbers.reduce((total, value) => total + value, 0);
}

export function nextIssue(issue: string): string {
  if (!/^\d+$/.test(issue)) {
    return issue;
  }
  return String(Number(issue) + 1).padStart(issue.length, "0");
}

export function nextDrawDate(date: string, weekdays: readonly number[]): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match || weekdays.length === 0) {
    return date;
  }

  const cursor = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const allowed = new Set(weekdays);
  for (let step = 0; step < 8; step += 1) {
    cursor.setDate(cursor.getDate() + 1);
    if (allowed.has(cursor.getDay())) {
      const year = cursor.getFullYear();
      const month = String(cursor.getMonth() + 1).padStart(2, "0");
      const day = String(cursor.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }
  return date;
}

export function rankByCount<T extends { number: number; count: number }>(
  items: T[],
  limit: number,
): T[] {
  return [...items].sort((a, b) => b.count - a.count || a.number - b.number).slice(0, limit);
}

export function rankByOmission<T extends { number: number; omission: number }>(
  items: T[],
  limit: number,
): T[] {
  return [...items]
    .sort((a, b) => b.omission - a.omission || a.number - b.number)
    .slice(0, limit);
}
