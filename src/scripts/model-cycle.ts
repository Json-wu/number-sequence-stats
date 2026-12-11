import { GAME_CODES } from "../lib/constants";
import { closeMongoClient } from "../lib/mongodb";
import { runModelCycle } from "../lib/model/store";
import { loadLocalEnv } from "./load-env";
async function main(){
  loadLocalEnv();
  try{for(const game of Object.values(GAME_CODES)){
    const result=await runModelCycle(game);
    console.log(`[${game}] 核验 ${result.settled} 期 · ${result.created?"已保存下一期候选":result.reason??"已存在"}`);
  }}catch(error){console.error(error instanceof Error?error.message:"模型任务失败");process.exitCode=1;}
  finally{await closeMongoClient();}
}
void main();
