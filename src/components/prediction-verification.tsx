"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {GAME_CONFIG,type GameName} from "@/lib/constants";
import {matchGroup,type ReplayPoint} from "@/lib/model/engine";
import {hitPercentage,summarizeIssues,hitRateSeries,type VerificationIssue,type VerificationPage} from "@/lib/model/verification";
import {NumberRow} from "./NumberBall";
import {Icon} from "./icon";
import {PredictionHitRateChart} from "./prediction-hit-rate-chart";

function IssueDetails({game,issue,defaultOpen,replay}:{game:GameName;issue:VerificationIssue;defaultOpen:boolean;replay:boolean}){
 const config=GAME_CONFIG[game],totals=summarizeIssues(game,[issue]).all;
 return <details className="verification-issue" open={defaultOpen}>
  <summary><div className="verification-issue-title"><strong>第 {issue.actual.issue} 期</strong><span className="text-xs text-muted">{issue.actual.date}</span><span className={`badge ${replay||!issue.verifiedBeforeDraw?"badge-warning":""}`}>{replay?"历史回放":issue.verifiedBeforeDraw?"提前留档":"时序未证实"}</span></div><div className="verification-issue-summary"><span>主号命中 {totals.mainHits}/{totals.mainSlots} · {hitPercentage(totals.mainHits,totals.mainSlots)}</span><Icon name="chevron" size={15}/></div></summary>
  <div className="verification-issue-body"><div className="verification-actual"><span className="text-xs text-muted">实际开奖</span><NumberRow main={issue.actual.main} special={issue.actual.special} size="md" pad={config.mainMax>9}/></div>
  <p className="mb-4 text-xs leading-6 text-muted">历史截止期 {issue.sourceIssue} · {issue.revision===null?"回放规则":`规则 v${issue.revision}`} · {issue.groups.length} 组{issue.generatedAt?` · 保存于 ${new Date(issue.generatedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false})}（北京时间）`:" · 在历史回放中重建，非提前留档"}</p>
  {config.ordered&&<div className="position-labels" aria-label="按位置计分">{Array.from({length:config.mainCount},(_,i)=><span key={i}>第 {i+1} 位</span>)}</div>}
  <div className="prediction-grid">{issue.groups.map((group,i)=>{const matched=matchGroup(game,group,issue.actual);return <article className={`prediction-item ${matched.exact?"exact-match":""}`} key={i}><div className="rank"><span>预测 {String(i+1).padStart(2,"0")}</span><span className={matched.exact?"match-text":""}>{matched.exact?"整组完全命中":`主号 ${matched.mainHits}/${group.main.length}${group.special.length?` · 特别号 ${matched.specialHits}/${group.special.length}`:""}`}</span></div><NumberRow main={group.main} special={group.special} size="md" pad={config.mainMax>9} mainMatches={matched.main} specialMatches={matched.special}/><p>主号命中比例 {hitPercentage(matched.mainHits,group.main.length)} · 和值 {group.sum}</p></article>;})}</div>
  <div className="verification-period-footer"><span>本期完全命中 {totals.exactGroups}/{totals.groups} 组</span><span>随机基线平均主号命中 {issue.baselineAverage.toFixed(2)}</span></div></div>
 </details>;
}

export function PredictionVerification({game,initial,replayPoints,refreshToken}:{game:GameName;initial:VerificationPage;replayPoints:ReplayPoint[];refreshToken:number}){
 const [mode,setMode]=useState<"saved"|"replay">("saved"),[verifiedOnly,setVerifiedOnly]=useState(false),[live,setLive]=useState(initial),[replayPage,setReplayPage]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const requestSequence=useRef(0);
 const load=useCallback(async(page:number,verified:boolean)=>{
  const requestId=++requestSequence.current;setBusy(true);setError("");
  try{const response=await fetch(`/api/model/${encodeURIComponent(game)}/verification?page=${page}&verified=${verified?"1":"0"}`,{cache:"no-store"});const body=await response.json();if(!response.ok)throw new Error(body.error??"读取核验记录失败");if(requestId===requestSequence.current)setLive(body);}
  catch(e){if(requestId===requestSequence.current)setError(e instanceof Error?e.message:"读取失败，请重试");}finally{if(requestId===requestSequence.current)setBusy(false);}
 },[game]);
 useEffect(()=>{void load(1,verifiedOnly);},[load,refreshToken,verifiedOnly]);
 useEffect(()=>{const timer=setInterval(()=>{void load(1,verifiedOnly);},60_000);return()=>clearInterval(timer);},[load,verifiedOnly]);
 const replayIssues=useMemo<VerificationIssue[]>(()=>replayPoints.slice().reverse().map(p=>({id:`replay:${p.issue}`,actual:p.actual,groups:p.groups,baselineAverage:p.baseline,sourceIssue:p.sourceIssue,revision:null,generatedAt:null,verifiedBeforeDraw:false})),[replayPoints]);
 const replaySummary=useMemo(()=>summarizeIssues(game,replayIssues),[game,replayIssues]);
 const replayCurve=useMemo(()=>hitRateSeries(game,replayIssues),[game,replayIssues]);
 const summary=mode==="replay"?replaySummary.all:verifiedOnly?live.summary.verified:live.summary.all;
 const total=mode==="replay"?replayIssues.length:live.total,pages=mode==="replay"?Math.max(1,Math.ceil(total/5)):live.pageCount,page=mode==="replay"?Math.min(replayPage,pages):live.page;
 const records=mode==="replay"?replayIssues.slice((page-1)*5,page*5):live.records;
 function go(next:number){if(mode==="replay")setReplayPage(next);else void load(next,verifiedOnly);}
 return <section className="panel" id="verification"><div className="panel-header"><div><h2>逐期预测与命中明细</h2><p>展开每一期，查看全部预测组合与真实结果的逐号对照</p></div><span className="badge badge-neutral">命中号码高亮</span></div>
 <div className="verification-toolbar"><div className="segmented-control" role="group" aria-label="核验记录类型"><button className={mode==="saved"?"active":""} onClick={()=>setMode("saved")}>真实留档</button><button className={mode==="replay"?"active":""} onClick={()=>setMode("replay")}>历史回放</button></div>{mode==="saved"&&<label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={verifiedOnly} disabled={busy} onChange={e=>{setVerifiedOnly(e.target.checked);}}/>仅看提前留档</label>}<span className="hit-legend"><span className="hit-legend-ball">✓</span>命中<span className="miss-legend-ball"/>未命中</span></div>
 {mode==="replay"?<div className="notice warning">以下为历史逐期回放，预测组合按当期之前的数据重新生成，不属于提前保存的真实预测。</div>:<p className="mb-4 text-xs leading-6 text-muted">全部已结算 {live.summary.all.periods} 期，其中提前留档 {live.summary.verified.periods} 期。仅保存时间早于实际开奖日期零点（北京时间），才计为提前留档。</p>}
 <div className="mini-metrics hit-summary-grid"><div>主号命中比例<strong>{hitPercentage(summary.mainHits,summary.mainSlots)}</strong>{summary.mainHits} / {summary.mainSlots} 个预测主号</div>{GAME_CONFIG[game].specialCount>0&&<div>特别号命中比例<strong>{hitPercentage(summary.specialHits,summary.specialSlots)}</strong>{summary.specialHits} / {summary.specialSlots} 个预测特别号</div>}<div>整组完全命中率<strong>{hitPercentage(summary.exactGroups,summary.groups)}</strong>{summary.exactGroups} / {summary.groups} 组</div><div>完全命中期次占比<strong>{hitPercentage(summary.exactPeriods,summary.periods)}</strong>{summary.exactPeriods} / {summary.periods} 期</div></div>
 <p className="mb-5 text-xs leading-6 text-muted">汇总范围：{mode==="replay"?"当前全部回放期次":verifiedOnly?"全部提前留档核验期次":"全部已结算留档（含时序未证实记录）"}，不受当前分页影响。主号比例 = 命中的预测主号数 / 全部预测主号数；整组命中须同一组主号和特别号全部匹配。{GAME_CONFIG[game].ordered?"数字型彩种按相同位置计分，数字相同但位置不同不高亮。":"球型彩种按同一号码池匹配。"}</p>
 <PredictionHitRateChart points={mode==="replay"?replayCurve:live.curve} replay={mode==="replay"} hasSpecial={GAME_CONFIG[game].specialCount>0}/>
 {error&&<div className="toast error" role="alert">{error}<button className="ml-3 underline" onClick={()=>void load(page,verifiedOnly)}>重试</button></div>}
 <div className={busy&&mode==="saved"?"verification-loading":""} aria-busy={busy&&mode==="saved"}>{records.map((issue,i)=><IssueDetails key={`${mode}:${issue.id}`} game={game} issue={issue} defaultOpen={i===0} replay={mode==="replay"}/>)}</div>
 {!records.length&&<div className="empty-state"><Icon name="check"/>{mode==="replay"?"暂无可回放的历史记录":verifiedOnly?"还没有符合提前留档要求的核验期次":"还没有已结算的预测记录"}<br/><span className="text-xs">{mode==="saved"?"可切换到历史回放查看逐期模拟预测，后续实际开奖入库后将自动核验已保存候选。":"至少需要 31 期历史才能回放。"}</span></div>}
 <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted"><span>共 {total} 期 · 第 {page} / {pages} 页 · 每页 5 期</span><div className="flex gap-2"><button className="btn btn-small" disabled={page===1||busy} onClick={()=>go(1)}>首页</button><button className="btn btn-small" disabled={page===1||busy} onClick={()=>go(page-1)}>上一页</button><button className="btn btn-small" disabled={page===pages||busy} onClick={()=>go(page+1)}>下一页</button></div></div>
 </section>;
}
