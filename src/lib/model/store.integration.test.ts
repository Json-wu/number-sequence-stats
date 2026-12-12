import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {loadLocalEnv} from "../../scripts/load-env";
import {getDb,closeMongoClient} from "../mongodb";
import {DEFAULT_RULES} from "./engine";
import {modelOverview,runModelCycle,saveRules,readState,loadModelHistory,getVerificationHistory,type Snapshot} from "./store";

// Explicit opt-in: creates and drops ONLY a uniquely named disposable database.
test("Mongo lifecycle: immutable snapshots, concurrent settlement, crash recovery and rule conflicts",{skip:process.env.MODEL_INTEGRATION_TEST!=="1"},async()=>{
 loadLocalEnv();const original=process.env.MONGODB_URI;assert.ok(original);
 const uri=new URL(original),database=`sequence_model_test_${randomUUID().replaceAll("-","")}`;uri.pathname=`/${database}`;process.env.MONGODB_URI=uri.toString();
 let testDb:Awaited<ReturnType<typeof getDb>>|undefined;
 try{
  const db=await getDb();testDb=db;assert.equal(db.databaseName,database);
  const draws=Array.from({length:35},(_,i)=>({gameType:"福采三弟",issue:String(2026000+i),date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),main:[i%10,(i+2)%10,(i+4)%10],special:[]}));
  await db.collection("draw_results").insertMany(draws.map(draw=>({...draw})));
  const first=await runModelCycle("福采三弟");assert.equal(first.created,true);
  const snap=(await modelOverview("福采三弟")).snapshots[0];assert.equal(snap.sourceIssue,draws.at(-1)!.issue);
  const repeat=await runModelCycle("福采三弟");assert.equal(repeat.created,false);
  assert.deepEqual((await modelOverview("福采三弟")).snapshots[0],snap);
  await saveRules("福采三弟",{...DEFAULT_RULES,count:5},1);
  await assert.rejects(saveRules("福采三弟",DEFAULT_RULES,1),/重新加载/);
  assert.equal((await readState("福采三弟")).revision,2);
  assert.deepEqual((await modelOverview("福采三弟")).snapshots[0],snap);
  await db.collection("draw_results").insertOne({...draws[0],issue:"2026035",date:"2026-02-05",main:[1,1,1]});
  await Promise.all([runModelCycle("福采三弟"),runModelCycle("福采三弟")]);
  let state=await readState("福采三弟");assert.equal(state.updates,1);assert.equal(state.processed.length,1);
  let overview=await modelOverview("福采三弟");assert.equal(overview.total,1);assert.equal(overview.verified,0);assert.equal(overview.snapshots.length,2);
  assert.equal(overview.snapshots[0].groups.length,5);assert.equal(overview.snapshots[0].revision,2);
  const settled=overview.snapshots.find(s=>s.settlement)!;const frozenWeights=state.multipliers;
  // Simulate a crash after atomic state+feedback update but before snapshot write.
  await db.collection<Snapshot>("model_predictions").updateOne({_id:settled._id},{$unset:{settlement:""}});
  await runModelCycle("福采三弟");state=await readState("福采三弟");overview=await modelOverview("福采三弟");
  assert.equal(state.updates,1);assert.deepEqual(state.multipliers,frozenWeights);assert.equal(overview.total,1);
  const pending=overview.snapshots.find(s=>!s.settlement)!;
  await db.collection<Snapshot>("model_predictions").updateOne({_id:pending._id},{$set:{generatedAt:"2026-01-01T00:00:00.000Z"}});
  await db.collection("draw_results").insertOne({...draws[0],issue:"2026036",date:"2026-02-06",main:[2,2,2]});
  await runModelCycle("福采三弟");assert.equal((await modelOverview("福采三弟")).verified,1);
  assert.equal((await loadModelHistory("福采三弟")).length,37);
  const settledRows=await db.collection<Snapshot>("model_predictions").find({settlement:{$exists:true}}).toArray();
  const base=settledRows[0];
  await db.collection<Snapshot>("model_predictions").insertMany(Array.from({length:8},(_,i)=>({...base,_id:`extra-${i}`,sourceIssue:String(2050000+i),settlement:{...base.settlement!,verifiedBeforeDraw:i%2===0,actual:{...base.settlement!.actual,issue:String(2050001+i)}}})));
  const allRows=await db.collection<Snapshot>("model_predictions").find({settlement:{$exists:true}}).toArray();
  const firstPage=await getVerificationHistory("福采三弟",1),secondPage=await getVerificationHistory("福采三弟",2);
  assert.equal(firstPage.total,10);assert.equal(firstPage.records.length,5);assert.equal(secondPage.records.length,5);
  assert.equal(firstPage.summary.all.mainSlots,allRows.reduce((sum,s)=>sum+s.groups.reduce((n,g)=>n+g.main.length,0),0));
  assert.deepEqual(firstPage.summary,secondPage.summary);
  assert.equal(firstPage.curve.length,10);assert.deepEqual(firstPage.curve,secondPage.curve);
  assert.equal(new Set([...firstPage.records,...secondPage.records].map(r=>r.id)).size,10);
  const verifiedPage=await getVerificationHistory("福采三弟",1,true);
  assert.equal(verifiedPage.curve.length,5);assert.equal(verifiedPage.total,5);assert.ok(verifiedPage.records.every(r=>r.verifiedBeforeDraw));
 }finally{
  if(testDb?.databaseName===database)await testDb.dropDatabase();
  await closeMongoClient();process.env.MONGODB_URI=original;
 }
});
