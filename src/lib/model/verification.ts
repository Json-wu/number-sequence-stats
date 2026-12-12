import type {GameName} from "../constants";
import type {HistoryDraw,PredictionGroup} from "../predictor";
import {matchGroup} from "./engine";
export type VerificationIssue={id:string;actual:HistoryDraw;groups:PredictionGroup[];baselineAverage:number;sourceIssue:string;revision:number|null;generatedAt:string|null;verifiedBeforeDraw:boolean};
export type HitTotals={periods:number;groups:number;mainHits:number;mainSlots:number;specialHits:number;specialSlots:number;exactGroups:number;exactPeriods:number};
export type VerificationPage={records:VerificationIssue[];page:number;pageCount:number;total:number;curve:HitRatePoint[];summary:{all:HitTotals;verified:HitTotals}};
export function emptyHitTotals():HitTotals{return {periods:0,groups:0,mainHits:0,mainSlots:0,specialHits:0,specialSlots:0,exactGroups:0,exactPeriods:0};}
export function addIssueTotals(totals:HitTotals,game:GameName,issue:VerificationIssue):void{
 totals.periods++;let exact=false;
 for(const group of issue.groups){
  const match=matchGroup(game,group,issue.actual);
  totals.groups++;totals.mainSlots+=group.main.length;totals.specialSlots+=group.special.length;
  totals.mainHits+=match.mainHits;totals.specialHits+=match.specialHits;
  if(match.exact){totals.exactGroups++;exact=true;}
 }
 if(exact)totals.exactPeriods++;
}
export function summarizeIssues(game:GameName,issues:VerificationIssue[]){
 const all=emptyHitTotals(),verified=emptyHitTotals();
 for(const issue of issues){addIssueTotals(all,game,issue);if(issue.verifiedBeforeDraw)addIssueTotals(verified,game,issue);}
 return {all,verified};
}
export function emptyVerificationPage():VerificationPage{return {records:[],page:1,pageCount:1,total:0,curve:[],summary:{all:emptyHitTotals(),verified:emptyHitTotals()}};}
export function hitPercentage(hits:number,total:number):string{return total?`${(hits/total*100).toFixed(2)}%`:"—";}

export type HitRatePoint={issue:string;date:string;mainRate:number;cumulativeMainRate:number;baselineRate:number;specialRate:number|null;cumulativeSpecialRate:number|null;exactRate:number;cumulativeExactRate:number;groups:number};
export function hitRatePoint(game:GameName,issue:VerificationIssue,cumulative:HitTotals):HitRatePoint{
 const current=emptyHitTotals();addIssueTotals(current,game,issue);addIssueTotals(cumulative,game,issue);
 return {issue:issue.actual.issue,date:issue.actual.date,mainRate:current.mainSlots?100*current.mainHits/current.mainSlots:0,cumulativeMainRate:cumulative.mainSlots?100*cumulative.mainHits/cumulative.mainSlots:0,baselineRate:current.mainSlots?100*issue.baselineAverage*current.groups/current.mainSlots:0,specialRate:current.specialSlots?100*current.specialHits/current.specialSlots:null,cumulativeSpecialRate:cumulative.specialSlots?100*cumulative.specialHits/cumulative.specialSlots:null,exactRate:current.groups?100*current.exactGroups/current.groups:0,cumulativeExactRate:cumulative.groups?100*cumulative.exactGroups/cumulative.groups:0,groups:current.groups};
}
export function hitRateSeries(game:GameName,issues:VerificationIssue[]):HitRatePoint[]{
 const cumulative=emptyHitTotals();
 return issues.slice().sort((a,b)=>a.actual.date.localeCompare(b.actual.date)||a.actual.issue.localeCompare(b.actual.issue)).map(issue=>hitRatePoint(game,issue,cumulative));
}
