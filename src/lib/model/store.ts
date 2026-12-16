import { getDb } from "../mongodb";
import type { GameName } from "../constants";
import type { HistoryDraw } from "../predictor";
import { DEFAULT_RULES, ENGINE_VERSION, INITIAL_MULTIPLIERS, forecast, learn, scoreGroups, validateRules, type Forecast, type ModelRules, type Score, type Weights } from "./engine";
import { addIssueTotals, emptyHitTotals, hitRatePoint, type HitRatePoint, type VerificationIssue, type VerificationPage } from "./verification";
import {advanceExperiments} from "./evaluation-store";
import type {Deployment} from "./evaluation-types";

export type RuleRevision = { revision:number; rules:ModelRules; createdAt:string };
export type ModelState = { _id:string; revision:number; lockVersion:number; rules:ModelRules; multipliers:Weights; updates:number; processed:string[]; revisions:RuleRevision[]; updatedAt:string|null;deployments?:Deployment[] };
export type Snapshot = Forecast & { _id:string; gameType:GameName; sourceIssue:string; sourceDate:string; revision:number; rules:ModelRules; engine:string; generatedAt:string; settlement?:{ actual:HistoryDraw; model:Score; baseline:Score; verifiedBeforeDraw:boolean; settledAt:string } };
export function initialState(game:GameName):ModelState {
  return {_id:game,revision:1,lockVersion:0,rules:structuredClone(DEFAULT_RULES),multipliers:{...INITIAL_MULTIPLIERS},updates:0,processed:[],revisions:[],updatedAt:null};
}
export async function loadModelHistory(game:GameName):Promise<HistoryDraw[]> {
  const db=await getDb();
  return db.collection<HistoryDraw & {gameType:GameName}>("draw_results").find({gameType:game},{projection:{_id:0,issue:1,date:1,main:1,special:1}}).sort({issue:1}).toArray();
}
export async function readState(game:GameName):Promise<ModelState> {
  const db=await getDb();
  return (await db.collection<ModelState>("model_states").findOne({_id:game}))??initialState(game);
}
async function ensureState(game:GameName):Promise<void> {
  const db=await getDb();
  await db.collection<ModelState>("model_states").updateOne({_id:game},{$setOnInsert:initialState(game)},{upsert:true});
}
export async function saveRules(game:GameName, input:unknown, expectedRevision:number) {
  const rules=validateRules(input);
  await ensureState(game);
  const db=await getDb();
  for(let attempt=0;attempt<8;attempt++){
    const state=await readState(game);
    if(state.revision!==expectedRevision)throw new Error("规则已被其他操作更新，请重新加载后编辑");
    const revision=state.revision+1, now=new Date().toISOString();
    const result=await db.collection<ModelState>("model_states").updateOne({_id:game,lockVersion:state.lockVersion},{$set:{rules,revision,updatedAt:now},$inc:{lockVersion:1},$push:{revisions:{$each:[...(state.revisions.length===0?[{revision:1,rules:state.rules,createdAt:now}]:[]),{revision,rules,createdAt:now}]}}});
    if(result.modifiedCount)return {revision};
  }
  throw new Error("模型正在更新，请稍后重试");
}
export async function modelOverview(game:GameName) {
  const db=await getDb();
  const [state,snapshots,total,verified,historyCount]=await Promise.all([
    readState(game),
    db.collection<Snapshot>("model_predictions").find({gameType:game}).sort({sourceIssue:-1}).limit(60).toArray(),
    db.collection<Snapshot>("model_predictions").countDocuments({gameType:game,settlement:{$exists:true}}),
    db.collection<Snapshot>("model_predictions").countDocuments({gameType:game,"settlement.verifiedBeforeDraw":true}),
    db.collection("draw_results").countDocuments({gameType:game}),
  ]);
  // Do not send the ever-growing idempotency ledger to the browser.
  const {processed: _processed,...publicState}=state;
  void _processed;
  return {state:publicState,snapshots,total,verified,historyCount};
}
export async function runModelCycle(game:GameName) {
  await ensureState(game);
  const db=await getDb(), predictions=db.collection<Snapshot>("model_predictions");
  const history=await loadModelHistory(game);
  if(history.length<30) return {settled:0,created:false,reason:"历史不足 30 期"};
  const pending=await predictions.find({gameType:game,settlement:{$exists:false}}).sort({sourceIssue:1}).toArray();
  let settled=0;
  for(const snapshot of pending){
    const index=history.findIndex(d=>d.issue===snapshot.sourceIssue);
    const actual=index<0?undefined:history[index+1];
    if(!actual)continue;
    const settlement={actual,model:scoreGroups(game,snapshot.groups,actual),baseline:scoreGroups(game,snapshot.baseline,actual),verifiedBeforeDraw:new Date(snapshot.generatedAt).getTime()<new Date(`${actual.date}T00:00:00+08:00`).getTime(),settledAt:new Date().toISOString()};
    // CAS state and feedback marker are in ONE Mongo document. A crash before the
    // snapshot write is recoverable: a retry repairs the display without learning twice.
    let applied=false;
    for(let attempt=0;attempt<12;attempt++){
      const state=await readState(game);
      if(state.processed.includes(snapshot._id)){applied=true;break;}
      const multipliers=state.rules.adaptive?learn(state.multipliers,snapshot.profiles,actual,snapshot.rules):state.multipliers;
      const result=await db.collection<ModelState>("model_states").updateOne({_id:game,lockVersion:state.lockVersion,processed:{$ne:snapshot._id}},{$set:{multipliers,updatedAt:new Date().toISOString()},$inc:{lockVersion:1,updates:state.rules.adaptive&&snapshot.rules.adaptive?1:0},$push:{processed:snapshot._id}});
      if(result.modifiedCount){applied=true;break;}
    }
    if(!applied)throw new Error("反馈学习发生并发冲突，请重试");
    const updated=await predictions.updateOne({_id:snapshot._id,settlement:{$exists:false}},{$set:{settlement}});
    settled+=updated.modifiedCount;
  }
  const latest=history[history.length-1], id=`${game}:${latest.issue}`;
  if(await predictions.findOne({_id:id},{projection:{_id:1}})){await advanceExperiments(game,history);return {settled,created:false,reason:"当前历史截止期已有快照，保持原记录"};}
  const state=await readState(game), result=forecast(game,history,state.rules,state.multipliers,state.revision);
  const snapshot:Snapshot={_id:id,gameType:game,sourceIssue:latest.issue,sourceDate:latest.date,revision:state.revision,rules:state.rules,engine:ENGINE_VERSION,generatedAt:new Date().toISOString(),...result};
  const inserted=await predictions.updateOne({_id:id},{$setOnInsert:snapshot},{upsert:true});
  await advanceExperiments(game,history);
  return {settled,created:inserted.upsertedCount===1};
}

function verificationIssue(snapshot:Snapshot):VerificationIssue {
  const settlement=snapshot.settlement!;
  return {id:snapshot._id,actual:settlement.actual,groups:snapshot.groups,baselineAverage:settlement.baseline.avgMainHits,sourceIssue:snapshot.sourceIssue,revision:snapshot.revision,generatedAt:snapshot.generatedAt,verifiedBeforeDraw:settlement.verifiedBeforeDraw};
}
export async function getVerificationHistory(game:GameName,page=1,verifiedOnly=false):Promise<VerificationPage> {
  const db=await getDb(),collection=db.collection<Snapshot>("model_predictions"),size=5;
  const summary={all:emptyHitTotals(),verified:emptyHitTotals()},curve:HitRatePoint[]=[],cumulative=emptyHitTotals();
  // Stream minimal fields for ALL settled periods. Totals never depend on the
  // currently loaded page or the workbench's recent-snapshot limit.
  const cursor=collection.find({gameType:game,settlement:{$exists:true}},{projection:{groups:1,sourceIssue:1,revision:1,generatedAt:1,settlement:1}}).sort({"settlement.actual.date":1,"settlement.actual.issue":1});
  for await(const snapshot of cursor){const issue=verificationIssue(snapshot);addIssueTotals(summary.all,game,issue);if(issue.verifiedBeforeDraw)addIssueTotals(summary.verified,game,issue);if(!verifiedOnly||issue.verifiedBeforeDraw)curve.push(hitRatePoint(game,issue,cumulative));}
  const total=verifiedOnly?summary.verified.periods:summary.all.periods,pageCount=Math.max(1,Math.ceil(total/size)),current=Math.min(Math.max(1,page),pageCount);
  const snapshots=await collection.find({gameType:game,settlement:{$exists:true},...(verifiedOnly?{"settlement.verifiedBeforeDraw":true}:{})},{projection:{groups:1,sourceIssue:1,revision:1,generatedAt:1,settlement:1}}).sort({"settlement.actual.issue":-1}).skip((current-1)*size).limit(size).toArray();
  return {records:snapshots.map(verificationIssue),page:current,pageCount,total,summary,curve};
}
