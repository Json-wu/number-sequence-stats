import {GAME_CONFIG,type GameName} from "../../lib/constants";
import {normalizeDraw,dedupeByIssue,pickLatest} from "./normalize";
import {requestText} from "./http";
import type {DrawRecord,FetchOptions} from "./types";
const FILES:Record<GameName,string>={霜色球:"ssq",大勒头:"dlt",福采三弟:"3d",齐勒采:"7lc",块勒八:"kl8",排利三:"pl3",排利五:"pl5",齐星采:"7xc"};
/** Public download contract published at https://www.17500.cn/arts/detail-277064.html */
export function parsePublicText(game:GameName,text:string):DrawRecord[]{
 const rule=GAME_CONFIG[game],rows:DrawRecord[]=[];
 for(const line of text.split(/\r?\n/)){
  const parts=line.trim().split(/\s+/);if(parts.length<2+rule.mainCount+rule.specialCount)continue;
  if(!/^\d{5,7}$/.test(parts[0])||!/^\d{4}-\d{2}-\d{2}$/.test(parts[1]))continue;
  const tokens=parts.slice(2,2+rule.mainCount+rule.specialCount);
  if(!tokens.every(t=>/^\d{1,2}$/.test(t)))continue;
  const numbers=tokens.map(Number),record=normalizeDraw(game,parts[0],parts[1],numbers.slice(0,rule.mainCount),numbers.slice(rule.mainCount));
  if(record)rows.push({...record,source:"17500-public-text"});
 }
 return dedupeByIssue(rows).records;
}
export async function fetchPublicText(game:GameName,options:FetchOptions={}):Promise<DrawRecord[]>{
 const text=await requestText(`https://data.17500.cn/${FILES[game]}_asc.txt`,{"User-Agent":"SequenceLab/1.0 public-draw-research"},options.timeoutMs??30000);
 const rows=parsePublicText(game,text);if(!rows.length)throw new Error("公开历史文本未解析到有效记录");
 return options.latestOnly?pickLatest(rows):rows;
}
