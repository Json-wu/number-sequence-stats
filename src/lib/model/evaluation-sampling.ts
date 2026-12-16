import {GAME_CONFIG,type GameName} from "../constants";
import {bigSmallThreshold,oddEvenRatio,sizeRatio,sumNumbers} from "../format";
import type {PredictionGroup} from "../predictor";
import {seededRandom,type PoolProfile} from "./engine";
import {MARGINAL_SAMPLES} from "./evaluation-types";

// CDF sampling with rejection is the same weighted-without-replacement law as
// renormalizing after every draw, without allocating a new array for each ball.
export function sampleGroups(game:GameName,profiles:PoolProfile[],count:number,seed:string,blend=0,unique=true):PredictionGroup[]{
 const rule=GAME_CONFIG[game],random=seededRandom(seed),seen=new Set<string>(),groups:PredictionGroup[]=[];
 const cdfs=profiles.map(p=>{let sum=0;return p.probabilities.map(v=>sum+=v);});
 function pick(index:number,excluded:Set<number>,uniform:boolean){
  const p=profiles[index],cdf=cdfs[index],size=p.max-p.min+1;
  for(let attempt=0;attempt<1000;attempt++){
   let n:number;
   if(uniform)n=p.min+Math.floor(random()*size);
   else{const ticket=random()*cdf.at(-1)!;let lo=0,hi=size-1;while(lo<hi){const mid=(lo+hi)>>>1;if(ticket<cdf[mid])hi=mid;else lo=mid+1;}n=p.min+lo;}
   if(!excluded.has(n))return n;
  }
  const available=p.probabilities.map((v,i)=>({n:p.min+i,p:uniform?1:v})).filter(v=>!excluded.has(v.n));let ticket=random()*available.reduce((s,v)=>s+v.p,0);for(const v of available){ticket-=v.p;if(ticket<=0)return v.n;}return available.at(-1)!.n;
 }
 const specialIndex=profiles.findIndex(p=>p.special);
 for(let attempt=0;groups.length<count&&attempt<count*10000;attempt++){
  const uniform=blend>=1||(blend>0&&random()<blend),main:number[]=[],special:number[]=[];
  for(let i=0;i<rule.mainCount;i++)main.push(pick(rule.ordered?i:0,new Set(rule.ordered?[]:main),uniform));
  if(!rule.ordered)main.sort((a,b)=>a-b);
  for(let i=0;i<rule.specialCount;i++)special.push(pick(specialIndex,new Set([...special,...(game==="齐勒采"?main:[])]),uniform));
  special.sort((a,b)=>a-b);const key=`${main.join(",")}|${special.join(",")}`;if(unique&&seen.has(key))continue;seen.add(key);
  groups.push({main,special,sum:sumNumbers(main),span:Math.max(...main)-Math.min(...main),oddEvenRatio:oddEvenRatio(main),bigSmallRatio:sizeRatio(main,bigSmallThreshold(rule.mainMin,rule.mainMax))});
 }
 if(groups.length!==count)throw new Error("评估候选数量不足");return groups;
}
export function uniformMarginals(game:GameName,profiles:PoolProfile[]){
 const r=GAME_CONFIG[game];return profiles.map(p=>p.probabilities.map(()=>((p.special?r.specialCount:r.ordered?1:r.mainCount)/(p.max-p.min+1))));
}
export function estimateMarginals(game:GameName,profiles:PoolProfile[],seed:string){
 const r=GAME_CONFIG[game];if(r.ordered)return profiles.map(p=>p.special?p.probabilities.map(v=>v*r.specialCount):[...p.probabilities]);
 const counts=profiles.map(p=>p.probabilities.map(()=>0));
 for(const group of sampleGroups(game,profiles,MARGINAL_SAMPLES,seed,0,false))profiles.forEach((p,index)=>{for(const n of p.special?group.special:group.main)counts[index][n-p.min]++;});
 return counts.map(row=>row.map(n=>(n+0.5)/(MARGINAL_SAMPLES+1)));
}
export function blendMarginals(raw:number[][],uniform:number[][],alpha:number){return raw.map((row,i)=>row.map((p,j)=>alpha*p+(1-alpha)*uniform[i][j]));}
