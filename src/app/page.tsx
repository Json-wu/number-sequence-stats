import Link from "next/link";
import { getCatalog } from "@/lib/catalog";
import { GameCard } from "@/components/game-card";
import { DrawScheduleStatus } from "@/components/draw-schedule-status";
import { Icon } from "@/components/icon";
export const dynamic="force-dynamic";
export default async function HomePage(){
  const catalog=await getCatalog(), total=catalog.games.reduce((s,g)=>s+g.total,0),covered=catalog.games.filter(g=>g.total>0).length;
  const latest=catalog.games.map(g=>g.latest?.date??"").sort().at(-1)??"";
  return <main className="page-container"><div className="page-heading"><div><div className="eyebrow">DRAW OBSERVATORY</div><h1>每一期数据，都有迹可循。</h1><p>汇集每日开奖，洞察历史分布，让模型经得起下一期的检验。</p></div><Link className="btn" href="/fucai3d/predict"><Icon name="flask" size={16}/>进入模型实验室</Link></div>
    {!catalog.available&&<div className="notice warning">数据库暂时不可用。请检查 MongoDB 连接配置，恢复后即可读取真实开奖记录。</div>}
    <div className="metrics-grid">{[
      {label:"历史开奖记录",value:catalog.available?total.toLocaleString("zh-CN"):"—",caption:"累计收录的真实开奖期次",icon:"database" as const},
      {label:"彩种数据覆盖",value:catalog.available?`${covered} / 8`:"—",caption:covered===8?"全部彩种均已收录真实历史":"其余彩种等待历史数据导入",icon:"grid" as const},
      {label:"数据最新日期",value:latest?latest.slice(5).replace("-"," / "):"—",caption:latest?`${latest.slice(0,4)} 年 · 最新入库开奖日`:"等待首次同步",icon:"refresh" as const},
      {label:"提前留档核验",value:catalog.available?String(catalog.verified):"—",caption:"仅计入开奖日之前已保存的预测",icon:"check" as const},
    ].map(m=><article className="metric" key={m.label}><div className="metric-label">{m.label}</div><Icon name={m.icon} size={19} style={{position:"absolute",right:20,top:20,color:"var(--accent)",opacity:.65}}/><div className="metric-value">{m.value}</div><div className="metric-caption">{m.caption}</div></article>)}</div>
    <DrawScheduleStatus/>
    <div className="dashboard-columns"><section><div className="section-title"><h2>最新开奖记录 <span className="ml-2 text-xs font-normal text-muted">全部彩种</span></h2><span className="badge badge-neutral">按最近入库期展示</span></div><div className="game-grid">{catalog.games.map(entry=><GameCard key={entry.name} entry={entry}/>)}</div><div className="notice"><strong className="font-medium text-ink">关于数据时效</strong><br/>展示的是已入库记录，最新日期不代表今天已经完成同步。按彩种开奖时间自动同步；未取得目标结果每分钟重试。来源延迟时保持等待，不把旧记录当作本期结果。</div></section>
    <aside className="dashboard-aside"><section className="model-promo"><div className="eyebrow">ADAPTIVE MODEL LAB</div><span className="badge" style={{background:"#2a5653",color:"#ace6d5"}}>6 因子 · 可解释 · 可调整</span><h2>从历史中提出假设，<br/>用真实开奖验证。</h2><p>频率、趋势、遗漏与形态融合。逐期保存候选，核验后更新权重。</p><div className="pipeline" aria-label="数据、模型、核验流程"><span><Icon name="database"/></span><i/><span><Icon name="flask"/></span><i/><span><Icon name="check"/></span></div><Link href="/fucai3d/predict" className="btn">打开模型工作台</Link></section><section className="side-panel"><h3>让研究过程透明</h3><div className="status-row"><span>规则编辑</span><span>版本化保存</span></div><div className="status-row"><span>对照实验</span><span>同组数随机基线</span></div><div className="status-row"><span>反馈学习</span><span>核验后调整权重</span></div><div className="status-row"><span>历史回放</span><span>按时间逐期验证</span></div><Link className="mt-5 inline-flex items-center gap-2 text-xs" style={{color:"var(--accent)"}} href="/roadmap">查看建设路径<Icon name="chevron" size={13}/></Link></section></aside></div></main>;
}
