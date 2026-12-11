"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GAME_CODES,GAME_CONFIG,GAME_LABELS } from "@/lib/constants";
import { ThemeToggle } from "./theme-toggle";
import { Icon } from "./icon";
export function SiteShell({children}:{children:React.ReactNode}){
  const pathname=decodeURIComponent(usePathname()),model=pathname.endsWith("/predict");
  return <div className="app-layout">
    <aside className="sidebar">
      <Link href="/" className="brand"><span className="brand-mark"><Icon name="layers" size={25}/></span><span>序数观测<span className="brand-sub">SEQUENCE LAB</span></span></Link>
      <div className="workspace-label">数据与研究</div>
      <nav aria-label="主要导航" className="primary-nav">
        <Link className={pathname==="/"?"active":""} href="/"><Icon name="grid"/>开奖总览</Link>
        <Link className={pathname!=="/"&&!model&&pathname!=="/roadmap"?"active":""} href="/fucai3d"><Icon name="chart"/>历史与分布</Link>
        <Link className={model?"active":""} href="/fucai3d/predict"><Icon name="flask"/>模型实验室<span className="nav-tag">LAB</span></Link>
        <Link className={pathname==="/roadmap"?"active":""} href="/roadmap"><Icon name="layers"/>建设进度</Link>
      </nav>
      <div className="workspace-label sidebar-games-label">彩种索引 <span>08</span></div>
      <nav className="game-nav" aria-label="彩种导航">{Object.entries(GAME_CODES).map(([key,name])=><Link key={key} className={pathname.includes(name)||pathname.includes(key)?"selected":""} href={`${GAME_CONFIG[name].route}${model?"/predict":""}`}><span className={`game-dot ${GAME_CONFIG[name].ordered?"purple":""}`}/>{GAME_LABELS[name]}<Icon name="chevron" size={14}/></Link>)}</nav>
      <div className="sidebar-bottom"><span className="research-mark"><Icon name="flask" size={17}/>以数据检验每个假设</span><p>历史分布不代表下一期概率。<br/>所有模型结论以真实核验为准。</p><div className="flex items-center justify-between"><span className="text-xs">研究工作空间</span><ThemeToggle/></div></div>
    </aside>
    <div className="app-main"><header className="topbar"><div className="breadcrumb">工作空间 <span>/</span> <strong>{pathname==="/"?"开奖总览":pathname==="/roadmap"?"建设进度":model?"模型实验室":"历史与分布"}</strong></div><div className="topbar-right"><span className="research-badge">统计研究</span><span className="avatar">S</span></div></header>{children}<footer className="app-footer"><span>SEQUENCE LAB · 号码与模型观测</span><span>数据有边界，研究可追溯。</span></footer></div>
  </div>;
}
