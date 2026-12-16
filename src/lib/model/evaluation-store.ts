import {createHash,randomUUID} from "node:crypto";
import {getDb} from "../mongodb";
import type {GameName} from "../constants";
import type {HistoryDraw} from "../predictor";
import type {ModelState,Snapshot} from "./store";
import {buildProfiles,INITIAL_MULTIPLIERS,learn} from "./engine";
import {evaluateHistory,modelRules,observe,prepareTrial,promotionGate,summarize,validateEvalOptions} from "./evaluation";
import {EVALUATION_VERSION,PROSPECTIVE_PERIODS,type Deployment,type EvaluationOverview,type Experiment,type Trial,type ModelId} from "./evaluation-types";
const hash=(history:HistoryDraw[])=>createHash("sha256").update(JSON.stringify(history.map(d=>({issue:d.issue,date:d.date,main:d.main,special:d.special})))).digest("hex");
type Slot={_id:string;experimentId?:string;reservedAt?:Date};
async function recoverSlot(game:GameName){
 const db=await getDb(),slots=db.collection<Slot>("model_evaluation_slots"),slot=await slots.findOne({_id:game});
 if(slot?.experimentId&&slot.reservedAt&&Date.now()-slot.reservedAt.getTime()>180_000){
  const exists=await db.collection<Experiment>("model_evaluations").findOne({_id:slot.experimentId},{projection:{_id:1}});
  await slots.updateOne({_id:game,experimentId:slot.experimentId},{$unset:exists?{reservedAt:""}:{experimentId:"",reservedAt:""}});
 }
 return slots.findOne({_id:game});
}
export async function createExperiment(game:GameName,history:HistoryDraw[],state:ModelState,input:unknown){
 const options=validateEvalOptions(input),db=await getDb(),slots=db.collection<Slot>("model_evaluation_slots"),id=randomUUID();
 await Promise.all([db.collection("model_evaluations").createIndex({game:1,createdAt:-1}),db.collection("model_evaluation_predictions").createIndex({experimentId:1,sourceIssue:1},{unique:true})]);
 if(history.length<30+options.development+options.validation)throw new Error(`至少需要 ${30+options.development+options.validation} 期历史数据`);
 try{await slots.updateOne({_id:game},{$setOnInsert:{_id:game}},{upsert:true});}catch(error){if((error as {code?:number}).code!==11000)throw error;}
 await recoverSlot(game);
 const acquired=await slots.updateOne({_id:game,experimentId:{$exists:false}},{$set:{experimentId:id,reservedAt:new Date()}});if(!acquired.modifiedCount)throw new Error("已有冻结评估计划，请完成或归档后再创建");
 try{
  const frozen=history.slice(-(state.rules.window+options.development+options.validation)),createdAt=new Date().toISOString();
  const report=evaluateHistory(game,frozen,state.rules,options),latest=frozen.at(-1)!;
  const experiment:Experiment={_id:id,game,version:EVALUATION_VERSION,createdAt,sourceIssue:latest.issue,sourceDate:latest.date,revision:state.revision,dataHash:hash(frozen),history:frozen,report,status:"watching",futureState:structuredClone(report.trained),processed:[],verifiedCount:0,appliedThrough:latest.issue};
  await db.collection<Experiment>("model_evaluations").insertOne(experiment);
  await slots.updateOne({_id:game,experimentId:id},{$unset:{reservedAt:""}});
  await db.collection<ModelState>("model_states").updateOne({_id:game},{$setOnInsert:state},{upsert:true});
  await advanceExperiments(game,history);
  return {id};
 }catch(error){const saved=await db.collection<Experiment>("model_evaluations").findOne({_id:id});if(!saved)await slots.updateOne({_id:game,experimentId:id},{$unset:{experimentId:""}});throw error;}
}
function integrity(experiment:Experiment,history:HistoryDraw[]){
 if(experiment.version!==EVALUATION_VERSION)return "评估引擎版本已变更；请归档并创建新计划";
 const frozen=history.filter(d=>d.issue>=experiment.history[0].issue&&d.issue<=experiment.sourceIssue);
 return hash(frozen)===experiment.dataHash?null:"冻结历史数据发生修订，当前评估已暂停，不能晋升";
}
function settleTrial(game:GameName,trial:Trial,actual:HistoryDraw){
 const point={issue:actual.issue,date:actual.date,sourceIssue:trial.sourceIssue,models:Object.fromEntries(Object.entries(trial.models).map(([model,forecast])=>[model,observe(game,forecast!,actual)]))};
 const verified=new Date(trial.generatedAt).getTime()<new Date(`${actual.date}T00:00:00+08:00`).getTime();
 return {actual,verified,point,settledAt:new Date().toISOString()};
}
export async function advanceExperiments(game:GameName,history:HistoryDraw[]){
 const db=await getDb(),experiments=db.collection<Experiment>("model_evaluations"),trials=db.collection<Trial>("model_evaluation_predictions");
 const slot=await db.collection<Slot>("model_evaluation_slots").findOne({_id:game});if(!slot?.experimentId)return;
 let experiment=await experiments.findOne({_id:slot.experimentId});if(!experiment||experiment.status==="archived")return;
 const invalid=integrity(experiment,history);if(invalid){await experiments.updateOne({_id:experiment._id},{$set:{lastError:invalid}});return;}
 if(experiment.lastError)await experiments.updateOne({_id:experiment._id},{$unset:{lastError:""}});
 const repairs=await trials.find({experimentId:experiment._id,_id:{$in:experiment.processed},settlement:{$exists:false}}).toArray();
 for(const trial of repairs){const at=history.findIndex(d=>d.issue===trial.sourceIssue),actual=history[at+1];if(at>=0&&actual)await trials.updateOne({_id:trial._id,settlement:{$exists:false}},{$set:{settlement:settleTrial(game,trial,actual)}});}
 if(experiment.status!=="watching")return;
 const first=history.findIndex(d=>d.issue===experiment!.sourceIssue);if(first<0)return;
 for(let i=first;i<history.length;i++){
  experiment=await experiments.findOne({_id:experiment._id});if(!experiment||experiment.status!=="watching")break;
  if(experiment.verifiedCount>=PROSPECTIVE_PERIODS){await experiments.updateOne({_id:experiment._id,status:"watching"},{$set:{status:"completed"}});break;}
  const source=history[i],id=`${experiment._id}:${source.issue}`;let trial=await trials.findOne({_id:id});
  if(trial?.settlement)continue;
  if(!trial){
   const models:Trial["models"]={},ids=Array.from(new Set<ModelId>([experiment.report.selected,"current","uniform"]));
   for(const model of ids){const rules=modelRules(experiment.report.rules,model,experiment.report.alpha),multipliers=model==="current"?experiment.futureState.current:model==="adaptive"||model==="calibrated"?experiment.futureState.adaptive:INITIAL_MULTIPLIERS;models[model]=prepareTrial(game,history.slice(0,i+1),rules,multipliers,experiment.report.options.seeds,model);}
   // Timestamp AFTER calculation: an interrupted or late run cannot backdate evidence.
   const next:Trial={_id:id,experimentId:experiment._id,game,sourceIssue:source.issue,generatedAt:new Date().toISOString(),models};
   await trials.updateOne({_id:id},{$setOnInsert:next},{upsert:true});trial=(await trials.findOne({_id:id}))!;
  }
  const actual=history[i+1];if(!actual)break;
  const settlement=settleTrial(game,trial,actual),verified=settlement.verified;
  if(!experiment.processed.includes(id)){
   const prior=history.slice(0,i+1),base=experiment.report.rules;
   const current=learn(experiment.futureState.current,buildProfiles(game,prior,base,experiment.futureState.current).profiles,actual,base),adaptiveRules=modelRules(base,"adaptive");
   const adaptive=learn(experiment.futureState.adaptive,buildProfiles(game,prior,adaptiveRules,experiment.futureState.adaptive).profiles,actual,adaptiveRules);
   const applied=await experiments.updateOne({_id:experiment._id,status:"watching",processed:{$ne:id},appliedThrough:experiment.appliedThrough},{$set:{futureState:{current,adaptive},appliedThrough:actual.issue},$addToSet:{processed:id},$inc:{verifiedCount:verified?1:0}});
   if(!applied.modifiedCount){const latest=await experiments.findOne({_id:experiment._id});if(!latest?.processed.includes(id))throw new Error("评估反馈正在并发更新，请重试");}
  }
  // If interrupted between the state update and this write, retry repairs the record.
  await trials.updateOne({_id:id,settlement:{$exists:false}},{$set:{settlement}});
 }
}
export async function evaluationOverview(game:GameName,history:HistoryDraw[],state:ModelState,selectedId?:string):Promise<EvaluationOverview>{
 const db=await getDb(),all=await db.collection<Experiment>("model_evaluations").find({game}).sort({createdAt:-1}).limit(10).toArray(),slot=await recoverSlot(game);
 let selected=all.find(e=>e._id===slot?.experimentId)??all[0];
 if(selectedId){const exact=all.find(e=>e._id===selectedId)??await db.collection<Experiment>("model_evaluations").findOne({_id:selectedId,game});if(!exact)throw new Error("评估计划不存在");selected=exact;if(!all.some(e=>e._id===selectedId))all.push(exact);}
 let prospective:EvaluationOverview["prospective"]=[],prospectivePoints:EvaluationOverview["prospectivePoints"]=[],verified=0,excluded=0,pendingIssue:string|null=null,gate:EvaluationOverview["gate"]={eligible:false,historical:false,prospective:false,reasons:["尚未创建冻结评估计划"]};
 if(selected){
  const trials=await db.collection<Trial>("model_evaluation_predictions").find({experimentId:selected._id},{projection:{models:0}}).sort({sourceIssue:1}).toArray();
  const settled=trials.filter(t=>t.settlement),confirmed=settled.filter(t=>t.settlement!.verified).slice(0,PROSPECTIVE_PERIODS);
  prospectivePoints=confirmed.map(t=>t.settlement!.point);verified=confirmed.length;excluded=settled.length-confirmed.length;prospective=summarize(prospectivePoints);pendingIssue=trials.find(t=>!t.settlement)?.sourceIssue??null;
  gate=promotionGate(selected.report,prospective,verified);
  const invalid=integrity(selected,history);if(invalid)gate.reasons.push(invalid);
  if(settled.some(t=>{const current=history.find(d=>d.issue===t.settlement!.actual.issue);return !current||hash([t.settlement!.actual])!==hash([current]);}))gate.reasons.push("前瞻核验数据发生修订，不能晋升");
  if(state.revision!==selected.revision)gate.reasons.push("现行规则版本已改变，需要重新冻结评估");
  if(selected.status==="archived")gate.reasons.push("计划已归档");
  gate.eligible=gate.eligible&&!gate.reasons.length;
 }
 return {experiments:all.map(({history:_history,processed:_processed,...experiment})=>{void _history;void _processed;return {...experiment,processed:[]};}),selectedId:selected?._id??null,prospective,prospectivePoints,verified,excluded,pendingIssue,gate,deployments:state.deployments??[],revision:state.revision,activeId:slot?.experimentId??null};
}
export async function archiveExperiment(game:GameName,id:string){
 const db=await getDb();await db.collection<Experiment>("model_evaluations").updateOne({_id:id,game},{$set:{status:"archived"}});await db.collection<Slot>("model_evaluation_slots").updateOne({_id:game,experimentId:id},{$unset:{experimentId:""}});return {archived:true};
}
export async function deployExperiment(game:GameName,id:string,expectedRevision:number,history:HistoryDraw[],rollback=false){
 const db=await getDb(),states=db.collection<ModelState>("model_states"),state=await states.findOne({_id:game});if(!state)throw new Error("模型尚未初始化");
 if(!Number.isInteger(expectedRevision)||state.revision!==expectedRevision)throw new Error("规则版本已变化，请刷新后重试");
 let before:Deployment["before"]={rules:state.rules,multipliers:state.multipliers},after:Deployment["after"],model:ModelId,rollbackOf:string|undefined;
 if(rollback){
  const last=state.deployments?.at(-1);if(!last||last.action!=="promote"||last.revision!==state.revision||last.id!==id)throw new Error("只有当前尚未被其他规则修改的晋升版本可以回滚");
  after=last.before;model=last.model;rollbackOf=last.id;id=last.experimentId;
 }else{
  const existing=state.deployments?.find(d=>d.action==="promote"&&d.experimentId===id);if(existing)return {revision:existing.revision,alreadyApplied:true};
  const experiment=await db.collection<Experiment>("model_evaluations").findOne({_id:id,game});if(!experiment)throw new Error("评估计划不存在");
  const overview=await evaluationOverview(game,history,state,id);if(!overview.gate.eligible)throw new Error(`不满足晋升条件：${overview.gate.reasons.join("；")}`);
  const pending=await db.collection<Snapshot>("model_predictions").find({gameType:game,settlement:{$exists:false}},{projection:{sourceIssue:1}}).toArray();
  if(pending.some(snapshot=>{const at=history.findIndex(d=>d.issue===snapshot.sourceIssue);return at>=0&&!!history[at+1];}))throw new Error("请先同步正式模型核验，再晋升候选");
  model=experiment.report.selected;const rules=modelRules(experiment.report.rules,model,experiment.report.alpha);
  let multipliers=model==="adaptive"||model==="calibrated"?experiment.futureState.adaptive:{...INITIAL_MULTIPLIERS};
  // Bring the selected, already-frozen algorithm forward to the current cutoff;
  // these later observations never enter the fixed 60-period acceptance score.
  for(let i=0;i<history.length;i++)if(history[i].issue>experiment.appliedThrough)multipliers=learn(multipliers,buildProfiles(game,history.slice(0,i),rules,multipliers).profiles,history[i],rules);
  after={rules,multipliers};
 }
 before=structuredClone(before);after=structuredClone(after);
 const revision=state.revision+1,now=new Date().toISOString(),deployment:Deployment={id:randomUUID(),experimentId:id,action:rollback?"rollback":"promote",createdAt:now,revision,model,before,after,...(rollbackOf?{rollbackOf}:{})};
 const updated=await states.updateOne({_id:game,revision:state.revision,lockVersion:state.lockVersion},{$set:{rules:after.rules,multipliers:after.multipliers,revision,updatedAt:now},$inc:{lockVersion:1},$push:{revisions:{$each:[...(state.revisions.length===0?[{revision:state.revision,rules:state.rules,createdAt:now}]:[]),{revision,rules:after.rules,createdAt:now}]},deployments:{$each:[deployment],$slice:-20}}});
 if(!updated.modifiedCount)throw new Error("模型正在更新，请刷新后重试");return {revision,action:deployment.action};
}
