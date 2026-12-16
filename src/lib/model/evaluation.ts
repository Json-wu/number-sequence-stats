import {GAME_CONFIG,type GameName} from "../constants";
import type {HistoryDraw} from "../predictor";
import {normalizeDraw} from "../../scripts/sources/normalize";
import {buildProfiles,INITIAL_MULTIPLIERS,learn,matchGroup,scoreGroups,seededRandom,validateRules,type ModelRules,type PoolProfile,type Weights} from "./engine";
import {blendMarginals,estimateMarginals,sampleGroups,uniformMarginals} from "./evaluation-sampling";
import {EVALUATION_VERSION,MODELS,PROSPECTIVE_PERIODS,type CalibrationBin,type EvalOptions,type EvaluationPoint,type EvaluationReport,type Gate,type ModelId,type ModelMetrics,type Observation,type TrialModel} from "./evaluation-types";
export const average=(values:number[])=>values.length?values.reduce((s,n)=>s+n,0)/values.length:0;
export function validateEvalOptions(input:unknown):EvalOptions{
 const o=input as EvalOptions;if(!o||![30,60,100].includes(o.development)||![60,100,200].includes(o.validation)||![5,10,20].includes(o.seeds))throw new Error("评估范围不正确：开发 30/60/100 期，留出 60/100/200 期，种子 5/10/20 个");
 return {development:o.development,validation:o.validation,seeds:o.seeds};
}
export function modelRules(base:ModelRules,id:ModelId,alpha=1):ModelRules{
 if(id==="current")return structuredClone(base);
 const rules={...structuredClone(base),uniformBlend:0,adaptive:id==="adaptive"||id==="calibrated"};
 if(id==="frequency"||id==="recent")rules.weights={frequency:100,trend:0,omission:0,parity:0,size:0,transition:0};
 if(id==="recent")rules.window=30;
 if(id==="calibrated")rules.uniformBlend=1-alpha;
 if(id==="uniform")rules.uniformBlend=1;
 return validateRules(rules);
}
function targets(profiles:PoolProfile[],actual:HistoryDraw){return profiles.map(p=>p.probabilities.map((_,i)=>p.special?Number(actual.special.includes(i+p.min)):p.position===null?Number(actual.main.includes(i+p.min)):Number(actual.main[p.position]===i+p.min)));}
function probabilityScore(marginals:number[][],truth:number[][]){
 let brier=0,logLoss=0,total=0;const bins:CalibrationBin[]=Array.from({length:10},()=>({count:0,probability:0,observed:0}));
 marginals.forEach((row,i)=>row.forEach((p,j)=>{const y=truth[i][j],safe=Math.max(1e-9,Math.min(1-1e-9,p));brier+=(p-y)**2;logLoss-=y*Math.log(safe)+(1-y)*Math.log(1-safe);total++;const bin=bins[Math.min(9,Math.floor(p*10))];bin.count++;bin.probability+=p;bin.observed+=y;}));
 return {brier:brier/total,logLoss:logLoss/total,bins};
}
export function observe(game:GameName,trial:TrialModel,actual:HistoryDraw):Observation{
 const rule=GAME_CONFIG[game],scores=trial.groups.map(groups=>scoreGroups(game,groups,actual));
 return {rates:scores.map(s=>s.avgMainHits/rule.mainCount),specialRates:rule.specialCount?trial.groups.map(groups=>average(groups.map(g=>matchGroup(game,g,actual).specialHits/rule.specialCount))):[],exactRates:trial.groups.map(groups=>average(groups.map(g=>Number(matchGroup(game,g,actual).exact)))),...probabilityScore(trial.marginals,targets(trial.profiles,actual))};
}
export function prepareTrial(game:GameName,history:HistoryDraw[],rules:ModelRules,multipliers:Weights,seeds:number,id:ModelId,rawMarginals?:number[][]):TrialModel{
 const {profiles}=buildProfiles(game,history,rules,multipliers),seed=`${EVALUATION_VERSION}|${game}|${history.at(-1)!.issue}`;
 const uniform=uniformMarginals(game,profiles),blend=rules.uniformBlend??0;
 const marginals=blend===1?uniform:blendMarginals(rawMarginals??estimateMarginals(game,profiles,seed+"|marginals"),uniform,1-blend);
 // All models get the same fixed seed list and number of unique groups.
 const groups=Array.from({length:seeds},(_,s)=>sampleGroups(game,profiles,rules.count,`${seed}|candidate|${s}`,blend));
 void id;return {profiles,marginals,groups,rules};
}
function quantile(values:number[],p:number){const v=[...values].sort((a,b)=>a-b),at=(v.length-1)*p,i=Math.floor(at);return v[i]+(v[Math.ceil(at)]-v[i])*(at-i);}
export function pairedInterval(differences:number[],seed:string):[number,number]{
 if(!differences.length)return [0,0];const random=seededRandom(seed),n=differences.length,block=Math.max(1,Math.ceil(Math.sqrt(n))),means:number[]=[];
 for(let b=0;b<1000;b++){let sum=0,used=0;while(used<n){const start=Math.floor(random()*n);for(let j=0;j<block&&used<n;j++,used++)sum+=differences[(start+j)%n];}means.push(sum/n);}
 return [quantile(means,0.025),quantile(means,0.975)];
}
export function summarize(points:EvaluationPoint[],ids:ModelId[]=MODELS.map(m=>m.id)):ModelMetrics[]{
 return ids.flatMap(id=>{
  const rows=points.filter(p=>p.models[id]);if(!rows.length)return [];
  const observations=rows.map(p=>p.models[id]!),seedCount=observations[0].rates.length;
  const seedMeans=Array.from({length:seedCount},(_,s)=>average(observations.map(o=>o.rates[s])));
  const diff=(reference:ModelId)=>rows.map((p,i)=>average(observations[i].rates)-average(p.models[reference]?.rates??[]));
  const bins:CalibrationBin[]=Array.from({length:10},(_,b)=>({count:observations.reduce((s,o)=>s+o.bins[b].count,0),probability:observations.reduce((s,o)=>s+o.bins[b].probability,0),observed:observations.reduce((s,o)=>s+o.bins[b].observed,0)}));
  const seed=`${EVALUATION_VERSION}|${rows.map(r=>r.issue).join(",")}|${id}`;
  return [{id,periods:rows.length,mainRate:average(seedMeans),specialRate:observations[0].specialRates.length?average(observations.map(o=>average(o.specialRates))):null,exactRate:average(observations.map(o=>average(o.exactRates))),samplingInterval:[quantile(seedMeans,0.025),quantile(seedMeans,0.975)] as [number,number],difference:pairedInterval(diff("uniform"),seed+"|uniform"),differenceCurrent:pairedInterval(diff("current"),seed+"|current"),brier:average(observations.map(o=>o.brier)),logLoss:average(observations.map(o=>o.logLoss)),calibration:bins}];
 });
}
export function selectModel(metrics:ModelMetrics[]):ModelId{
 // Selection happens on development scores ONLY; the holdout cannot pick a winner.
 const priority=(id:ModelId)=>id==="current"?0:id==="uniform"?1:2+MODELS.findIndex(m=>m.id===id);
 return [...metrics].sort((a,b)=>a.logLoss-b.logLoss||a.brier-b.brier||priority(a.id)-priority(b.id))[0].id;
}
export function evaluateHistory(game:GameName,history:HistoryDraw[],input:ModelRules,inputOptions:EvalOptions):EvaluationReport{
 const rules=validateRules(input),options=validateEvalOptions(inputOptions),start=history.length-options.validation-options.development;
 if(start<30)throw new Error(`至少需要 ${30+options.development+options.validation} 期历史数据`);
 for(const draw of history)if(!normalizeDraw(game,draw.issue,draw.date,draw.main,draw.special))throw new Error("历史记录包含不合法的开奖数据，评估已拒绝");
 for(let i=1;i<history.length;i++)if(history[i-1].issue>=history[i].issue||history[i-1].date>history[i].date)throw new Error("历史期号必须唯一且按时间递增");
 const state={current:{...INITIAL_MULTIPLIERS},adaptive:{...INITIAL_MULTIPLIERS}},points:EvaluationPoint[]=[],calibrationData:{history:HistoryDraw[];trial:TrialModel;actual:HistoryDraw}[]=[];
 let alpha=1;
 for(let i=30;i<history.length;i++){
  const prior=history.slice(Math.max(0,i-rules.window),i),actual=history[i];
  if(i>=start){
   const point:EvaluationPoint={issue:actual.issue,date:actual.date,sourceIssue:history[i-1].issue,models:{}};
   let adaptiveTrial:TrialModel|undefined;
   for(const model of MODELS.filter(m=>m.id!=="calibrated")){
    const r=modelRules(rules,model.id),multipliers=model.id==="current"?state.current:model.id==="adaptive"?state.adaptive:INITIAL_MULTIPLIERS;
    const trial=prepareTrial(game,prior,r,multipliers,options.seeds,model.id);
    point.models[model.id]=observe(game,trial,actual);if(model.id==="adaptive")adaptiveTrial=trial;
   }
   if(i<start+options.development)calibrationData.push({history:prior,trial:adaptiveTrial!,actual});
   else{
    const r=modelRules(rules,"calibrated",alpha),trial=prepareTrial(game,prior,r,state.adaptive,options.seeds,"calibrated",adaptiveTrial!.marginals);
    point.models.calibrated=observe(game,trial,actual);
   }
   points.push(point);
  }
  state.current=learn(state.current,buildProfiles(game,prior,rules,state.current).profiles,actual,rules);
  const adaptiveRules=modelRules(rules,"adaptive");state.adaptive=learn(state.adaptive,buildProfiles(game,prior,adaptiveRules,state.adaptive).profiles,actual,adaptiveRules);
  if(i===start+options.development-1){
   alpha=[0,0.25,0.5,0.75,1].map(value=>({value,loss:average(calibrationData.map(({trial,actual})=>probabilityScore(blendMarginals(trial.marginals,uniformMarginals(game,trial.profiles),value),targets(trial.profiles,actual)).logLoss))})).sort((a,b)=>a.loss-b.loss||a.value-b.value)[0].value;
   calibrationData.forEach(({history:prior,trial,actual},index)=>{
    const r=modelRules(rules,"calibrated",alpha),seed=`${EVALUATION_VERSION}|${game}|${prior.at(-1)!.issue}`;
    const calibrated={...trial,rules:r,marginals:blendMarginals(trial.marginals,uniformMarginals(game,trial.profiles),alpha),groups:Array.from({length:options.seeds},(_,s)=>sampleGroups(game,trial.profiles,r.count,`${seed}|candidate|${s}`,1-alpha))};
    points[index].models.calibrated=observe(game,calibrated,actual);
   });
  }
 }
 const development=summarize(points.slice(0,options.development)),validation=summarize(points.slice(options.development));
 return {development,validation,points,selected:selectModel(development),alpha,trained:state,options,rules};
}
function passes(metrics:ModelMetrics[],id:ModelId,periods:number){
 const model=metrics.find(m=>m.id===id),uniform=metrics.find(m=>m.id==="uniform"),current=metrics.find(m=>m.id==="current");
 return !!model&&!!uniform&&!!current&&[model,uniform,current].every(m=>m.periods===periods&&[...m.difference,...m.differenceCurrent,m.brier,m.logLoss].every(Number.isFinite))&&model.difference[0]>0&&model.differenceCurrent[0]>0&&model.logLoss<Math.min(uniform.logLoss,current.logLoss)&&model.brier<=Math.min(uniform.brier,current.brier);
}
export function promotionGate(report:EvaluationReport,prospective:ModelMetrics[],verified:number):Gate{
 const reasons:string[]=[],candidate=report.selected;
 if(candidate==="current"||candidate==="uniform")reasons.push("开发集没有选出优于现行规则和随机基线的候选");
 if(report.options.validation<100)reasons.push("冻结历史留出少于 100 期");
 const historical=report.options.validation>=100&&passes(report.validation,candidate,report.options.validation);if(!historical)reasons.push("历史留出尚未同时通过命中差区间、Brier 和 LogLoss 门槛");
 if(verified<PROSPECTIVE_PERIODS)reasons.push(`提前留档前瞻样本 ${verified}/${PROSPECTIVE_PERIODS} 期；固定样本量到齐后才作晋升判断`);
 const future=verified>=PROSPECTIVE_PERIODS&&passes(prospective,candidate,PROSPECTIVE_PERIODS);if(verified>=PROSPECTIVE_PERIODS&&!future)reasons.push("固定 60 期前瞻未通过晋升门槛，不延长样本反复尝试");
 return {eligible:!reasons.length,historical,prospective:future,reasons};
}
