"use client";
import {useEffect,useState} from "react";
import {GAME_CONFIG,GAME_LABELS,type GameName} from "@/lib/constants";
import {DEFAULT_RULES,FACTORS,effectiveWeights,type Forecast,type ModelRules,type ReplayPoint} from "@/lib/model/engine";
import type {ModelState,Snapshot} from "@/lib/model/store";
import {Icon} from "./icon";
import {NumberRow} from "./NumberBall";
import {ModelPerformance} from "./model-performance";
import {ModelComparison} from "./model-comparison";
import {PredictionVerification} from "./prediction-verification";
import type {VerificationPage} from "@/lib/model/verification";

type Overview={state:Omit<ModelState,"processed">;snapshots:Snapshot[];total:number;verified:number;historyCount?:number};
type Props={game:GameName;overview:Overview;initialPreview:Forecast|null;sourceIssue:string|null;sourceDate:string|null;historyCount:number;initialReplay:ReplayPoint[];initialVerification:VerificationPage;available:boolean;adminConfigured:boolean};
const colors=["#118a77","#6eb6a1","#8b9fca","#b7a2d0","#d4b87a","#68899d"];
export function ModelWorkbench({game,overview,initialPreview,sourceIssue,sourceDate,historyCount,initialReplay,initialVerification,available,adminConfigured}:Props){
  const [data,setData]=useState(overview),[rules,setRules]=useState<ModelRules>(overview.state.rules),[preview,setPreview]=useState<(Forecast&{sourceIssue?:string;sourceDate?:string})|null>(null),[points,setPoints]=useState(initialReplay),[replayRules,setReplayRules]=useState(JSON.stringify(overview.state.rules)),[busy,setBusy]=useState(""),[message,setMessage]=useState(""),[error,setError]=useState(false),[token,setToken]=useState("");
  const current=data.snapshots[0],displayIssue=preview?.sourceIssue??current?.sourceIssue??sourceIssue,displayDate=preview?.sourceDate??current?.sourceDate??sourceDate,shown=preview??current??initialPreview,isSaved=!preview&&!!current,dirty=JSON.stringify(rules)!==JSON.stringify(data.state.rules),replayStale=replayRules!==JSON.stringify(rules);
  const weights=effectiveWeights(rules,data.state.multipliers),modelAverage=points.length?points.reduce((s,p)=>s+p.model,0)/points.length:0,randomAverage=points.length?points.reduce((s,p)=>s+p.baseline,0)/points.length:0;
  const [verificationRefresh,setVerificationRefresh]=useState(0);
  const [modelOnline,setModelOnline]=useState(available);
  const api=`/api/model/${encodeURIComponent(game)}`;
  useEffect(()=>{
    let active=true;
    const timer=setInterval(()=>{if(busy)return;void fetch(api,{cache:"no-store"}).then(async response=>{if(!response.ok){if(active)setModelOnline(false);return;}const next=await response.json();if(active){setData(next);setModelOnline(true);}}).catch(()=>{});},60_000);
    return()=>{active=false;clearInterval(timer);};
  },[api,busy]);
  useEffect(()=>{
    const reveal=(hash:string)=>{const target=document.getElementById(hash.replace(/^#/,""));if(target instanceof HTMLDetailsElement){target.open=true;requestAnimationFrame(()=>target.scrollIntoView({block:"start"}));}};
    const onHash=()=>reveal(window.location.hash);
    const onClick=(event:MouseEvent)=>{const link=event.target instanceof Element?event.target.closest('a[href^="#"]'):null;if(link)reveal(link.getAttribute("href")??"");};
    onHash();window.addEventListener("hashchange",onHash);document.addEventListener("click",onClick);
    return()=>{window.removeEventListener("hashchange",onHash);document.removeEventListener("click",onClick);};
  },[]);
  async function act(action:string){
    setBusy(action);setMessage("");setError(false);
    try{
      const response=await fetch(api,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({action,rules,revision:data.state.revision})});
      const result=await response.json();if(!response.ok)throw new Error(result.error??"操作失败");
      if(action==="preview"){setPreview(result);setMessage("已按当前草稿重新计算候选。这是预览，不修改正式预测。");}
      else if(action==="replay"){setPoints(result.points);setReplayRules(JSON.stringify(rules));setMessage("已完成近 60 期逐期回放。回放权重从初始值独立学习，不修改正式模型。");}
      else{
        const refreshed=await fetch(api,{cache:"no-store"});const next=await refreshed.json();if(!refreshed.ok)throw new Error(next.error??"状态刷新失败");setData(next);setPreview(null);setVerificationRefresh(n=>n+1);
        if(action==="save")setMessage(`已保存规则 v${result.revision}。当前已留档预测保持原样，新规则在下一次尚未留档时生效。`);
        else setMessage(`已核验 ${result.settled} 期。${result.created?"已保存下一期候选。":result.reason??"已有快照保持不变。"}`);
      }
    }catch(e){setError(true);setMessage(e instanceof Error?e.message:"操作失败，请重试");}finally{setBusy("");}
  }
  function weight(id:typeof FACTORS[number]["id"],value:number){setRules({...rules,weights:{...rules.weights,[id]:value}});}
  return <>
    {!modelOnline&&<div className="notice warning">模型数据库暂时不可用，页面会每分钟重试读取。</div>}
    {message&&<div className={`toast ${error?"error":""}`} role="status">{message}</div>}
    <div className="visitor-model-status"><span><Icon name="check" size={16}/>{isSaved?"预测已保存，等待下一期开奖":"当前为预览，尚未正式保存"}</span><span>本期 {shown?.groups.length??0} 组参考</span><span>已核验 {data.total} 期 · 提前保存 {data.verified} 期</span></div>
    <div className="model-columns visitor-model"><div className="model-column-left">
      <section className="panel" id="candidates"><div className="panel-header"><div><div className="eyebrow">开奖前保存 · 开奖后自动核对</div><h2>下一期预测号码 · {GAME_LABELS[game]}</h2><p>依据第 {displayIssue??"—"} 期 · {displayDate??"历史尚未导入"}</p></div><span className={`badge ${isSaved?"":"badge-warning"}`}>{isSaved?`已留档 · v${current.revision}`:"未留档预览"}</span></div>
      {isSaved&&<p className="mb-5 text-xs leading-6 text-muted">保存于 {new Date(current.generatedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false})}（北京时间） · 自动同步新一期后，本页每分钟更新候选；已保存快照不覆盖。</p>}
      {dirty&&<div className="notice warning">规则草稿已修改。点击“预览候选”查看草稿效果，保存后在后续尚未留档的预测中生效。</div>}
      {shown?<div className={`prediction-grid candidate-grid ${GAME_CONFIG[game].ordered?"digit-candidates":""}`}>{shown.groups.map((g,i)=><article className="prediction-item" key={i}><div className="rank"><span>预测 {String(i+1).padStart(2,"0")}</span><span>{isSaved?"已保存":"规则预览"}</span></div><NumberRow main={g.main} special={g.special} size="sm" pad={GAME_CONFIG[game].mainMax>9}/><p>和值 {g.sum} · 奇偶 {g.oddEvenRatio} · 大小 {g.bigSmallRatio} · 跨度 {g.span}</p></article>)}</div>:<div className="empty-state"><Icon name="database"/>至少需要 30 期历史记录，导入后可生成候选。</div>}
      <p className="mt-5 text-xs leading-6 text-muted">候选顺序不代表中奖概率排序。模型权重与采样概率属于研究评分，尚未证明能提高中奖概率。</p></section>
      <PredictionVerification game={game} initial={initialVerification} replayPoints={points} refreshToken={verificationRefresh}/>
      <ModelComparison game={game} token={token} setToken={setToken} adminConfigured={adminConfigured} onApplied={async()=>{const response=await fetch(api,{cache:"no-store"});if(response.ok){const next=await response.json();setData(next);setRules(next.state.rules);setPreview(null);setVerificationRefresh(n=>n+1);}}}/>
      <details className="panel replay-disclosure" id="performance"><summary><span><strong>历史模拟回放</strong><small>用过去的数据模拟比较，与真实预测成绩分开查看</small></span><Icon name="chevron" size={18}/></summary><div className="disclosure-content"><div className="panel-header"><div><h2>历史回放 · 模型与随机对照</h2><p>先预测 → 对照实际 → 更新权重 · 相同候选组数</p></div><button onClick={()=>act("replay")} className="btn btn-small" disabled={!!busy||!modelOnline||!displayIssue}>{busy==="replay"?"回放中…":"运行回放"}</button></div>
      {replayStale&&<div className="notice warning">下方结果来自上次回放规则。草稿已变化，运行回放后才能比较新规则。</div>}
      <div className="mini-metrics"><div>模型平均主号命中<strong>{points.length?modelAverage.toFixed(2):"—"}</strong>{points.length} 个回放样本</div><div>均匀随机平均命中<strong>{points.length?randomAverage.toFixed(2):"—"}</strong>相同组数与计分口径</div><div>平均命中差<strong style={{color:points.length&&modelAverage>=randomAverage?"var(--accent)":"var(--ink)"}}>{points.length?`${modelAverage>=randomAverage?"+":""}${(modelAverage-randomAverage).toFixed(2)}`:"—"}</strong>单次基线，非显著性结论</div></div>
      <div className="mb-2 flex items-center gap-5 text-xs text-muted"><span style={{color:"#209a85"}}>━ 模型候选</span><span>┄ 均匀随机</span></div><ModelPerformance points={points}/><p className="mt-4 text-xs leading-6 text-muted">每期指标为全部候选的平均主号命中数；{GAME_CONFIG[game].ordered?"按位置相同计分，重复数字保留。":"按主号集合交集计分。"}完全匹配 {points.filter(p=>p.exact).length} / {points.length} 期。历史回放与提前留档核验分别统计，不代表未来表现。</p></div></details>
      <section className="panel"><div className="panel-header"><div><h2>预测与核验是怎样运行的</h2><p>每一步可解释，每次修改可追溯</p></div></div><div className="rule-flow">{[{icon:"database" as const,title:"读取历史",text:"仅使用截止期之前的记录，保留按位顺序。"},{icon:"layers" as const,title:"生成参考",text:"根据历史统计生成符合该彩种规则的参考号码。"},{icon:"check" as const,title:"开奖核验",text:"对照已保存候选与同预算随机基线。"},{icon:"refresh" as const,title:"反馈学习",text:"根据因子概率损失更新学习倍率，保持权重有界。"}].map(s=><div key={s.title}><strong><Icon name={s.icon} size={15}/>{s.title}</strong><p>{s.text}</p></div>)}</div><p className="text-xs leading-6 text-muted">有效权重 = 手动权重 × 学习倍率，再归一化。关闭自适应后暂停反馈权重更新。权重变化说明拟合分布变化，不意味着已证明预测能力。</p></section>
    </div><details id="rule-console" className="advanced-model-settings"><summary><span><strong>进阶设置 · 模型规则</strong><small>普通查看无需操作；需要研究或调整规则时再展开</small></span><Icon name="chevron" size={18}/></summary><div className="advanced-model-body"><section className="panel"><div className="panel-header"><div><h2>规则控制台</h2><p>手动设定研究假设 · 历史 {(data.historyCount??historyCount).toLocaleString("zh-CN")} 期</p></div><span className="badge badge-neutral">{dirty?"有未保存修改":`v${data.state.revision}`}</span></div>
      <div className="text-xs text-muted">当前草稿的有效权重</div><div className="contribution">{FACTORS.map((f,i)=><span key={f.id} style={{width:`${weights[f.id]*100}%`,background:colors[i]}} title={`${f.name} ${(weights[f.id]*100).toFixed(1)}%`}/>)}</div><div className="contribution-legend">{FACTORS.map((f,i)=><span key={f.id}><i style={{background:colors[i]}}/>{f.name} {(weights[f.id]*100).toFixed(0)}%</span>)}</div>
      <div className="factor-list mt-5">{FACTORS.map(f=><div className="factor-row" key={f.id}><label htmlFor={`factor-${f.id}`}><span>{f.name}</span><span className="factor-value">{rules.weights[f.id]} <span className="text-muted">× {data.state.multipliers[f.id].toFixed(2)}</span></span></label><p>{f.description}</p><input id={`factor-${f.id}`} type="range" min="0" max="100" step="5" value={rules.weights[f.id]} disabled={!!busy} onChange={e=>weight(f.id,Number(e.target.value))}/></div>)}</div>
      <fieldset disabled={!!busy} className="border-0 p-0"><div className="form-grid"><label><span className="field-label">观察窗口 / 期</span><select className="field w-full" value={rules.window} onChange={e=>setRules({...rules,window:Number(e.target.value)})}>{[30,60,100,200,300,500].map(n=><option key={n}>{n}</option>)}</select></label><label><span className="field-label">候选组数</span><select className="field w-full" value={rules.count} onChange={e=>setRules({...rules,count:Number(e.target.value)})}>{[1,5,10,20].map(n=><option key={n}>{n}</option>)}</select></label><label className="col-span-2"><span className="field-label">反馈学习率 · {rules.learningRate.toFixed(2)}</span><input className="w-full" aria-label="反馈学习率" type="range" min="0.01" max="0.30" step="0.01" value={rules.learningRate} onChange={e=>setRules({...rules,learningRate:Number(e.target.value)})}/></label></div><label className="flex items-center justify-between gap-3 text-xs"><span>开奖后自适应学习</span><input type="checkbox" checked={rules.adaptive} onChange={e=>setRules({...rules,adaptive:e.target.checked})}/></label></fieldset>
      <div className="model-actions"><button className="btn" disabled={!!busy||!displayIssue||!modelOnline} onClick={()=>act("preview")}>{busy==="preview"?"计算中…":"预览候选"}</button><button className="btn" disabled={!!busy} onClick={()=>{setRules(structuredClone(DEFAULT_RULES));setPreview(null);}}>默认规则</button></div>
      <label className="block mt-5"><span className="field-label">校准随机混合 · {Math.round((rules.uniformBlend??0)*100)}%</span><input className="w-full" type="range" min="0" max="1" step="0.05" aria-label="校准随机混合" value={rules.uniformBlend??0} disabled={!!busy} onChange={e=>setRules({...rules,uniformBlend:Number(e.target.value)})}/><span className="text-xs text-muted">每组按此比例选择均匀随机分布；修改会生成规则草稿。</span></label>
      <div className="mt-6 border-t border-line pt-5"><label><span className="field-label">管理员密钥</span><input className="field w-full" type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} placeholder="保存规则和正式预测时验证"/></label><p className="mt-2 text-xs leading-6 text-muted">密钥只保留在当前页面内存中。{adminConfigured?"服务端已启用后台写入验证。":"后台写入未启用，请配置 MODEL_ADMIN_TOKEN。"}</p><div className="model-actions"><button className="btn" disabled={!!busy||!modelOnline||!adminConfigured||!token||!dirty} onClick={()=>act("save")}>{busy==="save"?"保存中…":"保存规则版本"}</button><button className="btn btn-primary" disabled={!!busy||!modelOnline||!displayIssue||!adminConfigured||!token||dirty} onClick={()=>act("cycle")}>{busy==="cycle"?"更新中…":"核验并保存"}</button></div></div>
    </section><section className="side-panel"><h3>规则版本记录</h3>{data.state.revisions.length?data.state.revisions.slice().reverse().slice(0,5).map(v=><div className="status-row" key={v.revision}><span>规则 v{v.revision}</span><span>{new Date(v.createdAt).toLocaleDateString("zh-CN",{timeZone:"Asia/Shanghai"})}</span></div>):<p className="text-xs leading-6 text-muted">v1 为初始规则。首次手动保存后，将记录每个版本。</p>}<p className="mt-4 text-xs leading-6 text-muted">保存规则后，当前已留档快照继续使用原规则，直到下一期。</p></section>
    {shown&&<section className="side-panel"><h3>号码概率解释</h3><p className="mb-4 text-xs leading-6 text-muted">{isSaved?"已留档模型":"当前预览"}的号码抽样权重（非中奖概率）。无序彩种为首次抽取权重。</p>{shown.profiles.slice(0,4).map((p,i)=><div key={i} className="mb-4"><p className="mb-2 text-xs text-muted">{p.special?"特别号":p.position===null?"主号":`第 ${p.position+1} 位`}</p><div className="flex flex-wrap gap-2">{p.probabilities.map((prob,n)=>({n:n+p.min,prob})).sort((a,b)=>b.prob-a.prob).slice(0,4).map(x=><span key={x.n} className="badge badge-neutral">{x.n} · {(x.prob*100).toFixed(1)}%</span>)}</div></div>)}</section>}
    </div></details></div>
  </>;
}
