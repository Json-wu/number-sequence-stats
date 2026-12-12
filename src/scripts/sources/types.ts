import type { GameName } from "../../lib/constants";

export type DrawRecord = {
  gameType: GameName;
  issue: string;
  date: string;
  main: number[];
  special: number[];
  source?: string;
};

export type DrawDocument = DrawRecord & {
  createdAt: Date;
  updatedAt: Date;
};

export type FetchOptions = {
  latestOnly?: boolean;
  timeoutMs?: number;
};
