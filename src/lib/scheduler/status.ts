import {GAME_CODES,GAME_LABELS} from "../constants";
import {getDb} from "../mongodb";
import {DRAW_TIMES,nextScheduledDraw,parseClosedDates,scheduleLabel} from "../draw-schedule";
import type {SchedulerState} from "./store";
import type {DrawJob} from "./jobs";
export async function schedulerStatus(){
 const now=new Date(),db=await getDb(),extraClosed=parseClosedDates(process.env.DRAW_EXTRA_CLOSED_DATES);
 const health=await db.collection("draw_scheduler_health").findOne({},{sort:{heartbeatAt:-1}});
 const online=!!health?.heartbeatAt&&now.getTime()-new Date(health.heartbeatAt).getTime()<60_000;
 const games=await Promise.all(Object.values(GAME_CODES).map(async game=>{
  const [pending,last,state]=await Promise.all([
   db.collection<DrawJob>("draw_sync_jobs").findOne({gameType:game,status:{$nin:["complete","cancelled"]}},{sort:{targetDate:1}}),
   db.collection<DrawJob>("draw_sync_jobs").findOne({gameType:game,status:"complete"},{sort:{targetDate:-1}}),
   db.collection<SchedulerState>("draw_scheduler_states").findOne({_id:game}),
  ]);
  return {game,name:GAME_LABELS[game],time:DRAW_TIMES[game],schedule:scheduleLabel(game),next:nextScheduledDraw(game,now,extraClosed),pending:pending?{date:pending.targetDate,status:pending.status,attempts:pending.attempts,nextAttemptAt:pending.nextAttemptAt.toISOString(),lastError:pending.lastError??null}:null,lastCompleted:last?{date:last.targetDate,issue:last.actualIssue,at:last.completedAt?.toISOString()}:null,error:state?.lastError??null};
 }));
 return {online,heartbeatAt:health?.heartbeatAt?new Date(health.heartbeatAt).toISOString():null,timezone:"Asia/Shanghai",retrySeconds:60,firstFetchDelaySeconds:60,calendarThroughYear:2027,calendarWarning:now.getUTCFullYear()>2027?"需按官方公告更新年度休市日历":null,games};
}
