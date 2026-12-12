import {loadLocalEnv} from "./load-env";
import {closeMongoClient} from "../lib/mongodb";
import {closeRedis} from "../lib/redis";
import {initialiseScheduler,newWorkerOwner,scheduledGames,tickGame,schedulerHeartbeat} from "../lib/scheduler/store";
import {parseClosedDates} from "../lib/draw-schedule";
const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
async function main(){
 loadLocalEnv();parseClosedDates(process.env.DRAW_EXTRA_CLOSED_DATES);
 let stopping=false;process.on("SIGTERM",()=>{stopping=true;});process.on("SIGINT",()=>{stopping=true;});
 const owner=newWorkerOwner();
 try{
  await initialiseScheduler();
  console.log("开奖自动调度已启动：Asia/Shanghai，开奖后 1 分钟开始，未取得目标结果每 1 分钟重试。");
  await schedulerHeartbeat(owner);
  const heartbeat=setInterval(()=>{void schedulerHeartbeat(owner).catch(()=>{});},15_000);
  try{
   await Promise.all(scheduledGames.map(async game=>{
    while(!stopping){
     let waitMs=60_000;
     try{waitMs=(await tickGame(game,owner)).waitMs;}catch{console.error(`[${game}] 自动同步暂时失败，1 分钟后恢复`);}
     if(!stopping)await sleep(waitMs);
    }
   }));
  }finally{clearInterval(heartbeat);}
 }finally{await Promise.allSettled([closeMongoClient(),closeRedis()]);}
}
void main().catch(()=>{console.error("自动调度启动失败，等待容器重启");process.exitCode=1;});
