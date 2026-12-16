import { GAME_CONFIG, type GameName } from "../constants";
import { oddEvenRatio, sizeRatio, bigSmallThreshold, sumNumbers } from "../format";
import type { HistoryDraw, PredictionGroup } from "../predictor";

export const FACTORS = [
  { id: "frequency", name: "历史频率", description: "观察窗内号码的平滑出现频率" },
  { id: "trend", name: "短期趋势", description: "最近 20 期相对长期频率的变化" },
  { id: "omission", name: "遗漏间隔", description: "号码距上次出现的间隔，采用有界平滑" },
  { id: "parity", name: "奇偶结构", description: "历史奇偶分布映射到每个号码" },
  { id: "size", name: "大小结构", description: "以号码范围中点划分大小区间" },
  { id: "transition", name: "形态转移", description: "相似上一期奇数个数之后的号码分布" },
] as const;
export type Factor = typeof FACTORS[number]["id"];
export type Weights = Record<Factor, number>;
export type ModelRules = { window: number; count: number; learningRate: number; adaptive: boolean; weights: Weights; uniformBlend?:number };
export const DEFAULT_RULES: ModelRules = {
  window: 300, count: 10, learningRate: 0.08, adaptive: true,
  weights: { frequency: 30, trend: 20, omission: 15, parity: 10, size: 10, transition: 15 },
};
export const INITIAL_MULTIPLIERS = Object.fromEntries(FACTORS.map(f => [f.id, 1])) as Weights;
export const ENGINE_VERSION = "factor-mixture-v1";

export function validateRules(input: unknown): ModelRules {
  if (!input || typeof input !== "object") throw new Error("规则格式不正确");
  const r = input as ModelRules;
  if (!Number.isInteger(r.window) || r.window < 30 || r.window > 500) throw new Error("观察窗口需要为 30–500 的整数");
  if (!Number.isInteger(r.count) || r.count < 1 || r.count > 20) throw new Error("候选组数需要为 1–20 的整数");
  if (typeof r.learningRate !== "number" || !Number.isFinite(r.learningRate) || r.learningRate < 0.01 || r.learningRate > 0.3) throw new Error("学习率需要为 0.01–0.30");
  if (typeof r.adaptive !== "boolean") throw new Error("自适应开关不正确");
  if (!r.weights || FACTORS.some(f => typeof r.weights[f.id] !== "number" || !Number.isFinite(r.weights[f.id]) || r.weights[f.id] < 0 || r.weights[f.id] > 100)) throw new Error("因子权重需要在 0–100 之间");
  if (FACTORS.every(f => r.weights[f.id] === 0)) throw new Error("至少启用一个因子");
  if(r.uniformBlend!==undefined&&(!Number.isFinite(r.uniformBlend)||r.uniformBlend<0||r.uniformBlend>1))throw new Error("随机混合比例需要为 0–1");
  return { window:r.window, count:r.count, learningRate:r.learningRate, adaptive:r.adaptive, weights: Object.fromEntries(FACTORS.map(f => [f.id, r.weights[f.id]])) as Weights,...(r.uniformBlend===undefined?{}:{uniformBlend:r.uniformBlend}) };
}

export function effectiveWeights(rules: ModelRules, multipliers: Weights): Weights {
  const total = FACTORS.reduce((s, f) => s + rules.weights[f.id] * multipliers[f.id], 0);
  if (total <= 0) return Object.fromEntries(FACTORS.map(f => [f.id, 0])) as Weights;
  return Object.fromEntries(FACTORS.map(f => [f.id, rules.weights[f.id] * multipliers[f.id] / total])) as Weights;
}
function normalize(values: number[]): number[] {
  const sum = values.reduce((s, n) => s+n, 0);
  return values.map(n => n/sum);
}
export function seededRandom(seed: string): () => number {
  let state = 2166136261;
  for (let i=0;i<seed.length;i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  return () => {
    state += 0x6D2B79F5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type PoolProfile = { min:number; max:number; position:number | null; special:boolean; experts:Record<Factor,number[]>; probabilities:number[] };
export type Forecast = { groups:PredictionGroup[]; baseline:PredictionGroup[]; profiles:PoolProfile[]; weights:Weights };

function profile(game:GameName, history:HistoryDraw[], rules:ModelRules, weights:Weights, special:boolean, position:number|null):PoolProfile {
  const config = GAME_CONFIG[game];
  const min = special ? config.specialMin : config.mainMin;
  const max = special ? config.specialMax : config.mainMax;
  const nums = Array.from({length:max-min+1},(_,i)=>i+min);
  const rows = history.slice(-rules.window);
  const pick = (d:HistoryDraw) => special ? d.special : position === null ? d.main : [d.main[position]];
  const frequencies = (ds:HistoryDraw[]) => {
    const counts = nums.map(()=>1); // Laplace smoothing keeps every legal number possible.
    ds.forEach(d=>pick(d).forEach(n=>{ if(n>=min && n<=max) counts[n-min]++; }));
    return normalize(counts);
  };
  const frequency = frequencies(rows);
  const short = frequencies(rows.slice(-20));
  const omissions = nums.map(n=> {
    const gap = rows.slice().reverse().findIndex(d=>pick(d).includes(n));
    return 1 + Math.log1p(Math.min(gap<0?rows.length:gap, 30));
  });
  const oddCount = (d:HistoryDraw) => d.main.filter(n=>n%2===1).length;
  const previousOdd = oddCount(rows[rows.length-1]);
  const matched = rows.slice(1).filter((_,i)=>oddCount(rows[i])===previousOdd);
  const bigAt=bigSmallThreshold(min,max);
  const parityMass=frequency.reduce((s,p,i)=>s+(nums[i]%2===1?p:0),0);
  const sizeMass=frequency.reduce((s,p,i)=>s+(nums[i]>=bigAt?p:0),0);
  const oddSlots=nums.filter(n=>n%2===1).length;
  const bigSlots=nums.filter(n=>n>=bigAt).length;
  const experts:Record<Factor,number[]> = {
    frequency,
    trend:normalize(short.map((p,i)=>Math.sqrt(p * p / frequency[i]))),
    omission:normalize(omissions),
    parity:normalize(nums.map(n=>n%2===1?parityMass/oddSlots:(1-parityMass)/(nums.length-oddSlots))),
    size:normalize(nums.map(n=>n>=bigAt?sizeMass/bigSlots:(1-sizeMass)/(nums.length-bigSlots))),
    transition:frequencies(matched),
  };
  const probabilities=normalize(nums.map((_,i)=>FACTORS.reduce((s,f)=>s+weights[f.id]*experts[f.id][i],0)));
  return {min,max,position,special,experts,probabilities};
}
function select(profile:PoolProfile, random:()=>number, excluded:Set<number>, uniform:boolean):number {
  const open=profile.probabilities.map((p,i)=>({n:i+profile.min,p:uniform?1:p})).filter(x=>!excluded.has(x.n));
  let ticket=random()*open.reduce((s,x)=>s+x.p,0);
  for(const entry of open){ticket-=entry.p;if(ticket<=0)return entry.n;}
  return open[open.length-1].n;
}
function candidates(game:GameName, profiles:PoolProfile[], count:number, seed:string, uniform=false,blend=0):PredictionGroup[] {
  const rule=GAME_CONFIG[game], random=seededRandom(seed), groups:PredictionGroup[]=[], seen=new Set<string>();
  for(let attempt=0;groups.length<count && attempt<10000;attempt++){
    const useUniform=uniform||(blend>0&&random()<blend);
    const main:number[]=[],special:number[]=[];
    for(let pos=0;pos<rule.mainCount;pos++) {
      const p=profiles[rule.ordered?pos:0];
      main.push(select(p,random,rule.ordered?new Set():new Set(main),useUniform));
    }
    if(!rule.ordered)main.sort((a,b)=>a-b);
    const specialProfile=profiles.find(p=>p.special);
    for(let pos=0;pos<rule.specialCount && specialProfile;pos++) special.push(select(specialProfile,random,new Set([...special,...(game==="齐勒采"?main:[])]),useUniform));
    special.sort((a,b)=>a-b);
    const key=main.join(",")+"|"+special.join(",");
    if(seen.has(key))continue;
    seen.add(key);
    groups.push({main,special,oddEvenRatio:oddEvenRatio(main),bigSmallRatio:sizeRatio(main,bigSmallThreshold(rule.mainMin,rule.mainMax)),sum:sumNumbers(main),span:Math.max(...main)-Math.min(...main)});
  }
  if(groups.length!==count)throw new Error("候选组合数量不足");
  return groups;
}
export function buildProfiles(game:GameName, history:HistoryDraw[], rules:ModelRules=DEFAULT_RULES, multipliers:Weights=INITIAL_MULTIPLIERS){
  validateRules(rules);
  if(history.length<30)throw new Error("至少需要 30 期历史记录才能生成模型候选");
  const weights=effectiveWeights(rules,multipliers), config=GAME_CONFIG[game];
  const profiles=config.ordered?Array.from({length:config.mainCount},(_,i)=>profile(game,history,rules,weights,false,i)):[profile(game,history,rules,weights,false,null)];
  if(config.specialCount)profiles.push(profile(game,history,rules,weights,true,null));
  return {profiles,weights};
}
export function forecast(game:GameName, history:HistoryDraw[], rules:ModelRules=DEFAULT_RULES, multipliers:Weights=INITIAL_MULTIPLIERS, revision=1):Forecast {
  const {profiles,weights}=buildProfiles(game,history,rules,multipliers);
  const seed=[ENGINE_VERSION,game,history.at(-1)?.issue,revision,JSON.stringify(rules),JSON.stringify(multipliers)].join("|");
  return {groups:candidates(game,profiles,rules.count,seed,false,rules.uniformBlend??0),baseline:candidates(game,profiles,rules.count,seed+"|uniform",true),profiles,weights};
}
export type Score = { bestMainHits:number; avgMainHits:number; exact:boolean; bestSpecialHits:number };
export function matchGroup(game:GameName, group:PredictionGroup, actual:HistoryDraw) {
  const ordered=GAME_CONFIG[game].ordered;
  const main=group.main.map((n,i)=>ordered?n===actual.main[i]:actual.main.includes(n));
  const special=group.special.map(n=>actual.special.includes(n));
  return {main,special,mainHits:main.filter(Boolean).length,specialHits:special.filter(Boolean).length,exact:main.every(Boolean)&&special.every(Boolean)&&group.main.length===actual.main.length&&group.special.length===actual.special.length};
}
export function scoreGroups(game:GameName, groups:PredictionGroup[], actual:HistoryDraw):Score {
  const scores=groups.map(g=>matchGroup(game,g,actual));
  return {bestMainHits:Math.max(...scores.map(x=>x.mainHits)),avgMainHits:scores.reduce((s,x)=>s+x.mainHits,0)/scores.length,bestSpecialHits:Math.max(...scores.map(x=>x.specialHits)),exact:scores.some(x=>x.exact)};
}
export function learn(multipliers:Weights, profiles:PoolProfile[], actual:HistoryDraw, rules:ModelRules):Weights {
  if(!rules.adaptive)return {...multipliers};
  const losses=Object.fromEntries(FACTORS.map(f=>{
    const values=profiles.flatMap(p=>(p.special?actual.special:p.position===null?actual.main:[actual.main[p.position]]).map(n=>-Math.log(Math.max(p.experts[f.id][n-p.min]??1e-9,1e-9))));
    return [f.id,values.reduce((s,n)=>s+n,0)/values.length];
  })) as Weights;
  const average=FACTORS.reduce((s,f)=>s+losses[f.id],0)/FACTORS.length;
  return Object.fromEntries(FACTORS.map(f=>[f.id,Math.max(0.2,Math.min(5,multipliers[f.id]*Math.exp(-rules.learningRate*(losses[f.id]-average))))])) as Weights;
}
export type ReplayPoint = { issue:string; model:number; baseline:number; best:number; exact:boolean; actual:HistoryDraw; groups:PredictionGroup[]; sourceIssue:string };
export function replay(game:GameName, history:HistoryDraw[], rules:ModelRules, periods=60) {
  let multipliers={...INITIAL_MULTIPLIERS};
  const points:ReplayPoint[]=[];
  const start=Math.max(30,history.length-Math.min(200,periods));
  for(let i=start;i<history.length;i++){
    const result=forecast(game,history.slice(Math.max(0,i-rules.window),i),rules,multipliers);
    const actual=history[i], score=scoreGroups(game,result.groups,actual), baseline=scoreGroups(game,result.baseline,actual);
    points.push({issue:actual.issue,model:score.avgMainHits,baseline:baseline.avgMainHits,best:score.bestMainHits,exact:score.exact,actual,groups:result.groups,sourceIssue:history[i-1].issue});
    multipliers=learn(multipliers,result.profiles,actual,rules);
  }
  return {points,multipliers};
}
