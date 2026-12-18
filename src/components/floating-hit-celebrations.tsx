"use client";
import Link from "next/link";
import {createPortal} from "react-dom";
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type PointerEvent} from "react";
import {GAME_CONFIG,GAME_LABELS} from "@/lib/constants";
import {clampCelebrationPosition,type CelebrationFeed,type FloatingPoint} from "@/lib/model/celebrations";
import {NumberRow} from "./NumberBall";
import {Icon} from "./icon";
const DISMISSED_KEY="sequence:dismissed-hit-celebrations";
function readDismissed():Record<string,number>{
 try{const value=JSON.parse(localStorage.getItem(DISMISSED_KEY)??"{}");if(!value||typeof value!=="object"||Array.isArray(value))return {};return Object.fromEntries(Object.entries(value).filter((entry):entry is [string,number]=>typeof entry[1]==="number"&&Number.isFinite(entry[1])&&entry[1]>Date.now()));}catch{return {};}
}
export function FloatingHitCelebrations({refreshKey=0}:{refreshKey?:number}){
 const [feed,setFeed]=useState<CelebrationFeed|null>(null),[dismissed,setDismissed]=useState<Record<string,number>>({}),[now,setNow]=useState(Date.now()),[currentId,setCurrentId]=useState(""),[position,setPosition]=useState<FloatingPoint>({x:14,y:14}),[duration,setDuration]=useState(0),[interaction,setInteraction]=useState<"floating"|"dragging"|"paused">("floating"),[layout,setLayout]=useState(0),[reduced,setReduced]=useState(false);
 const element=useRef<HTMLElement|null>(null),motionTimer=useRef<number|undefined>(undefined),resumeTimer=useRef<number|undefined>(undefined),frame=useRef(0),initialized=useRef(false),drag=useRef<{id:number;offsetX:number;offsetY:number}|null>(null);
 const live=useMemo(()=>feed?.events.filter(event=>Date.parse(event.expiresAt)>now&&!dismissed[event.id])??[],[feed,dismissed,now]);
 const current=live.find(event=>event.id===currentId)??live[0],visibleId=current?.id;
 const stopMotion=useCallback(()=>{window.clearTimeout(motionTimer.current);window.cancelAnimationFrame(frame.current);},[]);
 const stopAll=useCallback(()=>{stopMotion();window.clearTimeout(resumeTimer.current);},[stopMotion]);
 useEffect(()=>{
  const read=()=>setDismissed(readDismissed());read();
  const onStorage=(event:StorageEvent)=>{if(event.key===DISMISSED_KEY||event.key===null)read();};window.addEventListener("storage",onStorage);
  const onResize=()=>setLayout(value=>value+1),media=window.matchMedia("(prefers-reduced-motion: reduce)"),onMotion=()=>setReduced(media.matches);onMotion();media.addEventListener("change",onMotion);window.addEventListener("resize",onResize);
  return()=>{window.removeEventListener("storage",onStorage);window.removeEventListener("resize",onResize);media.removeEventListener("change",onMotion);stopAll();};
 },[stopAll]);
 useEffect(()=>{
  const abort=new AbortController();void fetch(`/api/model/celebrations${refreshKey?"?fresh=1":""}`,{cache:"no-store",signal:abort.signal}).then(async response=>{if(!response.ok)return;const result=await response.json();if(!abort.signal.aborted){setFeed(result);setNow(Date.now());setCurrentId(previous=>result.events.some((event:{id:string})=>event.id===previous)?previous:result.events[0]?.id??"");}}).catch(()=>{});return()=>abort.abort();
 },[refreshKey]);
 useEffect(()=>{
  if(!live.length)return;const expires=Math.min(...live.map(event=>Date.parse(event.expiresAt))),timer=window.setTimeout(()=>setNow(Date.now()),Math.max(1,expires-Date.now()));return()=>window.clearTimeout(timer);
 },[live]);
 useEffect(()=>{
  if(live.length<2||interaction!=="floating")return;const timer=window.setTimeout(()=>{const index=live.findIndex(event=>event.id===visibleId);setCurrentId(live[(index+1)%live.length].id);},30_000);return()=>window.clearTimeout(timer);
 },[live,visibleId,interaction]);
 useLayoutEffect(()=>{
  if(!visibleId||!element.current)return;const box=element.current.getBoundingClientRect();
  const point=initialized.current?{x:box.left,y:box.top}:{x:innerWidth-box.width-20,y:innerHeight-box.height-20};initialized.current=true;
  setDuration(0);setPosition(clampCelebrationPosition(point,{width:innerWidth,height:innerHeight},box));
  drag.current=null;setInteraction("floating");window.clearTimeout(resumeTimer.current);
 },[visibleId,layout]);
 useEffect(()=>{
  if(!visibleId||interaction!=="floating"||reduced)return;
  let stopped=false;
  const move=()=>{
   const card=element.current;if(stopped||!card)return;const box=card.getBoundingClientRect();
   const target=clampCelebrationPosition({x:14+Math.random()*Math.max(0,innerWidth-box.width-28),y:14+Math.random()*Math.max(0,innerHeight-box.height-28)},{width:innerWidth,height:innerHeight},box);
   const seconds=Math.max(6,Math.min(22,Math.hypot(target.x-box.left,target.y-box.top)/28));setDuration(seconds);setPosition(target);motionTimer.current=window.setTimeout(move,seconds*1000);
  };
  frame.current=window.requestAnimationFrame(move);return()=>{stopped=true;stopMotion();};
 },[visibleId,layout,interaction,reduced,stopMotion]);
 function onPointerDown(event:PointerEvent<HTMLElement>){
  if(!event.isPrimary||(event.pointerType==="mouse"&&event.button!==0)||(event.target instanceof Element&&event.target.closest("button,a")))return;
  event.preventDefault();stopAll();const box=event.currentTarget.getBoundingClientRect();setDuration(0);setPosition({x:box.left,y:box.top});drag.current={id:event.pointerId,offsetX:event.clientX-box.left,offsetY:event.clientY-box.top};setInteraction("dragging");event.currentTarget.setPointerCapture(event.pointerId);
 }
 function onPointerMove(event:PointerEvent<HTMLElement>){
  const active=drag.current;if(!active||active.id!==event.pointerId)return;const box=event.currentTarget.getBoundingClientRect();setPosition(clampCelebrationPosition({x:event.clientX-active.offsetX,y:event.clientY-active.offsetY},{width:innerWidth,height:innerHeight},box));
 }
 function finishDrag(event:PointerEvent<HTMLElement>){
  if(!drag.current||drag.current.id!==event.pointerId)return;drag.current=null;setInteraction("paused");if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);window.clearTimeout(resumeTimer.current);resumeTimer.current=window.setTimeout(()=>setInteraction("floating"),3000);
 }
 function dismiss(){
  const next={...readDismissed()};for(const event of live)next[event.id]=Date.parse(event.expiresAt);setDismissed(next);try{localStorage.setItem(DISMISSED_KEY,JSON.stringify(next));}catch{}stopAll();
 }
 if(!current)return null;
 const rule=GAME_CONFIG[current.game],until=new Date(current.expiresAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
 return createPortal(<aside ref={element} className={`hit-celebration ${interaction==="dragging"?"dragging":""}`} aria-label="预测命中喜报" data-motion={reduced?"stationary":interaction} style={{transform:`translate3d(${position.x}px,${position.y}px,0)`,transition:interaction==="floating"&&!reduced?`transform ${duration}s linear`:"none"}} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}>
 <div className="hit-celebration-heading"><span><Icon name="star" size={17}/>命中喜报</span><button type="button" aria-label="关闭命中喜报" title="关闭当前喜报" onPointerDown={event=>event.stopPropagation()} onClick={dismiss}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button></div>
 <p className="hit-celebration-game">{GAME_LABELS[current.game]} · 第 {current.issue} 期</p><div className="hit-celebration-score"><strong>{current.rate.toFixed(2)}<small>%</small></strong><span>命中 {current.hits}/{current.total} 个号码<small>主号与特别号合计</small></span></div>
 <div className="hit-celebration-numbers"><span>提前留档 · 预测组合 #{String(current.rank).padStart(2,"0")}</span><NumberRow main={current.main} special={current.special} mainMatches={current.mainMatches} specialMatches={current.specialMatches} pad={rule.mainMax>9} size="sm"/></div>
 <div className="hit-celebration-footer"><span>展示至 {until}（北京时间）</span><Link href={`${rule.route}/predict#verification`}>核对明细 <Icon name="chevron" size={12}/></Link></div><p className="hit-celebration-drag-hint">{reduced?"支持拖动 · 已按系统偏好减少动画":"按住左键或触摸拖动 · 松开 3 秒后继续飘动"}</p>
 </aside>,document.body);
}
