import type {MongoClient} from "mongodb";
import {getMongoClient} from "../mongodb";
import {GAME_CODES} from "../constants";
import {chinaDate} from "../draw-schedule";
import {CELEBRATION_TTL_MS,celebrationFeed,type CelebrationFeed} from "./celebrations";
import type {Snapshot} from "./store";
const caches=new WeakMap<MongoClient,{until:number;value?:CelebrationFeed;pending?:Promise<CelebrationFeed>}>();
export async function getCelebrations(fresh=false):Promise<CelebrationFeed>{
 const client=await getMongoClient();let entry=caches.get(client);if(!entry){entry={until:0};caches.set(client,entry);}
 if(!fresh&&entry.value&&entry.until>Date.now())return entry.value;if(entry.pending)return entry.pending;
 const current=entry;
 current.pending=(async()=>{
  const now=new Date(),oldest=chinaDate(new Date(now.getTime()-CELEBRATION_TTL_MS));
  const snapshots=await client.db().collection<Snapshot>("model_predictions").find({gameType:{$in:Object.values(GAME_CODES)},"settlement.verifiedBeforeDraw":true,"settlement.actual.date":{$gte:oldest,$lte:chinaDate(now)},"groups.0":{$exists:true}},{projection:{gameType:1,groups:1,generatedAt:1,settlement:1}}).toArray();
  const value=celebrationFeed(snapshots,now);current.value=value;current.until=Date.now()+15_000;return value;
 })().finally(()=>{current.pending=undefined;});
 return current.pending;
}
