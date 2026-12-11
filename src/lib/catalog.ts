import "server-only";
import { GAME_CODES, type GameName } from "./constants";
import { getDb } from "./mongodb";
import type { HistoryDraw } from "./predictor";
export type CatalogEntry={name:GameName;total:number;latest:HistoryDraw|null};
export async function getCatalog(){
  try{
    const db=await getDb();
    const rows=await db.collection("draw_results").aggregate<{_id:GameName;total:number;latest:HistoryDraw}>([{$sort:{gameType:1,issue:-1}},{$group:{_id:"$gameType",total:{$sum:1},latest:{$first:{issue:"$issue",date:"$date",main:"$main",special:"$special"}}}}]).toArray();
    const games:CatalogEntry[]=Object.values(GAME_CODES).map(name=>({name,total:rows.find(r=>r._id===name)?.total??0,latest:rows.find(r=>r._id===name)?.latest??null}));
    const verified=await db.collection("model_predictions").countDocuments({"settlement.verifiedBeforeDraw":true});
    return {available:true,games,verified};
  }catch{return {available:false,games:Object.values(GAME_CODES).map(name=>({name,total:0,latest:null})) as CatalogEntry[],verified:0};}
}
