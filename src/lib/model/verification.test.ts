import test from "node:test";
import assert from "node:assert/strict";
import {matchGroup} from "./engine";
import {summarizeIssues,hitPercentage,hitRateSeries,type VerificationIssue} from "./verification";
import type {PredictionGroup} from "../predictor";
const group=(main:number[],special:number[]=[]):PredictionGroup=>({main,special,sum:0,span:0,oddEvenRatio:"",bigSmallRatio:""});
test("hit highlights match positions for digits, including repeated numbers",()=>{
 const actual={issue:"1",date:"2026-01-01",main:[1,2,1],special:[]};
 assert.deepEqual(matchGroup("福采三弟",group([1,1,2]),actual).main,[true,false,false]);
 assert.deepEqual(matchGroup("福采三弟",group([1,2,1]),actual).main,[true,true,true]);
 assert.equal(matchGroup("福采三弟",group([1,1,2]),actual).exact,false);
});
test("highlights respect separate main and special pools",()=>{
 const actual={issue:"1",date:"2026-01-01",main:[1,2,3,4,5,6],special:[8]};
 const hit=matchGroup("霜色球",group([1,2,8,9,10,11],[3]),actual);
 assert.deepEqual(hit.main,[true,true,false,false,false,false]);assert.deepEqual(hit.special,[false]);
});
test("overall ratios use all predicted slots, not the unweighted mean of period rates",()=>{
 const actual={issue:"1",date:"2026-01-01",main:[1,2,1],special:[]};
 const base={sourceIssue:"0",revision:1,generatedAt:"2025-12-31T00:00:00Z",baselineAverage:0};
 const a:VerificationIssue={...base,id:"a",actual,verifiedBeforeDraw:true,groups:[group([1,2,1])]};
 const b:VerificationIssue={...base,id:"b",actual:{...actual,issue:"2"},verifiedBeforeDraw:false,groups:[group([1,1,2]),group([0,0,0])]};
 const result=summarizeIssues("福采三弟",[a,b]);
 assert.equal(result.all.mainHits,4);assert.equal(result.all.mainSlots,9);assert.equal(hitPercentage(4,9),"44.44%");
 assert.equal(result.all.exactGroups,1);assert.equal(result.all.groups,3);assert.equal(result.all.exactPeriods,1);assert.equal(result.all.periods,2);
 assert.equal(result.verified.mainHits,3);assert.equal(result.verified.mainSlots,3);assert.equal(result.verified.periods,1);assert.equal(hitPercentage(0,0),"—");
});

test("hit-rate curves use all periods with weighted cumulative denominators and percent units",()=>{
 const actual={issue:"1",date:"2026-01-01",main:[1,2,1],special:[]};
 const base={sourceIssue:"0",revision:1,generatedAt:null,baselineAverage:0.6,verifiedBeforeDraw:true};
 const a:VerificationIssue={...base,id:"a",actual,groups:[group([1,2,1])]};
 const b:VerificationIssue={...base,id:"b",actual:{...actual,issue:"2",date:"2026-01-02"},groups:[group([1,1,2]),group([0,0,0])]};
 const points=hitRateSeries("福采三弟",[b,a]);assert.deepEqual(points.map(p=>p.issue),["1","2"]);
 assert.equal(points[0].mainRate,100);assert.equal(points[0].exactRate,100);
 assert.ok(Math.abs(points[1].mainRate-100/6)<1e-9);assert.ok(Math.abs(points[1].cumulativeMainRate-400/9)<1e-9);
 assert.ok(Math.abs(points[1].cumulativeExactRate-100/3)<1e-9);assert.equal(points[0].baselineRate,20);assert.equal(points[1].specialRate,null);
});
