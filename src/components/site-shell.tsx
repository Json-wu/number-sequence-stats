"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect,useRef,useState } from "react";
import { usePathname } from "next/navigation";
import { GAME_CODES,GAME_CONFIG,GAME_LABELS,resolveGameName,type GameName } from "@/lib/constants";
import {UsageGuide} from "./usage-guide";
import {PREFERENCE_EVENT,recentGame,rememberGame} from "@/lib/game-preferences";
import { ThemeToggle } from "./theme-toggle";
import { DrawScheduleStatus } from "./draw-schedule-status";
import { Icon } from "./icon";
import {UserLogsViewer} from "./user-logs-viewer";
export function SiteShell({children}:{children:React.ReactNode}){
  const pathname=decodeURIComponent(usePathname()),model=pathname.endsWith("/predict");
  const [preferred,setPreferred]=useState<GameName>(GAME_CODES.fucai3d);
  const [logsOpen,setLogsOpen]=useState(false),logoClicks=useRef({count:0,last:0});
  function activateLogs(){const now=Date.now(),previous=logoClicks.current;const count=now-previous.last>6000?1:previous.count+1;logoClicks.current={count,last:now};if(count>=5){logoClicks.current={count:0,last:0};setLogsOpen(true);}}
  useEffect(()=>{const sync=()=>{const game=recentGame();if(game)setPreferred(game);};sync();window.addEventListener(PREFERENCE_EVENT,sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener(PREFERENCE_EVENT,sync);window.removeEventListener("storage",sync);};},[]);
  useEffect(()=>{const game=resolveGameName(pathname.split("/")[1]);if(game)rememberGame(game);},[pathname]);
  const preferredRoute=GAME_CONFIG[preferred].route;
  return <div className="app-layout">
    <aside className="sidebar">
      <div className="brand"><button type="button" className="brand-mark lucky-brand-mark" aria-label="序数观测幸运标志" onClick={activateLogs}><Image src="/lucky-logo.svg" alt="四叶草与金色星光" width={44} height={44} priority/></button><Link href="/" className="brand-wordmark">序数观测<span className="brand-sub">开奖 · 预测 · 核验</span></Link></div>
      <div className="workspace-label">从这里开始</div>
      <nav aria-label="主要导航" className="primary-nav">
        <Link className={pathname==="/"?"active":""} href="/" title="开奖总览"><Icon name="grid"/>开奖总览</Link>
        <Link className={pathname!=="/"&&!model&&pathname!=="/roadmap"?"active":""} href={preferredRoute} title="历史走势"><Icon name="chart"/>历史走势</Link>
        <Link className={model?"active":""} href={`${preferredRoute}/predict`} title="预测与命中"><Icon name="flask"/>预测与命中</Link>
        <UsageGuide navigation/>
      </nav>
      <div className="workspace-label sidebar-games-label">彩种索引 <span>08</span></div>
      <nav className="game-nav" aria-label="彩种导航">{Object.entries(GAME_CODES).map(([key,name])=><Link key={key} className={pathname.includes(name)||pathname.includes(key)?"selected":""} href={`${GAME_CONFIG[name].route}${model?"/predict":""}`}><span className={`game-dot ${GAME_CONFIG[name].ordered?"purple":""}`}/>{GAME_LABELS[name]}<Icon name="chevron" size={14}/></Link>)}</nav>
      <div className="sidebar-bottom"><span className="research-mark"><Icon name="flask" size={17}/>开奖后自动核对结果</span><p>预测仅供参考。<br/>历史命中不代表下一期表现。</p><div className="flex items-center justify-between"><Link href="/roadmap" className="text-xs">建设进度</Link><ThemeToggle/></div></div>
    </aside>
    <div className="app-main"><header className="topbar"><div className="breadcrumb">工作空间 <span>/</span> <strong>{pathname==="/"?"开奖总览":pathname==="/roadmap"?"建设进度":model?"预测与命中":"历史走势"}</strong></div><div className="topbar-right"><DrawScheduleStatus/><span className="research-badge">统计研究</span><UsageGuide/></div></header>{children}<footer className="app-footer"><span>SEQUENCE LAB · 号码与模型观测</span><span>数据有边界，研究可追溯。</span></footer></div>{logsOpen&&<UserLogsViewer onClose={()=>setLogsOpen(false)}/>}
  </div>;
}
