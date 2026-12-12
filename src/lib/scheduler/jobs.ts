import type {GameName} from "../constants";
import type {DrawRecord} from "../../scripts/sources/types";
import {RETRY_MS} from "../draw-schedule";
export type DrawJob={_id:string;gameType:GameName;targetDate:string;scheduledAt:Date;nextAttemptAt:Date;attempts:number;status:"waiting"|"processing"|"complete"|"cancelled";updatedAt:Date;lastError?:string|null;completedAt?:Date;actualIssue?:string};
export type CycleResult={settled:number;created:boolean;reason?:string};
export type JobDependencies={
 now:()=>Date;
 findDraw:(game:GameName,date:string)=>Promise<DrawRecord|null>;
 fetchDraw:(game:GameName,date:string)=>Promise<DrawRecord|null>;
 persist:(draw:DrawRecord)=>Promise<void>;
 invalidate:(game:GameName)=>Promise<void>;
 cycle:(game:GameName)=>Promise<CycleResult>;
};
export type JobOutcome={complete:boolean;nextAttemptAt:Date;actualIssue?:string;cycle?:CycleResult;error:string|null};
/** Finish the chain before marking complete. Retries reuse a persisted draw and an idempotent model cycle. */
export async function executeDrawJob(job:DrawJob,deps:JobDependencies):Promise<JobOutcome>{
 try{
  let draw=await deps.findDraw(job.gameType,job.targetDate);
  if(!draw){
   draw=await deps.fetchDraw(job.gameType,job.targetDate);
   if(!draw)return {complete:false,nextAttemptAt:new Date(deps.now().getTime()+RETRY_MS),error:"尚未取得目标开奖日期的有效号码，1 分钟后重试"};
   if(draw.gameType!==job.gameType||draw.date!==job.targetDate)throw new Error("返回的开奖日期与目标不一致");
   await deps.persist(draw);
  }
  try{await deps.invalidate(job.gameType);}catch{/* Cache failure does not block feedback. */}
  const cycle=await deps.cycle(job.gameType);
  if(cycle.reason==="历史不足 30 期")throw new Error("历史不足 30 期，等待自动历史初始化完成");
  return {complete:true,nextAttemptAt:deps.now(),actualIssue:draw.issue,cycle,error:null};
 }catch{
  return {complete:false,nextAttemptAt:new Date(deps.now().getTime()+RETRY_MS),error:"采集、入库或模型更新失败，1 分钟后从已完成步骤继续"};
 }
}
