import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {getDb,closeMongoClient} from "../mongodb";
import {DEFAULT_RULES,INITIAL_MULTIPLIERS,ENGINE_VERSION,scoreGroups} from "./engine";
import {getVerificationHistory,type Snapshot} from "./store";
import {getAllGameHitRates} from "./overview-hit-rates-store";
import type {GameName} from "../constants";
import type {HistoryDraw,PredictionGroup} from "../predictor";
const group=(main:number[],special:number[]=[]):PredictionGroup=>({main,special,sum:0,span:0,oddEvenRatio:"",bigSmallRatio:""});
function snapshot(index:number,game:GameName="福采三弟"):Snapshot{
 const actual:HistoryDraw={issue:String(2026000+index),date:new Date(Date.UTC(2026,0,index+1)).toISOString().slice(0,10),main:game==="福采三弟"?[1,2,1]:[1,2,3,4,5,6],special:game==="福采三弟"?[]:[8]};
 const groups=game==="福采三弟"?Array.from({length:1+index%3},(_,i)=>i%2?group([0,0,0]):group([1,2,1])):[group([1,2,3,4,5,6],[8])];
 const baseline=game==="福采三弟"?[group([0,0,0])]:[group([3,4,5,6,7,8],[7])];
 return {_id:`${game}:${index}`,gameType:game,sourceIssue:String(2025999+index),sourceDate:actual.date,revision:1,rules:DEFAULT_RULES,engine:ENGINE_VERSION,generatedAt:"2025-12-31T00:00:00Z",groups,baseline,profiles:[],weights:INITIAL_MULTIPLIERS,settlement:{actual,model:scoreGroups(game,groups,actual),baseline:scoreGroups(game,baseline,actual),verifiedBeforeDraw:index%2===0,settledAt:new Date().toISOString()}};
}
test("homepage Mongo hit curves: one source, all records, cached/coalesced reads and forced refresh",{skip:process.env.MODEL_INTEGRATION_TEST!=="1"},async()=>{
 const original=process.env.MONGODB_URI,uri=new URL(original??"mongodb://127.0.0.1:27017/"),database=`sequence_all_hit_test_${randomUUID().replaceAll("-","")}`;uri.pathname=`/${database}`;process.env.MONGODB_URI=uri.toString();let db:Awaited<ReturnType<typeof getDb>>|undefined;
 try{
  db=await getDb();assert.equal(db.databaseName,database);const saved=db.collection<Snapshot>("model_predictions");
  await saved.insertMany([...Array.from({length:12},(_,i)=>snapshot(i)),snapshot(1,"霜色球")]);
  const pending=snapshot(99);delete pending.settlement;await saved.insertOne(pending);
  await saved.insertOne({...snapshot(100),gameType:"unknown" as GameName});await db.collection("model_evaluation_predictions").insertOne({gameType:"福采三弟",groups:snapshot(1).groups,settlement:snapshot(1).settlement});
  const [result,coalesced]=await Promise.all([getAllGameHitRates(),getAllGameHitRates()]);assert.equal(result,coalesced);assert.equal(result.games.length,8);
  for(const game of ["福采三弟","霜色球"] as const){const series=result.games.find(series=>series.game===game)!,reference=await getVerificationHistory(game,1);assert.deepEqual(series.all.summary,reference.summary.all);assert.deepEqual(series.verified.summary,reference.summary.verified);assert.equal(series.all.curve.length,reference.total);assert.equal(series.all.curve.at(-1)!.cumulativeMainRate,100*reference.summary.all.mainHits/reference.summary.all.mainSlots);}
  assert.equal(result.games.find(series=>series.game==="福采三弟")!.all.summary.periods,12);assert.equal(result.games.find(series=>series.game==="齐星采")!.all.curve.length,0);assert.equal(result.asOf,"2026-01-12");
  assert.equal(JSON.stringify(result).includes('"profiles"'),false);assert.equal(JSON.stringify(result).includes('"weights"'),false);
  await saved.insertOne(snapshot(12));assert.equal((await getAllGameHitRates()).games[2].all.summary.periods,12);const fresh=await getAllGameHitRates(true);assert.equal(fresh.games[2].all.summary.periods,13);assert.equal(fresh.asOf,"2026-01-13");
 }finally{if(db?.databaseName===database)await db.dropDatabase();await closeMongoClient();if(original===undefined)delete process.env.MONGODB_URI;else process.env.MONGODB_URI=original;}
});
