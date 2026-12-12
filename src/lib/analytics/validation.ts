import {isIP} from "node:net";
import type {ClientEvent,DeviceInfo} from "./types";
const ID=/^[a-zA-Z0-9_-]{16,80}$/;
export const cleanText=(value:unknown,max=120)=>typeof value==="string"?value.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max):"";
export function cleanPath(value:unknown){
 const text=cleanText(value,1000);if(!text.startsWith("/")||text.startsWith("//"))return "";
 return text.split(/[?#]/)[0].slice(0,240);
}
export function cleanReferrer(value:unknown){try{const url=new URL(cleanText(value,2000));return /^https?:$/.test(url.protocol)?`${url.origin}${url.pathname}`.slice(0,300):"";}catch{return "";}}
export function validateEvents(input:unknown,now=new Date()):ClientEvent[]{
 if(!input||typeof input!=="object"||!Array.isArray((input as {events?:unknown}).events))throw new Error("日志格式不正确");
 const events=(input as {events:unknown[]}).events;if(!events.length||events.length>20)throw new Error("每批需要 1–20 条日志");
 return events.map(value=>{
  if(!value||typeof value!=="object")throw new Error("日志内容不正确");const event=value as Record<string,unknown>;
  if(![event.id,event.visitorId,event.sessionId].every(id=>typeof id==="string"&&ID.test(id)))throw new Error("日志标识不正确");
  if(event.type!=="page_view"&&event.type!=="click")throw new Error("日志类型不正确");
  const path=cleanPath(event.path);if(!path||path.startsWith("/api/"))throw new Error("日志页面不正确");
  const time=new Date(typeof event.occurredAt==="string"?event.occurredAt:"");
  const occurredAt=Number.isFinite(time.getTime())&&Math.abs(time.getTime()-now.getTime())<86_400_000?time.toISOString():now.toISOString();
  return {id:event.id as string,type:event.type,visitorId:event.visitorId as string,sessionId:event.sessionId as string,path,referrer:cleanReferrer(event.referrer),label:event.type==="page_view"?"访问页面":cleanText(event.label)||"未命名操作",target:cleanPath(event.target),occurredAt,viewport:/^\d{2,5}x\d{2,5}$/.test(String(event.viewport))?String(event.viewport):"",model:cleanText(event.model,100)};
 });
}
export function clientIp(headers:Headers){
 // Production reverse proxy MUST overwrite X-Real-IP. For one proxy, the last
 // X-Forwarded-For entry is the socket peer appended by that proxy.
 for(const [source,raw] of [["x-real-ip",headers.get("x-real-ip")],["x-forwarded-for",headers.get("x-forwarded-for")?.split(",").at(-1)]] as const){
  const value=raw?.trim().replace(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/,"$1");if(value&&isIP(value))return {ip:value,ipSource:source};
 }
 return {ip:"未知",ipSource:"unavailable"};
}
export function deviceInfo(userAgent:string,hint=""):DeviceInfo{
 const tablet=/iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent),mobile=/iPhone|iPod|Android.*Mobile|Mobile/i.test(userAgent);
 const os=/iPad|iPhone|iPod/.test(userAgent)?"iOS":/Android/.test(userAgent)?"Android":/Windows/.test(userAgent)?"Windows":/Macintosh|Mac OS X/.test(userAgent)?"macOS":/Linux/.test(userAgent)?"Linux":"未知系统";
 const browser=/MicroMessenger/.test(userAgent)?"微信":/Edg\//.test(userAgent)?"Edge":/OPR\//.test(userAgent)?"Opera":/Chrome\/|CriOS\//.test(userAgent)?"Chrome":/Firefox\/|FxiOS\//.test(userAgent)?"Firefox":/Safari\//.test(userAgent)?"Safari":"未知浏览器";
 const android=userAgent.match(/Android[^;)]*;\s*(?:[a-z]{2}(?:[-_][A-Z]{2})?;\s*)?([^;)]+?)(?:\s+Build\/[^;)]*)?\)/i)?.[1]?.trim();
 const supplied=cleanText(hint,100),model=supplied&&supplied!=="K"?supplied:android&&!/^(K|Mobile|wv)$/i.test(android)?android:/iPhone/.test(userAgent)?"iPhone（具体型号未提供）":/iPad/.test(userAgent)?"iPad（具体型号未提供）":`${os}（型号未提供）`;
 return {kind:tablet?"tablet":mobile?"mobile":"desktop",model,os,browser};
}
export async function readEventBody(request:Request){
 const limit=48_000;if(Number(request.headers.get("content-length"))>limit)throw new Error("日志请求过大");
 const reader=request.body?.getReader();if(!reader)throw new Error("日志内容为空");let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw new Error("日志请求过大");}chunks.push(value);}}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
