import {randomUUID} from "node:crypto";
import {GAME_CODES,type GameName} from "../constants";
import {getDb} from "../mongodb";
import {chinaDate,firstFetchAt,isDrawDate,shiftDate,drawAt,parseClosedDates} from "../draw-schedule";
import {executeDrawJob,type DrawJob,type JobDependencies} from "./jobs";
import {fetchTargetDraw} from "./fetch-target";
import {upsertDraws} from "../../scripts/upsert-draws";
import type {DrawDocument,DrawRecord} from "../../scripts/sources/types";
import {invalidateGameCache} from "../cache-invalidation";
import {runModelCycle} from "../model/store";
import {fetchGame} from "../../scripts/fetch-history";

export type SchedulerState={_id:string;calendarThrough?:string;leaseOwner?:string|null;leaseUntil?:Date;heartbeatAt?:Date;initialised?:boolean;lastError?:string|null};
export const LEASE_MS=180_000;
export async function initialiseScheduler(){
 const db=await getDb();
 await Promise.all([
  db.collection("draw_results").createIndex({gameType:1,issue:1},{unique:true}),
  db.collection("draw_results").createIndex({gameType:1,date:1}),
  db.collection("draw_sync_jobs").createIndex({gameType:1,status:1,targetDate:1}),
 ]);
}
export const defaultDependencies:JobDependencies={
 now:()=>new Date(),
 findDraw:async(game,date)=>(await getDb()).collection<DrawDocument>("draw_results").findOne({gameType:game,date}),
 fetchDraw:fetchTargetDraw,
 persist:async(draw)=>{await upsertDraws((await getDb()).collection<DrawDocument>("draw_results"),[draw]);},
 invalidate:invalidateGameCache,
 cycle:runModelCycle,
};
export async function ensureHistoryAndPrediction(game:GameName,now:Date){
 const db=await getDb(),collection=db.collection<DrawDocument>("draw_results");
 if(await collection.countDocuments({gameType:game},{limit:30})<30){
  const rows=await fetchGame(game,{latestOnly:false,timeoutMs:20_000});
  const today=chinaDate(now);
  const ready=rows.filter(d=>d.date<today||(d.date===today&&now>=drawAt(game,today)));
  await upsertDraws(collection,ready);
  try{await invalidateGameCache(game);}catch{}
 }
 const result=await runModelCycle(game);
 if(result.reason==="历史不足 30 期")throw new Error("历史初始化不足 30 期");
}
export async function tickGame(game:GameName,owner:string,options:{deps?:JobDependencies;now?:Date;extraClosed?:string[];bootstrap?:(game:GameName,now:Date)=>Promise<void>}={}){
 const deps=options.deps??defaultDependencies,now=options.now??deps.now(),db=await getDb();
 const states=db.collection<SchedulerState>("draw_scheduler_states"),jobs=db.collection<DrawJob>("draw_sync_jobs");
 await states.updateOne({_id:game},{$setOnInsert:{_id:game}},{upsert:true});
 const state=await states.findOneAndUpdate({_id:game,$or:[{leaseUntil:{$lte:now}},{leaseUntil:{$exists:false}}]},{$set:{leaseOwner:owner,leaseUntil:new Date(now.getTime()+LEASE_MS),heartbeatAt:now}},{returnDocument:"after"});
 if(!state)return {claimed:false,waitMs:5000};
 let lostLease=false;
 const heartbeat=setInterval(()=>{void states.updateOne({_id:game,leaseOwner:owner},{$set:{leaseUntil:new Date(Date.now()+LEASE_MS),heartbeatAt:new Date()}}).then(r=>{if(!r.matchedCount)lostLease=true;}).catch(()=>{lostLease=true;});},30_000);
 try{
  if(!state.initialised){
   await (options.bootstrap??ensureHistoryAndPrediction)(game,now);
   await states.updateOne({_id:game,leaseOwner:owner},{$set:{initialised:true}});
  }
  const extraClosed=options.extraClosed??parseClosedDates(process.env.DRAW_EXTRA_CLOSED_DATES),today=chinaDate(now);
  let through=state.calendarThrough;
  if(!through){const latest=await db.collection<DrawRecord>("draw_results").findOne({gameType:game},{sort:{date:-1}});through=latest?.date??shiftDate(today,-1);}
  // Scan old gaps in bounded batches; never advance the cursor past dates we did not inspect.
  let cursor=through;
  for(let i=0;i<366&&cursor<today;i++){
   cursor=shiftDate(cursor,1);
   if(isDrawDate(game,cursor,extraClosed)){
    const id=`${game}:${cursor}`;
    await jobs.updateOne({_id:id},{$setOnInsert:{_id:id,gameType:game,targetDate:cursor,scheduledAt:drawAt(game,cursor),nextAttemptAt:firstFetchAt(game,cursor),status:"waiting",attempts:0,updatedAt:now}},{upsert:true});
   }
  }
  if(lostLease)throw new Error("调度租约失效");
  await states.updateOne({_id:game,leaseOwner:owner},{$set:{calendarThrough:cursor}});
  // Keep each game's missing dates chronological so a later draw cannot settle
  // a forecast before an earlier missing draw has been imported.
  const job=await jobs.findOne({gameType:game,status:{$nin:["complete","cancelled"]}},{sort:{targetDate:1}});
  if(!job||job.nextAttemptAt>now)return {claimed:true,processed:false,waitMs:job?Math.max(1000,Math.min(30_000,job.nextAttemptAt.getTime()-now.getTime())):30_000};
  if(!isDrawDate(game,job.targetDate,extraClosed)){
   await jobs.updateOne({_id:job._id},{$set:{status:"cancelled",updatedAt:now,lastError:"按休市日历取消"}});
   return {claimed:true,processed:false,waitMs:1000};
  }
  await jobs.updateOne({_id:job._id},{$set:{status:"processing",updatedAt:now},$inc:{attempts:1}});
  const result=await executeDrawJob(job,deps);
  if(lostLease)throw new Error("调度租约失效，等待下轮幂等恢复");
  await jobs.updateOne({_id:job._id},{$set:{status:result.complete?"complete":"waiting",nextAttemptAt:result.nextAttemptAt,updatedAt:deps.now(),lastError:result.error,...(result.complete?{completedAt:deps.now(),actualIssue:result.actualIssue}:{})}});
  await states.updateOne({_id:game,leaseOwner:owner},{$set:{lastError:result.error}});
  if(result.complete)console.log(`[${game}] ${job.targetDate} 已入库 ${result.actualIssue}，核验 ${result.cycle?.settled} 期，下一期预测已就绪`);
  return {claimed:true,processed:true,result,waitMs:result.complete?1000:30_000};
 }catch{
  await states.updateOne({_id:game,leaseOwner:owner},{$set:{lastError:"调度或历史初始化失败，下轮重试"}});
  throw new Error(`[${game}] 调度失败`);
 }finally{clearInterval(heartbeat);await states.updateOne({_id:game,leaseOwner:owner},{$set:{leaseOwner:null,leaseUntil:new Date(0)}});}
}
export async function schedulerHeartbeat(owner:string){
 await (await getDb()).collection<{_id:string;heartbeatAt:Date}>("draw_scheduler_health").updateOne({_id:owner},{$set:{heartbeatAt:new Date()}},{upsert:true});
}
export function newWorkerOwner(){return randomUUID();}
export const scheduledGames=Object.values(GAME_CODES);
