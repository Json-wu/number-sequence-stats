import Link from "next/link";
import { NumberRow } from "./NumberBall";
import { GAME_CONFIG,GAME_LABELS } from "@/lib/constants";
import type { CatalogEntry } from "@/lib/catalog";
export function GameCard({entry}:{entry:CatalogEntry}){
  const {name,total,latest}=entry,rule=GAME_CONFIG[name];
  return <article className="game-card"><div className="flex items-center justify-between gap-3"><div className="game-card-top"><span className={`game-symbol ${rule.ordered?"digit":""}`}>{rule.ordered?"数":"彩"}</span><h3>{GAME_LABELS[name]}</h3></div><span className={`badge ${latest?"":"badge-neutral"}`}>{latest?"已收录":"待导入"}</span></div>
    {latest?<><div className="game-meta"><span>第 {latest.issue} 期</span><span>{latest.date}</span></div><NumberRow main={latest.main} special={latest.special} pad={rule.mainMax>9}/></>:<div className="empty-state" style={{padding:"23px 0"}}>尚未导入开奖记录</div>}
    <div className="game-card-footer"><span>历史 {total.toLocaleString("zh-CN")} 期</span><div className="flex gap-4"><Link href={rule.route}>历史分析</Link><Link href={`${rule.route}/predict`}>模型研究</Link></div></div></article>;
}
