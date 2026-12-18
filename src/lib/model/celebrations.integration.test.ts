import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {getDb,closeMongoClient} from "../mongodb";
import {chinaDate,drawAt,shiftDate} from "../draw-schedule";
import {DEFAULT_RULES,INITIAL_MULTIPLIERS,ENGINE_VERSION,scoreGroups} from "./engine";
import {getCelebrations} from "./celebrations-store";
import type {Snapshot} from "./store";
const game="福采三弟" as const;
test("celebrations Mongo: only recent, confirmed real snapshots, with fresh/coalesced feeds",{skip:process.env.MODEL_INTEGRATION_TEST!=="1"},async()=>{
 const original=process.env.MONGODB_URI,uri=new URL(original??"mongodb://127.0.0.1:27017/"),database=`sequence_celebration_test_${randomUUID().replaceAll("-","")}`;uri.pathname=`/${database}`;process.env.MONGODB_URI=uri.toString();let db:Awaited<ReturnType<typeof getDb>>|undefined;
 try{
  db=await getDb();assert.equal(db.databaseName,database);const date=shiftDate(chinaDate(new Date()),-1),actual={issue:"2026350",date,main:[1,2,3],special:[]},groups=[{main:[1,2,9],special:[],sum:12,span:8,oddEvenRatio:"2:1",bigSmallRatio:"1:2"}];
  const snapshot:Snapshot={_id:"recent",gameType:game,sourceIssue:"source",sourceDate:shiftDate(date,-1),revision:1,rules:DEFAULT_RULES,engine:ENGINE_VERSION,generatedAt:`${shiftDate(date,-1)}T13:00:00Z`,groups,baseline:groups,profiles:[],weights:INITIAL_MULTIPLIERS,settlement:{actual,model:scoreGroups(game,groups,actual),baseline:scoreGroups(game,groups,actual),verifiedBeforeDraw:true,settledAt:new Date(drawAt(game,date).getTime()+60_000).toISOString()}};
  const collection=db.collection<Snapshot>("model_predictions");await collection.insertMany([snapshot,{...snapshot,_id:"unverified",settlement:{...snapshot.settlement!,verifiedBeforeDraw:false}},{...snapshot,_id:"pending",settlement:undefined},{...snapshot,_id:"old",settlement:{...snapshot.settlement!,actual:{...actual,date:shiftDate(date,-4)},settledAt:new Date().toISOString()}},{...snapshot,_id:"future",settlement:{...snapshot.settlement!,actual:{...actual,date:shiftDate(date,2)}}}]);
  await db.collection("model_evaluation_predictions").insertOne({gameType:game,groups,settlement:snapshot.settlement});
  const [feed,coalesced]=await Promise.all([getCelebrations(),getCelebrations()]);assert.equal(feed,coalesced);assert.equal(feed.events.length,1);assert.equal(feed.events[0].id,"recent:0");assert.equal(feed.events[0].hits,2);
  const exactGroups=[{...groups[0],main:[1,2,3]}];await collection.insertOne({...snapshot,_id:"new-exact",groups:exactGroups});assert.equal((await getCelebrations()).events.length,1);const fresh=await getCelebrations(true);assert.equal(fresh.events.length,2);assert.equal(fresh.events[0].id,"new-exact:0");assert.equal(fresh.events[0].rate,100);
 }finally{if(db?.databaseName===database)await db.dropDatabase();await closeMongoClient();if(original===undefined)delete process.env.MONGODB_URI;else process.env.MONGODB_URI=original;}
});
