import type {MongoClient} from "mongodb";
import {getMongoClient} from "../mongodb";
import {GAME_CODES} from "../constants";
import type {Snapshot} from "./store";
import {addSavedHitResult,createAllGameHitAccumulator,finishAllGameHitRates,type AllGameHitRates} from "./overview-hit-rates";
type Cache={value?:AllGameHitRates;until:number;pending?:Promise<AllGameHitRates>};
const caches=new WeakMap<MongoClient,Cache>();
export async function getAllGameHitRates(fresh=false):Promise<AllGameHitRates>{
 const client=await getMongoClient();let cache=caches.get(client);if(!cache){cache={until:0};caches.set(client,cache);}
 if(!fresh&&cache.value&&cache.until>Date.now())return cache.value;
 if(cache.pending)return cache.pending;
 const current=cache;
 current.pending=(async()=>{
  const accumulator=createAllGameHitAccumulator();
  // One streaming scan for all eight games. No profiles, model state, candidates
  // or administrator credentials are included in the response.
  const cursor=client.db().collection<Snapshot>("model_predictions").find({gameType:{$in:Object.values(GAME_CODES)},settlement:{$exists:true},"groups.0":{$exists:true}},{projection:{gameType:1,groups:1,sourceIssue:1,revision:1,generatedAt:1,settlement:1}}).sort({"settlement.actual.date":1,"settlement.actual.issue":1,_id:1});
  for await(const snapshot of cursor){
   const settlement=snapshot.settlement!;
   addSavedHitResult(accumulator,snapshot.gameType,{id:snapshot._id,actual:settlement.actual,groups:snapshot.groups,baselineAverage:settlement.baseline.avgMainHits,sourceIssue:snapshot.sourceIssue,revision:snapshot.revision,generatedAt:snapshot.generatedAt,verifiedBeforeDraw:settlement.verifiedBeforeDraw});
  }
  const value=finishAllGameHitRates(accumulator);current.value=value;current.until=Date.now()+15_000;return value;
 })().finally(()=>{current.pending=undefined;});
 return current.pending;
}
