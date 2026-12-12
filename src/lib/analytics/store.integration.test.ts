import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {getDb,closeMongoClient} from "../mongodb";
import {recordEvents,queryLogs} from "./store";
import type {ClientEvent} from "./types";
test("analytics Mongo: idempotence, retention, filtered totals and pagination",{skip:process.env.MODEL_INTEGRATION_TEST!=="1"},async()=>{
 const original=process.env.MONGODB_URI,originalRetention=process.env.ANALYTICS_RETENTION_DAYS,dbName=`sequence_analytics_test_${randomUUID().replaceAll("-","")}`;
 const uri=new URL(process.env.MONGODB_URI??"mongodb://127.0.0.1:27017/");uri.pathname=`/${dbName}`;process.env.MONGODB_URI=uri.toString();process.env.ANALYTICS_RETENTION_DAYS="30";
 let db:Awaited<ReturnType<typeof getDb>>|undefined;
 try{
  db=await getDb();assert.equal(db.databaseName,dbName);const now=new Date(),visitorId=randomUUID(),sessionId=randomUUID();
  const events:ClientEvent[]=Array.from({length:32},(_,i)=>({id:randomUUID(),visitorId,sessionId,type:i%2?"click":"page_view",path:"/霜色球",referrer:"",label:i%2?"看下期预测":"访问页面",target:"",occurredAt:now.toISOString(),viewport:"390x844",model:"Pixel 9"}));
  const headers=new Headers({"x-real-ip":"203.0.113.10","user-agent":"Mozilla/5.0 (Linux; Android 10; K) Chrome/120 Mobile Safari/537.36"});
  assert.equal(await recordEvents(events,headers,now),32);assert.equal(await recordEvents(events,headers,now),0);
  const first=await queryLogs({days:7,page:1},now),second=await queryLogs({days:7,page:2},now);assert.equal(first.total,32);assert.equal(first.records.length,25);assert.equal(second.records.length,7);assert.equal(new Set([...first.records,...second.records].map(r=>r._id)).size,32);assert.deepEqual(first.summary,{pageViews:16,clicks:16,visitors:1,ips:1});assert.deepEqual(first.summary,second.summary);assert.equal(first.actions[0].count,16);
  const row=first.records[0];assert.equal(row.ip,"203.0.113.10");assert.equal(row.device.model,"Pixel 9");assert.equal(new Date(row.expiresAt).getTime()-now.getTime(),30*86_400_000);
  assert.equal((await queryLogs({days:7,page:1,type:"click"},now)).total,16);assert.equal((await queryLogs({days:7,page:1,ip:"198.51.100.8"},now)).total,0);assert.equal((await queryLogs({days:7,page:1,path:".*"},now)).total,0);
  await recordEvents([{...events[0],id:randomUUID(),visitorId:randomUUID(),path:"/old"}],headers,new Date(now.getTime()-8*86_400_000));assert.equal((await queryLogs({days:7,page:1},now)).total,32);assert.equal((await queryLogs({days:30,page:1},now)).total,33);
  const indexes=await db.collection("site_events").indexes();assert.ok(indexes.some(index=>index.expireAfterSeconds===0&&index.key.expiresAt===1));
 }finally{if(db?.databaseName===dbName)await db.dropDatabase();await closeMongoClient();if(original===undefined)delete process.env.MONGODB_URI;else process.env.MONGODB_URI=original;if(originalRetention===undefined)delete process.env.ANALYTICS_RETENTION_DAYS;else process.env.ANALYTICS_RETENTION_DAYS=originalRetention;}
});
