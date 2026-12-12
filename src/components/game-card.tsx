"use client";
import {useState} from "react";
import Link from "next/link";
import {NumberRow} from "./NumberBall";
import {Modal} from "./modal";
import {Icon} from "./icon";
import {rememberGame} from "@/lib/game-preferences";
import type {BrowseIntent} from "./home-dashboard";
import {GAME_CONFIG,GAME_LABELS} from "@/lib/constants";
import type {CatalogEntry} from "@/lib/catalog";
export function GameCard({entry,intent="draw",favorite=false,onToggleFavorite}:{entry:CatalogEntry;intent?:BrowseIntent;favorite?:boolean;onToggleFavorite?:()=>void}){
 const [open,setOpen]=useState(false);
 const {name,total,latest,prediction}=entry,rule=GAME_CONFIG[name];
 const choose=()=>rememberGame(name);
 const preview=()=>{choose();setOpen(true);};
 return <article className="game-card"><div className="game-card-heading"><div className="game-card-top"><span className={`game-symbol ${rule.ordered?"digit":""}`}>{rule.ordered?"数":"彩"}</span><h3><Link href={intent==="draw"?rule.route:`${rule.route}/predict${intent==="hits"?"#verification":""}`} onClick={choose}>{GAME_LABELS[name]}</Link></h3></div><div className="game-card-badges">{prediction&&<button type="button" className="badge prediction-badge" onClick={preview} aria-haspopup="dialog" aria-expanded={open} aria-label={`预览${GAME_LABELS[name]}下一期已预测号码`}>已预测</button>}<span className={`badge ${latest?"":"badge-neutral"}`}>{latest?"已收录":"待导入"}</span></div></div>
 <div className="card-result-caption"><span>{latest?`最近开奖 · 第 ${latest.issue} 期`:"等待开奖记录"}</span>{onToggleFavorite&&<button type="button" className={`favorite-toggle ${favorite?"selected":""}`} aria-label={`${favorite?"取消关注":"关注"}${GAME_LABELS[name]}`} aria-pressed={favorite} title={favorite?"取消关注":"加入我的关注"} onClick={onToggleFavorite}><Icon name="star" size={17}/></button>}</div>
 {latest?<><div className="game-meta"><span>{latest.date}</span></div><NumberRow main={latest.main} special={latest.special} pad={rule.mainMax>9}/></>:<div className="empty-state" style={{padding:"23px 0"}}>尚未导入开奖记录</div>}
 <div className="card-history-count">已收录 {total.toLocaleString("zh-CN")} 期历史</div>
 <div className="game-card-footer visitor-card-actions">{intent==="draw"?<Link className="card-primary-action" href={`${rule.route}#history`} onClick={choose}>历史开奖<Icon name="chevron" size={14}/></Link>:intent==="hits"?<Link className="card-primary-action" href={`${rule.route}/predict#verification`} onClick={choose}>查看命中记录<Icon name="chevron" size={14}/></Link>:prediction?<button type="button" className="card-primary-action" onClick={preview}>查看 {prediction.groups.length} 组预测<Icon name="chevron" size={14}/></button>:<Link className="card-primary-action" href={`${rule.route}/predict`} onClick={choose}>查看预测进度<Icon name="chevron" size={14}/></Link>}{intent==="hits"?<Link href={rule.route} onClick={choose}>历史走势</Link>:<Link href={`${rule.route}/predict${intent==="draw"?"":"#verification"}`} onClick={choose}>{intent==="draw"?"预测与命中":"核对历史命中"}</Link>}</div>
 {prediction&&<Modal open={open} onClose={()=>setOpen(false)} title={`${GAME_LABELS[name]} · 下一期预测号码`} description={`依据第 ${prediction.sourceIssue} 期 · 规则 v${prediction.revision} · 已留档预览`}><p className="mb-5 text-xs leading-6 text-muted">保存于 {new Date(prediction.generatedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false})}（北京时间） · 共保存 {prediction.totalGroups} 组，本次展示 {prediction.groups.length} 组。</p><div className="prediction-grid prediction-preview-grid">{prediction.groups.map((group,index)=><article className="prediction-item" key={index}><div className="rank"><span>预测 {String(index+1).padStart(2,"0")}</span><span>已留档</span></div><NumberRow main={group.main} special={group.special} pad={rule.mainMax>9}/><p>和值 {group.sum} · 奇偶 {group.oddEvenRatio} · 大小 {group.bigSmallRatio}</p></article>)}</div><div className="prediction-preview-footer"><p>预览来自当前已保存的预测，不会重新生成号码。</p><Link className="btn" href={`${rule.route}/predict`} onClick={()=>setOpen(false)}>查看预测与命中</Link></div></Modal>}
 </article>;
}
