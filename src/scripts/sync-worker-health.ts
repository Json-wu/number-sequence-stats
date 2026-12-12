import {loadLocalEnv} from "./load-env";
import {getDb,closeMongoClient} from "../lib/mongodb";
async function main(){loadLocalEnv();try{const health=await (await getDb()).collection("draw_scheduler_health").findOne({},{sort:{heartbeatAt:-1}});process.exitCode=health?.heartbeatAt&&Date.now()-new Date(health.heartbeatAt).getTime()<60_000?0:1;}catch{process.exitCode=1;}finally{await closeMongoClient();}}
void main();
