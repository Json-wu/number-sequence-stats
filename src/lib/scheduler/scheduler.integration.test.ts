import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {getDb,closeMongoClient} from "../mongodb";
import {loadLocalEnv} from "../../scripts/load-env";
import {initialiseScheduler,tickGame,defaultDependencies,type SchedulerState} from "./store";
import {runModelCycle,readState,modelOverview,getVerificationHistory} from "../model/store";
import type {DrawJob} from "./jobs";
import type {DrawRecord} from "../../scripts/sources/types";

test("durable scheduler: official time, one-minute retries, replica exclusion, restart recovery and automatic model cycle",{skip:process.env.MODEL_INTEGRATION_TEST!=="1"},async()=>{
 loadLocalEnv();const original=process.env.MONGODB_URI;assert.ok(original);
 const database=`sequence_scheduler_test_${randomUUID().replaceAll("-","")}`,uri=new URL(original);uri.pathname=`/${database}`;process.env.MONGODB_URI=uri.toString();let db:Awaited<ReturnType<typeof getDb>>|undefined;
 try{
  db=await getDb();assert.equal(db.databaseName,database);await initialiseScheduler();
  const draws=Array.from({length:35},(_,i)=>({gameType:"福采三弟",issue:String(2026296+i),date:new Date(Date.UTC(2026,10,6+i)).toISOString().slice(0,10),main:[i%10,(i+2)%10,(i+4)%10],special:[]}));
  assert.equal(draws.at(-1)!.date,"2026-12-10");await db.collection("draw_results").insertMany(draws.map(d=>({...d})));await runModelCycle("福采三弟");
  let now=new Date("2026-12-11T21:14:59+08:00"),fetches=0,failCycle=false;
  let gate:Promise<void>|null=null,release:(()=>void)|undefined;
  const deps={...defaultDependencies,now:()=>now,invalidate:async()=>{},fetchDraw:async(_game:string,date:string)=>{
   fetches++;if(gate)await gate;if(fetches===1)return null;
   return {gameType:"福采三弟",issue:date==="2026-12-11"?"2026331":"2026332",date,main:[1,2,3],special:[]} as DrawRecord;
  },cycle:async()=>{if(failCycle)throw new Error("interrupted");return runModelCycle("福采三弟");}};
  const tick=(owner:string)=>tickGame("福采三弟",owner,{deps,now,bootstrap:async()=>{}});
  await tick("first");assert.equal(fetches,0);
  const jobs=db.collection<DrawJob>("draw_sync_jobs");assert.equal((await jobs.findOne({_id:"福采三弟:2026-12-11"}))?.nextAttemptAt.toISOString(),"2026-12-11T13:16:00.000Z");
  now=new Date("2026-12-11T21:16:00+08:00");await tick("first");assert.equal(fetches,1);
  assert.equal((await jobs.findOne({_id:"福采三弟:2026-12-11"}))?.status,"waiting");
  now=new Date("2026-12-11T21:16:59+08:00");await tick("restarted");assert.equal(fetches,1);
  now=new Date("2026-12-11T21:17:00+08:00");gate=new Promise<void>(r=>{release=r;});
  const first=tick("restarted");while(fetches!==2)await new Promise(r=>setTimeout(r,5));
  const second=await tick("other-replica");assert.equal(second.claimed,false);release!();await first;gate=null;
  assert.equal((await jobs.findOne({_id:"福采三弟:2026-12-11"}))?.status,"complete");assert.equal((await readState("福采三弟")).updates,1);assert.equal((await modelOverview("福采三弟")).snapshots.length,2);
  await tick("again");assert.equal(fetches,2);assert.equal((await readState("福采三弟")).updates,1);
  now=new Date("2026-12-12T21:16:00+08:00");failCycle=true;await tick("first");assert.equal(fetches,3);assert.equal((await jobs.findOne({_id:"福采三弟:2026-12-12"}))?.status,"waiting");
  failCycle=false;now=new Date("2026-12-12T21:17:00+08:00");await tick("restart-after-write");assert.equal(fetches,3);assert.equal((await readState("福采三弟")).updates,2);
  const chart=await getVerificationHistory("福采三弟");assert.equal(chart.curve.length,2);assert.equal(chart.total,2);
  // An expired processing lease is recoverable, including after a process crash.
  await jobs.updateOne({_id:"福采三弟:2026-12-12"},{$set:{status:"processing",nextAttemptAt:now}});
  await db.collection<SchedulerState>("draw_scheduler_states").updateOne({_id:"福采三弟"},{$set:{leaseOwner:"dead-worker",leaseUntil:new Date(now.getTime()-1)}});
  await tick("recovery");assert.equal((await jobs.findOne({_id:"福采三弟:2026-12-12"}))?.status,"complete");assert.equal((await readState("福采三弟")).updates,2);
 }finally{if(db?.databaseName===database)await db.dropDatabase();await closeMongoClient();process.env.MONGODB_URI=original;}
});
