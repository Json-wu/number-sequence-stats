import type {Collection,Filter,MongoClient} from "mongodb";
import {getMongoClient} from "../mongodb";
import {cleanText,clientIp,deviceInfo} from "./validation";
import type {AnalyticsEvent,ClientEvent,LogResult} from "./types";
const indexes=new WeakMap<MongoClient,Promise<Collection<AnalyticsEvent>>>();
async function collection(){
 const client=await getMongoClient(),logs=client.db().collection<AnalyticsEvent>("site_events");
 if(!indexes.has(client))indexes.set(client,logs.createIndexes([{key:{createdAt:-1,_id:-1}},{key:{type:1,createdAt:-1}},{key:{ip:1,createdAt:-1}},{key:{expiresAt:1},expireAfterSeconds:0}]).then(()=>logs).catch(error=>{indexes.delete(client);throw error;}));
 return indexes.get(client)!;
}
export async function recordEvents(events:ClientEvent[],headers:Headers,now=new Date()){
 const logs=await collection(),agent=cleanText(headers.get("user-agent"),700),{ip,ipSource}=clientIp(headers);
 const configured=Number(process.env.ANALYTICS_RETENTION_DAYS??90),days=Number.isFinite(configured)?Math.min(3650,Math.max(1,configured)):90;
 const expiresAt=new Date(now.getTime()+days*86_400_000);
 const result=await logs.bulkWrite(events.map(({id,model,...event})=>({updateOne:{filter:{_id:id},update:{$setOnInsert:{...event,ip,ipSource,userAgent:agent,device:deviceInfo(agent,model||headers.get("sec-ch-ua-model")?.replace(/^"|"$/g,"")||""),createdAt:now,expiresAt}},upsert:true}})),{ordered:false});
 return result.upsertedCount;
}
export async function queryLogs(options:{days:number;page:number;type?:"page_view"|"click";ip?:string;path?:string},now=new Date()):Promise<LogResult>{
 const logs=await collection(),pageSize=25,filter:Filter<AnalyticsEvent>={createdAt:{$gte:new Date(now.getTime()-options.days*86_400_000)},expiresAt:{$gt:now}};
 if(options.type)filter.type=options.type;if(options.ip)filter.ip=options.ip;
 if(options.path)filter.path={$regex:options.path.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),$options:"i"};
 const [total,facets]=await Promise.all([logs.countDocuments(filter),logs.aggregate<{
  counts:{_id:string;count:number}[];visitors:{count:number}[];ips:{count:number}[];actions:{_id:{label:string;path:string};count:number}[];
 }>([{$match:filter},{$facet:{counts:[{$group:{_id:"$type",count:{$sum:1}}}],visitors:[{$group:{_id:"$visitorId"}},{$count:"count"}],ips:[{$match:{ip:{$ne:"未知"}}},{$group:{_id:"$ip"}},{$count:"count"}],actions:[{$match:{type:"click"}},{$group:{_id:{label:"$label",path:"$path"},count:{$sum:1}}},{$sort:{count:-1}},{$limit:6}]}}]).toArray()]);
 const pages=Math.max(1,Math.ceil(total/pageSize)),page=Math.max(1,Math.min(options.page,pages));
 const records=await logs.find(filter).sort({createdAt:-1,_id:-1}).skip((page-1)*pageSize).limit(pageSize).toArray(),stats=facets[0];
 return {records:records.map(record=>({...record,createdAt:record.createdAt.toISOString(),expiresAt:record.expiresAt.toISOString()})),total,page,pages,pageSize,summary:{pageViews:stats?.counts.find(c=>c._id==="page_view")?.count??0,clicks:stats?.counts.find(c=>c._id==="click")?.count??0,visitors:stats?.visitors[0]?.count??0,ips:stats?.ips[0]?.count??0},actions:stats?.actions.map(a=>({...a._id,count:a.count}))??[]};
}
