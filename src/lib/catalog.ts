import "server-only";
import { GAME_CODES, type GameName } from "./constants";
import { getDb } from "./mongodb";
import type { HistoryDraw } from "./predictor";
import type { PredictionGroup } from "./predictor";
import type { Snapshot } from "./model/store";
export type CatalogPrediction={sourceIssue:string;generatedAt:string;revision:number;groups:PredictionGroup[];totalGroups:number};
export type CatalogEntry={name:GameName;total:number;latest:HistoryDraw|null;prediction:CatalogPrediction|null};
export async function getCatalog(){
  try{
    const db=await getDb();
    const rows=await db.collection("draw_results").aggregate<{_id:GameName;total:number;latest:HistoryDraw}>([{$sort:{gameType:1,issue:-1}},{$group:{_id:"$gameType",total:{$sum:1},latest:{$first:{issue:"$issue",date:"$date",main:"$main",special:"$special"}}}}]).toArray();
    const ids=rows.map(row=>`${row._id}:${row.latest.issue}`);
    const predictions=ids.length?await db.collection<Snapshot>("model_predictions").find({_id:{$in:ids},settlement:{$exists:false},"groups.0":{$exists:true}},{projection:{_id:0,gameType:1,sourceIssue:1,generatedAt:1,revision:1,groups:1}}).toArray():[];
    const games:CatalogEntry[]=Object.values(GAME_CODES).map(name=>{
      const row=rows.find(r=>r._id===name),saved=predictions.find(p=>p.gameType===name&&p.sourceIssue===row?.latest.issue);
      return {name,total:row?.total??0,latest:row?.latest??null,prediction:saved?{sourceIssue:saved.sourceIssue,generatedAt:saved.generatedAt,revision:saved.revision,groups:saved.groups.slice(0,10),totalGroups:saved.groups.length}:null};
    });
    const verified=await db.collection("model_predictions").countDocuments({"settlement.verifiedBeforeDraw":true});
    return {available:true,games,verified};
  }catch{return {available:false,games:Object.values(GAME_CODES).map(name=>({name,total:0,latest:null,prediction:null})) as CatalogEntry[],verified:0};}
}
