import test from "node:test";
import assert from "node:assert/strict";
import {GAME_CODES,GAME_CONFIG,type GameName} from "../constants";
import type {HistoryDraw} from "../predictor";
import {normalizeDraw} from "../../scripts/sources/normalize";
import {DEFAULT_RULES,buildProfiles,forecast,seededRandom,validateRules} from "./engine";
import {evaluateHistory,pairedInterval,promotionGate,summarize,validateEvalOptions} from "./evaluation";
import {estimateMarginals,sampleGroups,uniformMarginals} from "./evaluation-sampling";
import type {EvaluationReport,ModelId,ModelMetrics} from "./evaluation-types";
export function syntheticHistory(game:GameName,count=130):HistoryDraw[]{
 const rule=GAME_CONFIG[game],random=seededRandom(`strict-test|${game}`),rows:HistoryDraw[]=[];
 for(let i=0;i<count;i++){
  const main:number[]=[],special:number[]=[];
  while(main.length<rule.mainCount){const n=rule.mainMin+Math.floor(random()*(rule.mainMax-rule.mainMin+1));if(rule.ordered||!main.includes(n))main.push(n);}if(!rule.ordered)main.sort((a,b)=>a-b);
  while(special.length<rule.specialCount){const n=rule.specialMin+Math.floor(random()*(rule.specialMax-rule.specialMin+1));if(!special.includes(n)&&(game!=="齐勒采"||!main.includes(n)))special.push(n);}special.sort((a,b)=>a-b);
  rows.push({issue:String(2020000+i),date:new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10),main,special});
 }return rows;
}
const options={development:30,validation:60,seeds:5};
test("strict evaluation: legal, unique, equal-budget sampling and valid marginals for all eight games",()=>{
 for(const game of Object.values(GAME_CODES)){
  const history=syntheticHistory(game,35),{profiles}=buildProfiles(game,history),r=GAME_CONFIG[game];
  for(const blend of [0,0.5,1]){const groups=sampleGroups(game,profiles,20,"same-seed",blend);assert.equal(groups.length,20);assert.equal(new Set(groups.map(g=>g.main.join(",")+"|"+g.special.join(","))).size,20);for(const group of groups)assert.ok(normalizeDraw(game,"2020001","2020-01-01",group.main,group.special));}
  const marginals=estimateMarginals(game,profiles,"marginals");assert.ok(marginals.flat().every(p=>p>0&&p<1));assert.equal(uniformMarginals(game,profiles)[0][0],(r.ordered?1:r.mainCount)/(r.mainMax-r.mainMin+1));
 }
});
test("strict evaluation: frozen selection and calibration never use holdout outcomes or future draws",()=>{
 const history=syntheticHistory("福采三弟"),rules={...DEFAULT_RULES,window:60,count:5};
 const original=evaluateHistory("福采三弟",history,rules,options),changed=structuredClone(history);changed.at(-1)!.main=[9,9,9];
 const modified=evaluateHistory("福采三弟",changed,rules,options);
 assert.deepEqual(original.points.slice(0,-1),modified.points.slice(0,-1));assert.deepEqual(original.development,modified.development);assert.equal(original.selected,modified.selected);assert.equal(original.alpha,modified.alpha);
 assert.deepEqual(evaluateHistory("福采三弟",history,rules,options),original);assert.equal(original.points.length,90);
 for(const metrics of [...original.development,...original.validation])assert.ok([metrics.mainRate,metrics.logLoss,metrics.brier,...metrics.difference].every(Number.isFinite));
 assert.equal(original.development.length,7);assert.equal(original.validation.length,7);assert.ok(original.validation.every(m=>m.periods===60));assert.deepEqual(summarize(original.points.slice(30)),original.validation);
});
test("strict evaluation: paired block intervals preserve pairing and do not treat seeds as extra periods",()=>{
 assert.ok(pairedInterval(Array(100).fill(0.2),"fixed").every(v=>Math.abs(v-0.2)<1e-12));
 const interval=pairedInterval(Array.from({length:100},(_,i)=>i%2?0.1:-0.1),"balanced");assert.ok(interval[0]<=0&&interval[1]>=0);assert.deepEqual(pairedInterval([],"empty"),[0,0]);
});
function metric(id:ModelId,better=false):ModelMetrics{return {id,periods:100,mainRate:better?0.4:0.1,specialRate:null,exactRate:0,samplingInterval:[0.1,0.2],difference:better?[0.1,0.2]:[0,0],differenceCurrent:better?[0.1,0.2]:[0,0],brier:better?0.05:0.1,logLoss:better?0.1:0.3,calibration:[]};}
test("strict evaluation: promotion needs a preselected challenger, both controls, 100 holdout and fixed 60 prospective periods",()=>{
 const metrics=[metric("frequency",true),metric("uniform"),metric("current")];
 const future=metrics.map(m=>({...m,periods:60}));
 const report={selected:"frequency",options:{development:30,validation:100,seeds:5},validation:metrics} as EvaluationReport;
 assert.equal(promotionGate(report,future,59).eligible,false);assert.equal(promotionGate(report,future,60).eligible,true);
 assert.equal(promotionGate({...report,selected:"uniform"},future,60).eligible,false);
 assert.equal(promotionGate({...report,options:{...report.options,validation:60}},future,60).eligible,false);
 assert.equal(promotionGate(report,[{...future[0],differenceCurrent:[-0.1,0.2]},...future.slice(1)],60).eligible,false);
 assert.equal(promotionGate(report,[{...future[0],logLoss:0.9},...future.slice(1)],60).eligible,false);
});
test("strict evaluation: protocol options, chronology, minimum history and calibration bounds reject invalid inputs",()=>{
 assert.throws(()=>validateEvalOptions({...options,seeds:100}));assert.throws(()=>evaluateHistory("福采三弟",syntheticHistory("福采三弟",80),DEFAULT_RULES,options));
 const history=syntheticHistory("福采三弟");history[50].issue=history[49].issue;assert.throws(()=>evaluateHistory("福采三弟",history,DEFAULT_RULES,options),/唯一/);
 for(const uniformBlend of [NaN,-0.1,1.1])assert.throws(()=>validateRules({...DEFAULT_RULES,uniformBlend}));
 const forecastResult=forecast("福采三弟",syntheticHistory("福采三弟",35),{...DEFAULT_RULES,uniformBlend:1});assert.equal(forecastResult.groups.length,10);
});
