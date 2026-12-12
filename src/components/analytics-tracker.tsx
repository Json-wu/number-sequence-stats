"use client";
import {useEffect,useRef} from "react";
import {usePathname} from "next/navigation";
import type {ClientEvent} from "@/lib/analytics/types";
const queue:ClientEvent[]=[],memory=new Map<string,string>();let sending=false,model="",modelReady:Promise<void>=Promise.resolve();
const uuid=()=>typeof crypto.randomUUID==="function"?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(20)),n=>n.toString(16).padStart(2,"0")).join("");
function identity(key:string,session=false){
 try{const storage=session?sessionStorage:localStorage;let id=storage.getItem(key);if(!id||!/^[a-zA-Z0-9_-]{16,80}$/.test(id)){id=uuid();storage.setItem(key,id);}return id;}catch{if(!memory.has(key))memory.set(key,uuid());return memory.get(key)!;}
}
function path(value:string){try{return decodeURIComponent(new URL(value,location.href).pathname).slice(0,240);}catch{return "/";}}
async function flush(beacon=false){
 if(!queue.length||sending)return;
 const batch=queue.splice(0,20);
 if(beacon&&navigator.sendBeacon?.("/api/analytics/events",new Blob([JSON.stringify({events:batch.map(event=>({...event,model:event.model||model}))})],{type:"application/json"})))return;
 sending=true;try{await Promise.race([modelReady,new Promise(resolve=>setTimeout(resolve,350))]);const body=JSON.stringify({events:batch.map(event=>({...event,model:event.model||model}))});const response=await fetch("/api/analytics/events",{method:"POST",headers:{"Content-Type":"application/json"},body,keepalive:true});if(!response.ok&&(response.status>=500||response.status===429))queue.unshift(...batch);}catch{queue.unshift(...batch);}finally{sending=false;if(queue.length>100)queue.splice(100);}
}
function track(type:ClientEvent["type"],label="",target=""){
 if(queue.length>=100)return;
 let referrer="";try{if(document.referrer){const url=new URL(document.referrer);referrer=url.origin+url.pathname;}}catch{}
 queue.push({id:uuid(),type,visitorId:identity("sequence:visitor-id"),sessionId:identity("sequence:session-id",true),path:path(location.href),referrer,label:label.replace(/\s+/g," ").trim().slice(0,120),target,occurredAt:new Date().toISOString(),viewport:`${innerWidth}x${innerHeight}`,model});
 if(type==="page_view")void flush();
}
export function AnalyticsTracker(){
 const pathname=usePathname(),last=useRef("");
 useEffect(()=>{
  const hints=(navigator as Navigator&{userAgentData?:{getHighEntropyValues:(keys:string[])=>Promise<{model?:string}>}}).userAgentData;
  modelReady=hints?.getHighEntropyValues(["model"]).then(info=>{model=info.model??"";}).catch(()=>{})??Promise.resolve();
  const onClick=(event:MouseEvent)=>{
   if(!(event.target instanceof Element)||event.target.closest("[data-analytics-ignore]"))return;
   const element=event.target.closest<HTMLElement>('button,a,summary,[role="button"],select,input[type="checkbox"],input[type="radio"]');if(!element)return;
   const label=element.dataset.analyticsLabel||element.getAttribute("aria-label")||element.getAttribute("title")||element.innerText||element.closest("label")?.innerText||"页面操作";
   track("click",label,element instanceof HTMLAnchorElement?path(element.href):"");
  };
  const onHidden=()=>{if(document.visibilityState==="hidden")void flush(true);},onExit=()=>void flush(true);
  document.addEventListener("click",onClick,true);document.addEventListener("visibilitychange",onHidden);window.addEventListener("pagehide",onExit);
  const timer=setInterval(()=>void flush(),3000);
  return()=>{document.removeEventListener("click",onClick,true);document.removeEventListener("visibilitychange",onHidden);window.removeEventListener("pagehide",onExit);clearInterval(timer);};
 },[]);
 useEffect(()=>{if(last.current===pathname)return;last.current=pathname;track("page_view");},[pathname]);
 return null;
}
