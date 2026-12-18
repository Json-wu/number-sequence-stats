import {GAME_CODES,GAME_CONFIG,type GameName} from "../constants";
import {addIssueTotals,emptyHitTotals,type HitRatePoint,type HitTotals,type VerificationIssue} from "./verification";
export type OverviewHitMetric="main"|"special"|"exact";
export type OverviewHitScope="all"|"verified";
export type OverviewHitPoint=HitRatePoint&{firstIssue:string;periods:number;cumulativeBaselineRate:number};
export type GameHitCurve={summary:HitTotals;curve:OverviewHitPoint[]};
export type GameHitSeries={game:GameName;all:GameHitCurve;verified:GameHitCurve};
export type AllGameHitRates={games:GameHitSeries[];asOf:string|null;generatedAt:string};
type Tracker={summary:HitTotals;curve:OverviewHitPoint[];day:HitTotals;dayDate:string;firstIssue:string;dayBaseline:number;totalBaseline:number};
const tracker=():Tracker=>({summary:emptyHitTotals(),curve:[],day:emptyHitTotals(),dayDate:"",firstIssue:"",dayBaseline:0,totalBaseline:0});
export function createAllGameHitAccumulator(){return new Map<GameName,{all:Tracker;verified:Tracker}>(Object.values(GAME_CODES).map(game=>[game,{all:tracker(),verified:tracker()}]));}
function append(tracker:Tracker,game:GameName,issue:VerificationIssue){
 const date=issue.actual.date;
 if(tracker.dayDate>date)throw new Error("命中率记录必须按开奖日期排序");
 const sameDay=tracker.dayDate===date;
 if(!sameDay){tracker.day=emptyHitTotals();tracker.dayDate=date;tracker.firstIssue=issue.actual.issue;tracker.dayBaseline=0;}
 addIssueTotals(tracker.summary,game,issue);addIssueTotals(tracker.day,game,issue);
 const baseline=issue.baselineAverage*issue.groups.length;tracker.dayBaseline+=baseline;tracker.totalBaseline+=baseline;
 const day=tracker.day,total=tracker.summary;
 const point:OverviewHitPoint={date,issue:issue.actual.issue,firstIssue:tracker.firstIssue,periods:day.periods,groups:day.groups,mainRate:100*day.mainHits/day.mainSlots,cumulativeMainRate:100*total.mainHits/total.mainSlots,specialRate:day.specialSlots?100*day.specialHits/day.specialSlots:null,cumulativeSpecialRate:total.specialSlots?100*total.specialHits/total.specialSlots:null,exactRate:100*day.exactGroups/day.groups,cumulativeExactRate:100*total.exactGroups/total.groups,baselineRate:100*tracker.dayBaseline/day.mainSlots,cumulativeBaselineRate:100*tracker.totalBaseline/total.mainSlots};
 if(sameDay)tracker.curve[tracker.curve.length-1]=point;else tracker.curve.push(point);
}
export function addSavedHitResult(accumulator:ReturnType<typeof createAllGameHitAccumulator>,game:GameName,issue:VerificationIssue){
 const entry=accumulator.get(game);if(!entry||!issue.groups.length)return;
 append(entry.all,game,issue);if(issue.verifiedBeforeDraw)append(entry.verified,game,issue);
}
export function finishAllGameHitRates(accumulator:ReturnType<typeof createAllGameHitAccumulator>,generatedAt=new Date().toISOString()):AllGameHitRates{
 const games=Array.from(accumulator,([game,entry])=>({game,all:{summary:entry.all.summary,curve:entry.all.curve},verified:{summary:entry.verified.summary,curve:entry.verified.curve}}));
 return {games,asOf:games.flatMap(series=>series.all.curve.map(p=>p.date)).sort().at(-1)??null,generatedAt};
}
export function overviewHitValue(point:OverviewHitPoint,metric:OverviewHitMetric,cumulative:boolean){
 return metric==="special"?(cumulative?point.cumulativeSpecialRate:point.specialRate):metric==="exact"?(cumulative?point.cumulativeExactRate:point.exactRate):(cumulative?point.cumulativeMainRate:point.mainRate);
}
export type AllGameChartRow={date:string;timestamp:number;values:Partial<Record<GameName,number>>;points:Partial<Record<GameName,OverviewHitPoint>>};
export function mergeAllGameHitCurves(games:GameHitSeries[],scope:OverviewHitScope,metric:OverviewHitMetric,cumulative:boolean,days:0|30|90):AllGameChartRow[]{
 // Crop only AFTER computing full-history cumulative values. Changing the visible
 // range must never silently reset a game's cumulative denominator.
 const eligible=games.filter(series=>metric!=="special"||GAME_CONFIG[series.game].specialCount>0);
 const dates=eligible.flatMap(series=>series[scope].curve.map(p=>p.date)),last=dates.sort().at(-1);
 if(!last)return [];const cutoff=days?Date.parse(`${last}T00:00:00Z`)-(days-1)*86_400_000:-Infinity,rows=new Map<string,AllGameChartRow>();
 for(const series of games){
  if(metric==="special"&&!GAME_CONFIG[series.game].specialCount)continue;
  for(const point of series[scope].curve){
   const timestamp=Date.parse(`${point.date}T00:00:00Z`),value=overviewHitValue(point,metric,cumulative);if(timestamp<cutoff||value===null)continue;
   const row=rows.get(point.date)??{date:point.date,timestamp,values:{},points:{}};row.values[series.game]=value;row.points[series.game]=point;rows.set(point.date,row);
  }
 }
 return Array.from(rows.values()).sort((a,b)=>a.timestamp-b.timestamp);
}
