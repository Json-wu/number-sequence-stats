import test from "node:test";
import assert from "node:assert/strict";
import type {GameName} from "../constants";
import type {PredictionGroup} from "../predictor";
import {DEFAULT_RULES,INITIAL_MULTIPLIERS,ENGINE_VERSION,scoreGroups} from "./engine";
import type {Snapshot} from "./store";
import {CELEBRATION_TTL_MS,celebrationFeed,clampCelebrationPosition,snapshotCelebrations} from "./celebrations";
const group=(main:number[],special:number[]=[]):PredictionGroup=>({main,special,sum:0,span:0,oddEvenRatio:"",bigSmallRatio:""});
function saved(game:GameName="福采三弟",groups=[group([1,2,9])]):Snapshot{
 const actual={issue:"2026350",date:"2026-12-17",main:game==="福采三弟"?[1,2,3]:[1,2,3,4,5,6,7],special:game==="福采三弟"?[]:[8]};
 return {_id:`${game}:source`,gameType:game,sourceIssue:"source",sourceDate:"2026-12-16",revision:1,rules:DEFAULT_RULES,engine:ENGINE_VERSION,generatedAt:"2026-12-16T13:00:00Z",groups,baseline:groups,profiles:[],weights:INITIAL_MULTIPLIERS,settlement:{actual,model:scoreGroups(game,groups,actual),baseline:scoreGroups(game,groups,actual),verifiedBeforeDraw:true,settledAt:"2026-12-17T13:17:00Z"}};
}
const now=new Date("2026-12-17T14:00:00Z");
test("hit celebrations: strictly over 50 percent in the SAME saved combination, with positional and pool matching",()=>{
 const events=snapshotCelebrations(saved("福采三弟",[group([1,2,9]),group([3,2,1]),group([1,9,9])]),now);assert.equal(events.length,1);assert.equal(events[0].hits,2);assert.equal(events[0].total,3);assert.ok(Math.abs(events[0].rate-200/3)<1e-9);assert.deepEqual(events[0].mainMatches,[true,true,false]);assert.equal(events[0].rank,1);
 const exactlyHalf=saved("齐勒采",[group([1,2,3,4,9,10,11],[12]),group([1,2,3,9,10,11,12],[8])]);assert.equal(snapshotCelebrations(exactlyHalf,now).length,0);
 const combined=snapshotCelebrations(saved("齐勒采",[group([1,2,3,4,5,9,10],[8])]),now);assert.equal(combined[0].hits,6);assert.equal(combined[0].total,8);assert.equal(combined[0].rate,75);assert.deepEqual(combined[0].specialMatches,[true]);
});
test("hit celebrations: only confirmed early-saved, settled records qualify; malformed and future records stay hidden",()=>{
 const snapshot=saved();assert.equal(snapshotCelebrations({...snapshot,settlement:undefined},now).length,0);assert.equal(snapshotCelebrations({...snapshot,settlement:{...snapshot.settlement!,verifiedBeforeDraw:false}},now).length,0);
 assert.equal(snapshotCelebrations({...snapshot,generatedAt:"2026-12-17T01:00:00Z"},now).length,0);assert.equal(snapshotCelebrations({...snapshot,generatedAt:"invalid"},now).length,0);assert.equal(snapshotCelebrations({...snapshot,groups:[group([1,2])]},now).length,0);
 assert.equal(snapshotCelebrations(snapshot,new Date("2026-12-17T13:14:59Z")).length,0);
});
test("hit celebrations: expires exactly 72 hours from official draw time and late settlement cannot restart the window",()=>{
 const snapshot=saved(),drawTime=Date.parse("2026-12-17T13:15:00Z");assert.equal(snapshotCelebrations(snapshot,new Date(drawTime+CELEBRATION_TTL_MS-1)).length,1);assert.equal(snapshotCelebrations(snapshot,new Date(drawTime+CELEBRATION_TTL_MS)).length,0);
 const delayed={...snapshot,settlement:{...snapshot.settlement!,settledAt:"2026-12-21T13:15:00Z"}};assert.equal(snapshotCelebrations(delayed,new Date("2026-12-21T14:00:00Z")).length,0);
});
test("hit celebrations: a bounded, stable recent feed and viewport-clamped dragging",()=>{
 const events=celebrationFeed(Array.from({length:30},(_,i)=>({...saved(),_id:`saved-${i}`})),now).events;assert.equal(events.length,24);assert.equal(new Set(events.map(event=>event.id)).size,24);assert.equal(events[0].expiresAt,"2026-12-20T13:15:00.000Z");
 assert.deepEqual(clampCelebrationPosition({x:1000,y:-100},{width:390,height:844},{width:284,height:260}),{x:92,y:14});assert.deepEqual(clampCelebrationPosition({x:40,y:1000},{width:390,height:844},{width:284,height:260}),{x:40,y:570});
});
