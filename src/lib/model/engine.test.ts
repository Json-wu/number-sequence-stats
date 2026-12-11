import test from "node:test";
import assert from "node:assert/strict";
import {GAME_CODES,GAME_CONFIG,type GameName} from "../constants";
import {normalizeDraw} from "../../scripts/sources/normalize";
import {DEFAULT_RULES,FACTORS,INITIAL_MULTIPLIERS,forecast,learn,replay,scoreGroups,validateRules,seededRandom} from "./engine";
import type {HistoryDraw,PredictionGroup} from "../predictor";
function history(game:GameName,count=95):HistoryDraw[]{
 const r=GAME_CONFIG[game],random=seededRandom(game),rows:HistoryDraw[]=[];
 for(let i=0;i<count;i++){
  const main:number[]=[],special:number[]=[];
  while(main.length<r.mainCount){const n=r.mainMin+Math.floor(random()*(r.mainMax-r.mainMin+1));if(r.ordered||!main.includes(n))main.push(n);}
  if(!r.ordered)main.sort((a,b)=>a-b);
  while(special.length<r.specialCount){const n=r.specialMin+Math.floor(random()*(r.specialMax-r.specialMin+1));if(!special.includes(n)&&(game!=="齐勒采"||!main.includes(n)))special.push(n);}
  special.sort((a,b)=>a-b);rows.push({issue:String(2026000+i),date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),main,special});
 }return rows;
}
test("all eight game types produce legal candidates with normalized factor distributions",()=>{
 for(const game of Object.values(GAME_CODES)){
  const result=forecast(game,history(game)),r=GAME_CONFIG[game];assert.equal(result.groups.length,10);
  for(const g of [...result.groups,...result.baseline])assert.ok(normalizeDraw(game,"2026001","2026-01-01",g.main,g.special));
  for(const p of result.profiles){assert.ok(Math.abs(p.probabilities.reduce((s,n)=>s+n,0)-1)<1e-9);assert.ok(p.probabilities.every(n=>Number.isFinite(n)&&n>0));}
  assert.equal(new Set(result.groups.map(g=>g.main.join(",")+"|"+g.special.join(","))).size,10);
  assert.equal(result.groups[0].main.length,r.mainCount);
 }
});
test("ordered games permit repeated digits and retain position order",()=>{
 const draws=Array.from({length:40},(_,i)=>({issue:String(i),date:"2026-01-01",main:[8,8,1],special:[]}));
 const rules={...DEFAULT_RULES,count:20,weights:{frequency:100,trend:0,omission:0,parity:0,size:0,transition:0}};
 const result=forecast("福采三弟",draws,rules);
 assert.ok(result.groups.some(g=>new Set(g.main).size<3));assert.ok(result.groups.some(g=>g.main[0]>g.main[2]));
 const actual={issue:"1",date:"2026-01-01",main:[1,2,1],special:[]};
 const group={main:[1,1,2],special:[],sum:4,span:1,oddEvenRatio:"2:1",bigSmallRatio:"0:3"};
 assert.equal(scoreGroups("福采三弟",[group],actual).avgMainHits,1);
});
test("independent pools allow cross-pool repeats; qilecai forbids them",()=>{
 assert.ok(normalizeDraw("霜色球","1","2026-01-01",[1,2,3,4,5,6],[1]));
 assert.ok(normalizeDraw("大勒头","1","2026-01-01",[1,2,3,4,5],[1,2]));
 assert.equal(normalizeDraw("齐勒采","1","2026-01-01",[1,2,3,4,5,6,7],[1]),null);
});
test("same inputs reproduce candidates and baseline exactly",()=>{
 const h=history("福采三弟");assert.deepEqual(forecast("福采三弟",h),forecast("福采三弟",h));
 assert.notDeepEqual(forecast("福采三弟",h).groups,forecast("福采三弟",h,DEFAULT_RULES,INITIAL_MULTIPLIERS,2).groups);
});
test("full match requires main and special in the same candidate",()=>{
 const actual={issue:"1",date:"2026-01-01",main:[1,2,3,4,5],special:[1,2]};
 const base={sum:15,span:4,oddEvenRatio:"3:2",bigSmallRatio:"0:5"};
 const groups:PredictionGroup[]=[{...base,main:[1,2,3,4,5],special:[3,4]},{...base,main:[6,7,8,9,10],special:[1,2]}];
 assert.equal(scoreGroups("大勒头",groups,actual).exact,false);
});
test("feedback remains bounded and the learning switch freezes weights",()=>{
 const h=history("福采三弟"),result=forecast("福采三弟",h);let w={...INITIAL_MULTIPLIERS};
 for(let i=0;i<500;i++)w=learn(w,result.profiles,h[0],DEFAULT_RULES);
 assert.ok(FACTORS.every(f=>w[f.id]>=0.2&&w[f.id]<=5));
 assert.deepEqual(learn(w,result.profiles,h[0],{...DEFAULT_RULES,adaptive:false}),w);
});
test("invalid rules reject nonfinite values, zero factors and out-of-bound budgets",()=>{
 assert.throws(()=>validateRules({...DEFAULT_RULES,count:21}));assert.throws(()=>validateRules({...DEFAULT_RULES,window:29}));
 assert.throws(()=>validateRules({...DEFAULT_RULES,learningRate:Infinity}));
 assert.throws(()=>validateRules({...DEFAULT_RULES,weights:Object.fromEntries(FACTORS.map(f=>[f.id,0]))}));
 assert.throws(()=>validateRules({...DEFAULT_RULES,weights:{...DEFAULT_RULES.weights,frequency:NaN}}));
});
test("walk-forward replay does not leak future results into earlier predictions",()=>{
 const h=history("福采三弟",80),original=replay("福采三弟",h,DEFAULT_RULES,200);
 const changed=structuredClone(h);changed[75].main=[9,9,9];
 const modified=replay("福采三弟",changed,DEFAULT_RULES,200);
 assert.equal(original.points.length,50);assert.deepEqual(original.points.slice(0,45),modified.points.slice(0,45));
 const manual=forecast("福采三弟",h.slice(0,30));
 assert.equal(original.points[0].model,scoreGroups("福采三弟",manual.groups,h[30]).avgMainHits);
});
