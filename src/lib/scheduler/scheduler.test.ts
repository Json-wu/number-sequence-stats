import test from "node:test";
import assert from "node:assert/strict";
import {firstFetchAt,chinaDate,isDrawDate,nextScheduledDraw,parseClosedDates,RETRY_MS} from "../draw-schedule";
import {fetchTargetFromProviders} from "./fetch-target";
import {executeDrawJob,type DrawJob,type JobDependencies} from "./jobs";
test("official schedules use Shanghai time, separate first polls, weekdays and holiday closures",()=>{
 assert.equal(chinaDate(new Date("2026-12-11T16:01:00Z")),"2026-12-12");
 assert.equal(firstFetchAt("福采三弟","2026-12-12").toISOString(),"2026-12-12T13:16:00.000Z");
 assert.equal(firstFetchAt("大勒头","2026-12-12").toISOString(),"2026-12-12T13:26:00.000Z");
 assert.equal(firstFetchAt("块勒八","2026-12-12").toISOString(),"2026-12-12T13:31:00.000Z");
 assert.equal(isDrawDate("霜色球","2026-12-12"),false);assert.equal(isDrawDate("齐星采","2026-12-13"),true);
 for(const d of ["2026-02-14","2026-02-23","2026-10-04","2027-02-04","2027-02-13","2027-10-04"])assert.equal(isDrawDate("福采三弟",d),false);
 assert.equal(nextScheduledDraw("福采三弟",new Date("2027-02-03T22:00:00+08:00"))?.date,"2027-02-14");
 assert.equal(isDrawDate("福采三弟","2026-12-12",["2026-12-12"]),false);
 assert.throws(()=>parseClosedDates("2027-02-30"));
});
test("stale success responses fall through to the next source; wrong dates and invalid numbers never complete",async()=>{
 const row={gameType:"福采三弟" as const,issue:"2026331",date:"2026-12-11",main:[1,2,3],special:[]};let fallback=0;
 assert.equal(await fetchTargetFromProviders("福采三弟","2026-12-12",[{name:"stale",fetch:async()=>[row]},{name:"invalid",fetch:async()=>[{...row,date:"2026-12-12",main:[99,1,2]}]}]),null);
 const found=await fetchTargetFromProviders("福采三弟","2026-12-12",[{name:"stale",fetch:async()=>[row]},{name:"fresh",fetch:async()=>{fallback++;return [{...row,date:"2026-12-12",issue:"2026332"}];}}]);
 assert.equal(fallback,1);assert.equal(found?.issue,"2026332");assert.equal(found?.source,"fresh");
});
test("retry is one minute after attempt completion; model failure retries persisted draw without refetch",async()=>{
 let now=new Date("2026-12-12T13:16:00Z"),stored=false,fetches=0,cycles=0;
 const draw={gameType:"福采三弟" as const,issue:"2026332",date:"2026-12-12",main:[1,2,3],special:[]};
 const job:DrawJob={_id:"test",gameType:"福采三弟",targetDate:draw.date,scheduledAt:now,nextAttemptAt:now,attempts:0,status:"waiting",updatedAt:now};
 const deps:JobDependencies={now:()=>now,findDraw:async()=>stored?draw:null,fetchDraw:async()=>{fetches++;now=new Date(now.getTime()+10_000);return fetches===1?null:draw;},persist:async()=>{stored=true;},invalidate:async()=>{throw new Error("redis unavailable");},cycle:async()=>{if(++cycles===1)throw new Error("model interrupted");return {settled:1,created:true};}};
 const miss=await executeDrawJob(job,deps);assert.equal(miss.complete,false);assert.equal(miss.nextAttemptAt.getTime()-now.getTime(),RETRY_MS);
 now=miss.nextAttemptAt;const failure=await executeDrawJob(job,deps);assert.equal(stored,true);assert.equal(failure.complete,false);assert.equal(fetches,2);
 now=failure.nextAttemptAt;const done=await executeDrawJob(job,deps);assert.equal(done.complete,true);assert.equal(fetches,2);assert.equal(done.actualIssue,draw.issue);
});
