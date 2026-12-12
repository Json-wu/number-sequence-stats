import {clientIp,readEventBody,validateEvents} from "@/lib/analytics/validation";
import {recordEvents} from "@/lib/analytics/store";
export const runtime="nodejs";
const rates=new Map<string,{count:number;until:number}>();
export async function POST(request:Request){
 const origin=request.headers.get("origin");
 let sameOrigin=true;try{if(origin)sameOrigin=new URL(origin).host===request.headers.get("host");}catch{sameOrigin=false;}
 if(request.headers.get("sec-fetch-site")==="cross-site"||!sameOrigin)return Response.json({error:"不接受跨站日志"},{status:403});
 let events;try{events=validateEvents(await readEventBody(request));}catch{return Response.json({error:"日志格式不正确或请求过大"},{status:400});}
 const now=Date.now(),key=clientIp(request.headers).ip,bucket=rates.get(key);
 if(bucket&&bucket.until>now){if(bucket.count+events.length>1800)return Response.json({error:"日志发送过于频繁"},{status:429,headers:{"Retry-After":"60"}});bucket.count+=events.length;}else{if(rates.size>=2000){for(const [ip,item] of rates)if(item.until<=now)rates.delete(ip);if(rates.size>=2000)rates.delete(rates.keys().next().value!);}rates.set(key,{count:events.length,until:now+60_000});}
 try{return Response.json({stored:await recordEvents(events,request.headers)},{status:202,headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"日志存储暂时不可用"},{status:503});}
}
