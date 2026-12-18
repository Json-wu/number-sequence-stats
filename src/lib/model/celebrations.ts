import {GAME_CONFIG,type GameName} from "../constants";
import {drawAt} from "../draw-schedule";
import {matchGroup} from "./engine";
import type {Snapshot} from "./store";
export const CELEBRATION_TTL_MS=3*24*60*60*1000;
export type HitCelebration={id:string;game:GameName;issue:string;date:string;rank:number;main:number[];special:number[];mainMatches:boolean[];specialMatches:boolean[];hits:number;total:number;rate:number;drawAt:string;expiresAt:string};
export type CelebrationFeed={events:HitCelebration[];generatedAt:string};
export function snapshotCelebrations(snapshot:Snapshot,now=new Date()):HitCelebration[]{
 const settlement=snapshot.settlement;if(!settlement?.verifiedBeforeDraw)return [];
 const actual=settlement.actual,drawTime=drawAt(snapshot.gameType,actual.date).getTime(),expiresAt=drawTime+CELEBRATION_TTL_MS;
 const midnight=Date.parse(`${actual.date}T00:00:00+08:00`),savedAt=Date.parse(snapshot.generatedAt),settledAt=Date.parse(settlement.settledAt);
 if(!Number.isFinite(drawTime)||drawTime>now.getTime()||expiresAt<=now.getTime()||!Number.isFinite(savedAt)||savedAt>=midnight||!Number.isFinite(settledAt)||settledAt>now.getTime())return [];
 const rule=GAME_CONFIG[snapshot.gameType];if(actual.main.length!==rule.mainCount||actual.special.length!==rule.specialCount)return [];
 return snapshot.groups.flatMap((group,index)=>{
  if(group.main.length!==rule.mainCount||group.special.length!==rule.specialCount)return [];
  const match=matchGroup(snapshot.gameType,group,actual),hits=match.mainHits+match.specialHits,total=group.main.length+group.special.length;
  if(!total||hits/total<=0.5)return [];
  return [{id:`${snapshot._id}:${index}`,game:snapshot.gameType,issue:actual.issue,date:actual.date,rank:index+1,main:group.main,special:group.special,mainMatches:match.main,specialMatches:match.special,hits,total,rate:100*hits/total,drawAt:new Date(drawTime).toISOString(),expiresAt:new Date(expiresAt).toISOString()}];
 });
}
export function celebrationFeed(snapshots:Snapshot[],now=new Date()):CelebrationFeed{
 return {events:snapshots.flatMap(snapshot=>snapshotCelebrations(snapshot,now)).sort((a,b)=>b.drawAt.localeCompare(a.drawAt)||b.rate-a.rate||a.id.localeCompare(b.id)).slice(0,24),generatedAt:now.toISOString()};
}
export type FloatingPoint={x:number;y:number};
export function clampCelebrationPosition(position:FloatingPoint,viewport:{width:number;height:number},box:{width:number;height:number}):FloatingPoint{
 return {x:Math.max(14,Math.min(position.x,Math.max(14,viewport.width-box.width-14))),y:Math.max(14,Math.min(position.y,Math.max(14,viewport.height-box.height-14)))};
}
