"use client";
import {useEffect,useState} from "react";
import dynamic from "next/dynamic";
import {GAME_CODES,GAME_LABELS,type GameName} from "@/lib/constants";
import type {getCatalog} from "@/lib/catalog";
import {favoriteGames,saveFavoriteGames} from "@/lib/game-preferences";
import {GameCardGrid} from "./game-card-grid";
import {Icon,type IconName} from "./icon";
import {UsageGuide} from "./usage-guide";
import {FloatingHitCelebrations} from "./floating-hit-celebrations";
const AllGamesHitRateChart=dynamic(()=>import("./all-games-hit-rate-chart").then(module=>module.AllGamesHitRateChart),{ssr:false,loading:()=> <div className="all-hit-empty"><p>正在加载全彩种命中率图表…</p></div>});
export type BrowseIntent="draw"|"predict"|"hits";
const tasks:{id:BrowseIntent;icon:IconName;title:string;description:string;hint:string}[]=[
 {id:"draw",icon:"grid",title:"查最新开奖",description:"最近一期与历史记录",hint:"卡片上就是最近一期的号码。选一个彩种，继续查看历史开奖。"},
 {id:"predict",icon:"flask",title:"看下期预测",description:"开奖前保存的参考号码",hint:"点击“已预测”可直接预览；也可以进入预测页查看完整号码。"},
 {id:"hits",icon:"check",title:"核对命中情况",description:"逐期对照与命中率曲线",hint:"选择彩种查看真实留档核验，命中号码会高亮显示。"},
];
export function HomeDashboard({initialCatalog}:{initialCatalog:Awaited<ReturnType<typeof getCatalog>>}){
 const [catalog,setCatalog]=useState(initialCatalog),[intent,setIntent]=useState<BrowseIntent>("draw"),[favorites,setFavorites]=useState<GameName[]>([]),[favoriteOnly,setFavoriteOnly]=useState(false),[selected,setSelected]=useState("all"),[chartRefresh,setChartRefresh]=useState(0),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{setFavorites(favoriteGames());},[]);
 async function refresh(){setBusy(true);try{const response=await fetch("/api/catalog",{cache:"no-store"});if(!response.ok)throw new Error();const next=await response.json();setCatalog(next);setFailed(false);}catch{setFailed(true);}finally{setBusy(false);setChartRefresh(value=>value+1);}}
 useEffect(()=>{const timer=setInterval(()=>void refresh(),60_000);return()=>clearInterval(timer);},[]);
 const total=catalog.games.reduce((sum,g)=>sum+g.total,0),coverage=catalog.games.filter(g=>g.latest).length,latest=catalog.games.map(g=>g.latest?.date??"").sort().at(-1);
 const entries=catalog.games.filter(g=>(!favoriteOnly||favorites.includes(g.name))&&(selected==="all"||g.name===selected));
 function toggleFavorite(game:GameName){const next=favorites.includes(game)?favorites.filter(g=>g!==game):[...favorites,game];setFavorites(next);saveFavoriteGames(next);}
 return <main className="page-container home-page"><FloatingHitCelebrations refreshKey={chartRefresh}/><section className="home-intro"><div className="home-intro-copy"><div className="eyebrow">彩票开奖 · 下期预测 · 命中追踪</div><h1>查开奖，看下期预测。<br/><span>每一期，都能回头核对。</span></h1><p>选择你关注的彩种，查看最新号码、下期预测和历史命中。<br className="desktop-break"/>数据自动更新，第一次来就能直接看。</p></div><div className="home-intro-note"><span className="intro-note-icon"><Icon name="check" size={22}/></span><div><strong>开奖后，自动核对预测</strong><p>预测提前保存，结果逐期验证。<br/>绿色勾选表示命中，历史回放单独统计。</p><UsageGuide/></div></div></section>
 <div className="home-task-grid" role="group" aria-label="选择查看内容">{tasks.map(task=><button type="button" key={task.id} className={`home-task ${intent===task.id?"active":""}`} aria-pressed={intent===task.id} onClick={()=>{setIntent(task.id);if(task.id==="hits")document.getElementById("all-game-hit-rates")?.scrollIntoView({behavior:"smooth",block:"start"});else if(window.innerWidth<700)document.getElementById("games")?.scrollIntoView({behavior:"smooth",block:"start"});}}><span className="home-task-icon"><Icon name={task.icon} size={21}/></span><span><strong>{task.title}</strong><small>{task.description}</small></span><span className="task-selection" aria-hidden="true">{intent===task.id?<Icon name="check" size={14}/>:<Icon name="chevron" size={15}/>}</span></button>)}</div>
 <div className="home-data-strip"><span><i/>{catalog.available?`${coverage} 个彩种 · ${total.toLocaleString("zh-CN")} 期历史记录`:"暂时无法读取开奖数据"}</span><span>{latest?`记录日期至 ${latest}`:"等待数据更新"}</span><a className="overview-curve-link" href="#all-game-hit-rates"><Icon name="chart" size={14}/>全彩种命中率</a><button type="button" disabled={busy} onClick={()=>void refresh()}><Icon name="refresh" size={14}/>{busy?"正在检查…":"刷新数据"}</button></div>
 {(!catalog.available||failed)&&<div className="notice warning">暂时无法更新数据，当前展示上次读取的记录。你可以稍后重试。</div>}
 <section className="game-browser" id="games"><div className="game-browser-heading"><div><h2>选一个彩种，开始查看</h2><p>{tasks.find(t=>t.id===intent)?.hint}</p></div><label className="game-selector"><span className="sr-only">筛选彩种</span><select className="field" aria-label="筛选彩种" value={selected} onChange={e=>setSelected(e.target.value)}><option value="all">全部彩种</option>{Object.values(GAME_CODES).map(game=><option key={game} value={game}>{GAME_LABELS[game]}</option>)}</select></label></div>
 <div className="game-view-tabs" role="group" aria-label="彩种列表范围"><button className={!favoriteOnly?"active":""} type="button" aria-pressed={!favoriteOnly} onClick={()=>setFavoriteOnly(false)}>全部彩种 <span>{catalog.games.length}</span></button><button className={favoriteOnly?"active":""} type="button" aria-pressed={favoriteOnly} onClick={()=>setFavoriteOnly(true)}><Icon name="star" size={15}/>我的关注 <span>{favorites.length}</span></button><span className="game-browser-hint">星标关注常看的彩种</span></div>
 {entries.length?<GameCardGrid entries={entries} intent={intent} favorites={favorites} onToggleFavorite={toggleFavorite}/>:<div className="favorite-empty"><Icon name="star" size={28}/><h3>{favoriteOnly?(favorites.length?"当前筛选下没有关注的彩种":"这里还没有你关注的彩种"):"没有找到对应彩种"}</h3><p>回到全部彩种，点击卡片星标，常看的彩种就会集中在这里。</p><button type="button" className="btn" onClick={()=>{setFavoriteOnly(false);setSelected("all");}}>查看全部彩种</button></div>}
 </section><section className="home-hit-overview" id="all-game-hit-rates" aria-label="全彩种预测命中率"><AllGamesHitRateChart refreshKey={chartRefresh}/></section><div className="home-reading-notes"><div><Icon name="refresh" size={18}/><span><strong>开奖后自动更新</strong>未取得当期结果会继续等待，不把旧号码当作新结果。</span></div><div><Icon name="flask" size={18}/><span><strong>预测是研究参考</strong>模型根据历史数据生成号码，历史命中不代表下一期表现。</span></div></div></main>;
}
