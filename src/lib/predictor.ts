import type { GameName } from "./constants";
import { DEFAULT_RULES, forecast } from "./model/engine";
export type HistoryDraw={issue:string;date:string;main:number[];special:number[]};
export type PredictionGroup={main:number[];special:number[];oddEvenRatio:string;bigSmallRatio:string;sum:number;span:number};
/** Compatibility entry point for the offline legacy backtest command. */
export function generatePredictions(game:GameName,history:HistoryDraw[],count=10):PredictionGroup[]{
  return forecast(game,history,{...DEFAULT_RULES,count}).groups;
}
