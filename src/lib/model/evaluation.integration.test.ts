import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {getDb,closeMongoClient} from "../mongodb";
import {loadModelHistory,readState,runModelCycle,saveRules,type Snapshot} from "./store";
import {advanceExperiments,archiveExperiment,createExperiment,deployExperiment,evaluationOverview} from "./evaluation-store";
import type {EvaluationPoint,Experiment,ModelId,ModelMetrics,Observation,Trial} from "./evaluation-types";
import type {HistoryDraw} from "../predictor";
const game="福采三弟" as const;
const rows=(n:number):HistoryDraw[]=>Array.from({length:n},(_,i)=>({issue:String(2020000+i),date:new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10),main:[i*7%10,i*3%10,i*2%10],special:[]}));
const options={development:30,validation:100,seeds:5};
test("evaluation Mongo: immutable protocols, automatic prospective feedback, crash repair, gates, deployment and rollback",{skip:process.env.MODEL_INTEGRATION_TEST!=="1"},async()=>{
 const original=process.env.MONGODB_URI,uri=new URL(original??"mongodb://127.0.0.1:27017/"),database=`sequence_evaluation_test_${randomUUID().replaceAll("-","")}`;uri.pathname=`/${database}`;process.env.MONGODB_URI=uri.toString();let db:Awaited<ReturnType<typeof getDb>>|undefined;
 try{
  db=await getDb();assert.equal(db.databaseName,database);const all=rows(223),insert=async(draws:HistoryDraw[])=>db!.collection("draw_results").insertMany(draws.map(d=>({...d,gameType:game})));
  await insert(all.slice(0,160));await runModelCycle(game);let history=await loadModelHistory(game),state=await readState(game);
  const {id}=await createExperiment(game,history,state,options),experiments=db.collection<Experiment>("model_evaluations"),trials=db.collection<Trial>("model_evaluation_predictions");
  const frozen=(await experiments.findOne({_id:id}))!,report=JSON.stringify(frozen.report);assert.equal(await trials.countDocuments({experimentId:id}),1);
  await assert.rejects(createExperiment(game,history,state,options),/已有冻结/);
  const pending=(await trials.findOne({experimentId:id}))!;await trials.updateOne({_id:pending._id},{$set:{generatedAt:"2019-01-01T00:00:00Z"}});
  await insert([all[160]]);await Promise.all([runModelCycle(game),runModelCycle(game)]);history=await loadModelHistory(game);state=await readState(game);
  let overview=await evaluationOverview(game,history,state,id);assert.equal(overview.verified,1);assert.equal((await experiments.findOne({_id:id}))!.verifiedCount,1);assert.equal(JSON.stringify((await experiments.findOne({_id:id}))!.report),report);
  await trials.updateOne({_id:pending._id},{$unset:{settlement:""}});await advanceExperiments(game,history);assert.equal((await trials.findOne({_id:pending._id}))!.settlement!.verified,true);assert.equal((await experiments.findOne({_id:id}))!.verifiedCount,1);
  await insert(all.slice(161,163));await runModelCycle(game);history=await loadModelHistory(game);state=await readState(game);overview=await evaluationOverview(game,history,state,id);assert.equal(overview.verified,1);assert.equal(overview.excluded,2);assert.equal(overview.gate.eligible,false);
  await assert.rejects(deployExperiment(game,id,state.revision,history),/不满足晋升条件/);
  const revised=structuredClone(history);revised[0].main=[9,9,9];await advanceExperiments(game,revised);assert.ok((await experiments.findOne({_id:id}))!.lastError);assert.ok((await evaluationOverview(game,revised,state,id)).gate.reasons.some(r=>r.includes("修订")));
  await advanceExperiments(game,history);assert.equal((await experiments.findOne({_id:id}))!.lastError,undefined);
  await saveRules(game,{...state.rules,count:5},state.revision);state=await readState(game);assert.ok((await evaluationOverview(game,history,state,id)).gate.reasons.some(r=>r.includes("版本")));
  await archiveExperiment(game,id);const second=await createExperiment(game,history,state,options);
  // Manufactured passing scores are ONLY a deployment-path fixture. They are not
  // model evidence and exist solely in this disposable database.
  const metric=(model:ModelId):ModelMetrics=>({id:model,periods:100,mainRate:model==="frequency"?0.8:0.1,specialRate:null,exactRate:0,samplingInterval:[0,1],difference:model==="frequency"?[0.5,0.8]:[0,0],differenceCurrent:model==="frequency"?[0.5,0.8]:[0,0],brier:model==="frequency"?0.01:0.2,logLoss:model==="frequency"?0.02:0.5,calibration:[]});
  const observation=(model:ModelId):Observation=>({rates:Array(5).fill(model==="frequency"?0.8:0.1),specialRates:[],exactRates:Array(5).fill(0),brier:model==="frequency"?0.01:0.2,logLoss:model==="frequency"?0.02:0.5,bins:Array.from({length:10},()=>({count:1,probability:0.1,observed:0}))});
  await insert(all.slice(163));history=await loadModelHistory(game);
  const futureIds:string[]=[];
  for(let i=162;i<222;i++){
   const key=`${second.id}:${all[i].issue}`,actual=all[i+1],point:EvaluationPoint={issue:actual.issue,date:actual.date,sourceIssue:all[i].issue,models:{frequency:observation("frequency"),current:observation("current"),uniform:observation("uniform")}};futureIds.push(key);
   await trials.updateOne({_id:key},{$set:{experimentId:second.id,game,sourceIssue:all[i].issue,generatedAt:"2019-01-01T00:00:00Z",settlement:{actual,verified:true,point,settledAt:new Date().toISOString()}},$setOnInsert:{models:{}}},{upsert:true});
  }
  await experiments.updateOne({_id:second.id},{$set:{"report.selected":"frequency","report.validation":[metric("frequency"),metric("current"),metric("uniform")],processed:futureIds,verifiedCount:60,appliedThrough:all.at(-1)!.issue,status:"completed"}});
  // Recover a crash on the final accepted observation even after completion.
  const lastTrial=(await trials.findOne({_id:futureIds.at(-1)!}))!;await trials.updateOne({_id:lastTrial._id},{$unset:{settlement:""}});
  // Final fixture has no prediction payload, so restore it for deterministic repair.
  const originalPayload=(await trials.findOne({_id:`${second.id}:${all[162].issue}`}))!.models;
  await trials.updateOne({_id:lastTrial._id},{$set:{models:originalPayload}});await advanceExperiments(game,history);
  assert.ok((await trials.findOne({_id:lastTrial._id}))!.settlement);assert.equal((await experiments.findOne({_id:second.id}))!.verifiedCount,60);
  await trials.updateOne({_id:lastTrial._id},{$set:{settlement:lastTrial.settlement}});
  state=await readState(game);assert.equal((await evaluationOverview(game,history,state,second.id)).gate.eligible,true);
  await assert.rejects(deployExperiment(game,second.id,state.revision,history),/先同步正式/);
  await runModelCycle(game);state=await readState(game);const before=structuredClone(state),snapshots=await db.collection<Snapshot>("model_predictions").find({}).toArray();
  const promoted=await deployExperiment(game,second.id,state.revision,history);assert.equal(promoted.revision,state.revision+1);state=await readState(game);assert.equal(state.rules.weights.frequency,100);assert.equal(state.deployments!.length,1);assert.deepEqual(await db.collection<Snapshot>("model_predictions").find({}).toArray(),snapshots);
  await assert.rejects(deployExperiment(game,second.id,before.revision,history),/版本/);
  const event=state.deployments!.at(-1)!;await deployExperiment(game,event.id,state.revision,history,true);state=await readState(game);assert.deepEqual(state.rules,before.rules);assert.deepEqual(state.multipliers,before.multipliers);assert.deepEqual(state.processed,before.processed);assert.equal(state.deployments!.at(-1)!.action,"rollback");
  await assert.rejects(deployExperiment(game,event.id,state.revision,history,true),/只有当前/);
  await archiveExperiment(game,second.id);
  await db.collection<{_id:string;experimentId?:string;reservedAt?:Date}>("model_evaluation_slots").updateOne({_id:game},{$set:{experimentId:"interrupted-reservation",reservedAt:new Date(Date.now()-240_000)}});assert.equal((await evaluationOverview(game,history,state)).activeId,null);
 }finally{if(db?.databaseName===database)await db.dropDatabase();await closeMongoClient();if(original===undefined)delete process.env.MONGODB_URI;else process.env.MONGODB_URI=original;}
});
