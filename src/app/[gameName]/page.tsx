import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GAME_CONFIG,GAME_LABELS,resolveGameName } from "@/lib/constants";
import { getDrawHistory } from "@/lib/trends";
import { bigSmallThreshold,oddEvenRatio,sizeRatio,sumNumbers } from "@/lib/format";
import { FrequencyHeatmap } from "@/components/frequency-heatmap";
import { OmissionBars } from "@/components/omission-bars";
import { SumTrendChart } from "@/components/sum-trend-chart";
import { NumberRow } from "@/components/NumberBall";
import { RecentTable } from "@/components/recent-table";
import { TrendFilters } from "@/components/trend-filters";
import { OmissionChart } from "@/components/omission-chart";
import { trendViews,resolveTrendView,parseTrendWindow } from "@/lib/trend-views";
import { buildOmissionTable } from "@/lib/omission";
import { Icon } from "@/components/icon";
export const dynamic="force-dynamic";
type PageProps={params:Promise<{gameName:string}>;searchParams:Promise<{window?:string;view?:string;line?:string;periods?:string}>};
export async function generateMetadata({params}:PageProps):Promise<Metadata>{const name=resolveGameName(decodeURIComponent((await params).gameName));return {title:name?`${GAME_LABELS[name]}历史分析`:"未找到彩种"};}
export default async function GamePage({params,searchParams}:PageProps){
  const [{gameName},q]=await Promise.all([params,searchParams]),name=resolveGameName(decodeURIComponent(gameName));if(!name)notFound();
  const rule=GAME_CONFIG[name],label=GAME_LABELS[name],pad=rule.mainMax>9,bigAt=bigSmallThreshold(rule.mainMin,rule.mainMax);
  const history=await getDrawHistory(name),all=history?.draws??[],latest=all.at(-1),periods=[30,100,300,500].includes(Number(q.periods))?Number(q.periods):100,draws=all.slice(-periods);
  const count=(min:number,max:number,special=false)=>Array.from({length:max-min+1},(_,i)=>({number:i+min,count:draws.reduce((s,d)=>s+(special?d.special:d.main).filter(n=>n===i+min).length,0)}));
  const omission=(min:number,max:number,special=false)=>Array.from({length:max-min+1},(_,i)=>{const gap=all.slice().reverse().findIndex(d=>(special?d.special:d.main).includes(i+min));return {label:String(i+min).padStart(pad?2:1,"0"),omission:gap<0?all.length:gap,pool:special?"特号":"主号"};});
  const bars=[...omission(rule.mainMin,rule.mainMax),...(rule.specialCount?omission(rule.specialMin,rule.specialMax,true):[])].sort((a,b)=>b.omission-a.omission);
  const points=draws.map(d=>({...d,sum:sumNumbers(d.main)})),average=points.length?points.reduce((s,d)=>s+d.sum,0)/points.length:0;
  const numbers=draws.flatMap(d=>d.main),odd=numbers.filter(n=>n%2===1).length,big=numbers.filter(n=>n>=bigAt).length;
  const view=resolveTrendView(name,q.view),windowSize=parseTrendWindow(q.window),showLine=q.line!=="0",table=all.length?buildOmissionTable(all,view,windowSize):null;
  return <main className="page-container"><div className="page-heading"><div><div className="eyebrow">HISTORICAL ANALYTICS</div><h1>{label}<span className="ml-3 inline-block align-middle text-xs font-normal text-muted">历史与分布</span></h1><p>{rule.ordered?"按位置记录 · 允许重复数字":`${rule.mainCount} 个主号 · ${rule.mainMin}–${rule.mainMax}`}{rule.specialCount?` · ${rule.specialCount} 个特别号`:""} · 共收录 {all.length.toLocaleString()} 期</p></div><Link href={`${rule.route}/predict`} className="btn btn-primary"><Icon name="flask" size={15}/>查看下期预测</Link></div>
  <nav className="tabs" aria-label="页面内容"><a href="#overview" className="active">分布概览</a><a href="#history">历史记录</a><a href="#trend">号码走势</a><Link href={`${rule.route}/predict`}>预测与验证</Link></nav>
  {!history&&<div className="notice warning">暂时无法读取开奖记录，请稍后重试。</div>}
  <section className="panel" id="overview"><div className="flex flex-wrap items-center justify-between gap-5"><div><div className="flex items-center gap-2"><span className="badge">最近入库开奖</span><span className="text-xs text-muted">{latest?`${latest.date} · 第 ${latest.issue} 期`:"等待数据导入"}</span></div><div className="mt-5">{latest?<NumberRow main={latest.main} special={latest.special} size="lg" pad={pad}/>:<p className="text-sm text-muted">暂无开奖记录。数据导入后将显示真实号码和统计。</p>}</div></div>{latest&&<div className="flex gap-7 text-xs text-muted"><div>和值<strong className="mt-1 block text-2xl font-medium text-ink">{sumNumbers(latest.main)}</strong></div><div>奇偶比<strong className="mt-1 block text-2xl font-medium text-ink">{oddEvenRatio(latest.main)}</strong></div><div>大小比<strong className="mt-1 block text-2xl font-medium text-ink">{sizeRatio(latest.main,bigAt)}</strong></div></div>}</div></section>
  <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><h2 className="text-base font-semibold">历史分布 <span className="ml-2 text-xs font-normal text-muted">实际样本 {draws.length} 期</span></h2><div className="flex gap-2">{[30,100,300,500].map(n=><Link key={n} href={`${rule.route}?${new URLSearchParams({...q,periods:String(n)} as Record<string,string>).toString()}#overview`} className={`btn btn-small ${periods===n?"btn-primary":""}`}>近 {n} 期</Link>)}</div></div>
  <div className="detail-grid"><section className="panel"><div className="panel-header"><div><h2>和值趋势</h2><p>主号和值 · 当前窗口平均 {average.toFixed(1)}</p></div><span className="badge badge-neutral">近 {draws.length} 期</span></div><SumTrendChart points={points} average={average}/></section><section className="panel"><div className="panel-header"><div><h2>奇偶与大小分布</h2><p>统计窗口内全部主号的数量占比</p></div></div>{numbers.length?<>{[{name:"奇偶分布",left:"奇数",right:"偶数",n:odd},{name:"大小分布",left:`大号 ≥ ${bigAt}`,right:`小号 < ${bigAt}`,n:big}].map(d=><div className="distribution-row" key={d.name}><div><strong className="font-medium">{d.name}</strong><span className="text-muted">共 {numbers.length} 个号</span></div><div className="split-bar"><span style={{width:`${d.n/numbers.length*100}%`}}/><span style={{width:`${(numbers.length-d.n)/numbers.length*100}%`}}/></div><div className="flex justify-between text-muted"><span>{d.left} {(d.n/numbers.length*100).toFixed(1)}%</span><span>{d.right} {((1-d.n/numbers.length)*100).toFixed(1)}%</span></div></div>)}<p className="mt-8 text-xs leading-6 text-muted">历史比例描述已发生的结果，不表示下一期的出号概率。</p></>:<p className="empty-state">等待开奖记录</p>}</section></div>
  <section className="panel mt-5"><div className="panel-header"><div><h2>号码频率热力图</h2><p>近 {draws.length} 期 · 颜色越深，出现次数越多</p></div></div>{draws.length?<FrequencyHeatmap main={count(rule.mainMin,rule.mainMax)} special={rule.specialCount?count(rule.specialMin,rule.specialMax,true):[]} pad={pad}/>:<p className="empty-state">暂无频率数据</p>}</section>
  <section className="panel mt-5" id="history"><div className="panel-header"><div><h2>历史开奖记录</h2><p>搜索期号、按日期筛选，导出筛选后的完整结果</p></div><Icon name="database" size={18}/></div><RecentTable pad={pad} rows={all.slice().reverse().map(d=>({...d,sum:sumNumbers(d.main),oddEven:oddEvenRatio(d.main),sizeRatio:sizeRatio(d.main,bigAt)}))}/></section>
  <section className="panel mt-5"><div className="panel-header"><div><h2>当前遗漏分布</h2><p>距最近一次出现的期数 · 以全部已入库历史计算</p></div></div>{all.length?<OmissionBars items={bars}/>:<p className="empty-state">暂无遗漏数据</p>}</section>
  <section className="panel mt-5" id="trend"><div className="panel-header"><div><h2>号码走势</h2><p>色球为已开号码，灰色数字为遗漏期数；点击表头或底部号码可自主选号</p></div></div><TrendFilters route={rule.route} views={trendViews(name).map(v=>({id:v.id,name:v.name}))} view={view.id} windowSize={windowSize} line={showLine}/>{table&&table.rows.length?<OmissionChart key={`${name}:${view.id}`} table={table} showLine={showLine} selectionKey={`${name}:${view.id}`} selectionTitle={`${label} · ${view.name}`}/>:<p className="empty-state">导入历史后可查看走势</p>}</section>
  </main>;
}
