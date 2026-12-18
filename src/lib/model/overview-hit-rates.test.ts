import test from "node:test";
import assert from "node:assert/strict";
import {GAME_CODES} from "../constants";
import type {PredictionGroup} from "../predictor";
import type {VerificationIssue} from "./verification";
import {addSavedHitResult,createAllGameHitAccumulator,finishAllGameHitRates,mergeAllGameHitCurves} from "./overview-hit-rates";
const group=(main:number[],special:number[]=[]):PredictionGroup=>({main,special,sum:0,span:0,oddEvenRatio:"",bigSmallRatio:""});
const issue=(id:string,date:string,groups:PredictionGroup[],verified=true):VerificationIssue=>({id,actual:{issue:id,date,main:[1,2,1],special:[]},groups,sourceIssue:"source",revision:1,generatedAt:"2025-01-01T00:00:00Z",baselineAverage:0.6,verifiedBeforeDraw:verified});
test("homepage hit curves: eight empty series are pending, not manufactured zero-rate points",()=>{
 const result=finishAllGameHitRates(createAllGameHitAccumulator());assert.equal(result.games.length,8);assert.deepEqual(result.games.map(series=>series.game),Object.values(GAME_CODES));assert.equal(result.asOf,null);
 for(const series of result.games){assert.equal(series.all.summary.periods,0);assert.deepEqual(series.all.curve,[]);assert.deepEqual(series.verified.curve,[]);}
 assert.deepEqual(mergeAllGameHitCurves(result.games,"all","main",true,30),[]);
});
test("homepage hit curves: weighted counts, same-day merging and early-saved scope agree",()=>{
 const acc=createAllGameHitAccumulator();
 addSavedHitResult(acc,"福采三弟",issue("1","2026-01-01",[group([1,2,1])]));
 addSavedHitResult(acc,"福采三弟",issue("2","2026-01-01",[group([1,1,2]),group([0,0,0])],false));
 const series=finishAllGameHitRates(acc).games.find(series=>series.game==="福采三弟")!;
 assert.equal(series.all.summary.mainHits,4);assert.equal(series.all.summary.mainSlots,9);assert.equal(series.all.curve.length,1);assert.equal(series.all.curve[0].periods,2);assert.equal(series.all.curve[0].firstIssue,"1");assert.equal(series.all.curve[0].issue,"2");
 assert.ok(Math.abs(series.all.curve[0].mainRate-400/9)<1e-9);assert.equal(series.verified.curve[0].mainRate,100);assert.equal(series.verified.summary.periods,1);assert.equal(series.all.curve[0].specialRate,null);assert.ok(Math.abs(series.all.curve[0].cumulativeBaselineRate-20)<1e-9);
});
test("homepage hit curves: actual calendar alignment leaves absent games undefined and preserves real zeroes",()=>{
 const acc=createAllGameHitAccumulator();addSavedHitResult(acc,"福采三弟",issue("2026001","2026-01-01",[group([0,0,0])]));
 const ball:VerificationIssue={...issue("100001","2026-01-03",[group([1,2,3,4,5,6],[8])]),actual:{issue:"100001",date:"2026-01-03",main:[1,2,3,4,5,6],special:[8]}};addSavedHitResult(acc,"霜色球",ball);
 const data=finishAllGameHitRates(acc),rows=mergeAllGameHitCurves(data.games,"all","exact",true,0);assert.deepEqual(rows.map(row=>row.date),["2026-01-01","2026-01-03"]);assert.equal(rows[0].values.福采三弟,0);assert.equal(rows[0].values.霜色球,undefined);assert.equal(rows[1].values.霜色球,100);assert.equal(rows[1].values.福采三弟,undefined);
});
test("homepage hit curves: date window never resets cumulative denominators and unsupported special pools do not move the window",()=>{
 const acc=createAllGameHitAccumulator();addSavedHitResult(acc,"福采三弟",issue("1","2026-01-01",[group([1,2,1])]));addSavedHitResult(acc,"福采三弟",issue("2","2026-03-01",[group([0,0,0])]));
 let rows=mergeAllGameHitCurves(finishAllGameHitRates(acc).games,"all","main",true,30);assert.equal(rows.length,1);assert.equal(rows[0].values.福采三弟,50);
 addSavedHitResult(acc,"霜色球",{...issue("9","2026-01-10",[group([1,2,3,4,5,6],[8])]),actual:{issue:"9",date:"2026-01-10",main:[1,2,3,4,5,6],special:[8]}});
 rows=mergeAllGameHitCurves(finishAllGameHitRates(acc).games,"all","special",true,30);assert.equal(rows.length,1);assert.equal(rows[0].values.霜色球,100);assert.equal(rows[0].values.福采三弟,undefined);
});
