import type {GameName} from "../constants";
import {fetchPrimary} from "../../scripts/fetch-history";
import {fetchPublicText} from "../../scripts/sources/public-text";
import {fetchThirdParty,isThirdPartyConfigured} from "../../scripts/sources/third-party";
import {normalizeDraw} from "../../scripts/sources/normalize";
import type {DrawRecord} from "../../scripts/sources/types";

export type DrawProvider={name:string;fetch:()=>Promise<DrawRecord[]>};
/** A successful HTTP response containing an old draw is still a miss. Try the next source. */
export async function fetchTargetFromProviders(game:GameName,date:string,providers:DrawProvider[]):Promise<DrawRecord|null>{
 for(const provider of providers){
  try{
   const rows=await provider.fetch();
   for(const row of rows){
    if(row.gameType!==game||row.date!==date)continue;
    const draw=normalizeDraw(game,row.issue,row.date,row.main,row.special);
    if(draw)return {...draw,source:row.source??provider.name};
   }
  }catch{/* The durable job records a generic miss and retries after one minute. */}
 }
 return null;
}
export async function fetchTargetDraw(game:GameName,date:string):Promise<DrawRecord|null>{
 const options={timeoutMs:20_000};
 return fetchTargetFromProviders(game,date,[
  {name:"primary",fetch:()=>fetchPrimary(game,{...options,latestOnly:true})},
  // Full public text retains missed dates even if the latest issue has advanced.
  {name:"17500-public-text",fetch:()=>fetchPublicText(game,{...options,latestOnly:false})},
  ...(isThirdPartyConfigured()?[{name:"third-party",fetch:()=>fetchThirdParty(game,{...options,latestOnly:false})}]:[]),
 ]);
}
