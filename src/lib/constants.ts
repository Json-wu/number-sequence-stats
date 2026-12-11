export const GAME_CODES = {
  shuangseq: "霜色球",
  daletou: "大勒头",
  fucai3d: "福采三弟",
  qilecai: "齐勒采",
  kuaileba: "块勒八",
  pailisan: "排利三",
  pailiwu: "排利五",
  qixingcai: "齐星采",
} as const;

export type GameKey = keyof typeof GAME_CODES;
export type GameName = (typeof GAME_CODES)[GameKey];

export const GAME_LABELS: Record<GameName, string> = {
  霜色球: "双色球", 大勒头: "大乐透", 福采三弟: "福彩 3D", 齐勒采: "七乐彩",
  块勒八: "快乐 8", 排利三: "排列三", 排利五: "排列五", 齐星采: "七星彩",
};

export type GameRule = {
  mainCount: number;
  mainMin: number;
  mainMax: number;
  specialCount: number;
  specialMin: number;
  specialMax: number;
  /** 开奖星期。0 是星期日，6 是星期六。 */
  drawWeekdays: readonly number[];
  /** 按位记录，保留顺序，主号可以重复。 */
  ordered: boolean;
  route: string;
};

export const GAME_CONFIG: Record<GameName, GameRule> = {
  霜色球: {
    mainCount: 6,
    mainMin: 1,
    mainMax: 33,
    specialCount: 1,
    specialMin: 1,
    specialMax: 16,
    drawWeekdays: [0, 2, 4],
    ordered: false,
    route: "/霜色球",
  },
  大勒头: {
    mainCount: 5,
    mainMin: 1,
    mainMax: 35,
    specialCount: 2,
    specialMin: 1,
    specialMax: 12,
    drawWeekdays: [1, 3, 6],
    ordered: false,
    route: "/大勒头",
  },
  福采三弟: {
    mainCount: 3,
    mainMin: 0,
    mainMax: 9,
    specialCount: 0,
    specialMin: 0,
    specialMax: 0,
    drawWeekdays: [0, 1, 2, 3, 4, 5, 6],
    ordered: true,
    route: "/福采三弟",
  },
  齐勒采: {
    mainCount: 7,
    mainMin: 1,
    mainMax: 30,
    specialCount: 1,
    specialMin: 1,
    specialMax: 30,
    drawWeekdays: [1, 3, 5],
    ordered: false,
    route: "/齐勒采",
  },
  块勒八: {
    mainCount: 20,
    mainMin: 1,
    mainMax: 80,
    specialCount: 0,
    specialMin: 0,
    specialMax: 0,
    drawWeekdays: [0, 1, 2, 3, 4, 5, 6],
    ordered: false,
    route: "/块勒八",
  },
  排利三: {
    mainCount: 3,
    mainMin: 0,
    mainMax: 9,
    specialCount: 0,
    specialMin: 0,
    specialMax: 0,
    drawWeekdays: [0, 1, 2, 3, 4, 5, 6],
    ordered: true,
    route: "/排利三",
  },
  排利五: {
    mainCount: 5,
    mainMin: 0,
    mainMax: 9,
    specialCount: 0,
    specialMin: 0,
    specialMax: 0,
    drawWeekdays: [0, 1, 2, 3, 4, 5, 6],
    ordered: true,
    route: "/排利五",
  },
  齐星采: {
    mainCount: 6,
    mainMin: 0,
    mainMax: 9,
    specialCount: 1,
    specialMin: 0,
    specialMax: 14,
    drawWeekdays: [0, 2, 5],
    ordered: true,
    route: "/齐星采",
  },
};

export function formatGameChoices(): string {
  return Object.entries(GAME_CODES)
    .map(([key, name]) => `${name}（${key}）`)
    .join("、");
}

const GAME_NAME_BY_KEY: Record<string, GameName> = GAME_CODES;

export function isGameName(value: string): value is GameName {
  return Object.prototype.hasOwnProperty.call(GAME_CONFIG, value);
}

/**
 * 中文路由优先匹配 GAME_CONFIG。
 * 若中文 slug 出现编码问题，拼音 key 作为回退。
 * 回退后的展示名与数据库字段值仍使用中文谐音。
 */
export function resolveGameName(slug: string): GameName | null {
  if (isGameName(slug)) {
    return slug;
  }

  return GAME_NAME_BY_KEY[slug] ?? null;
}
