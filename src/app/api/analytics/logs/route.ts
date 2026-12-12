import {isIP} from "node:net";
import {checkLogsAdmin} from "@/lib/analytics/auth";
import {queryLogs} from "@/lib/analytics/store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const denied=checkLogsAdmin(request);if(denied){denied.headers.set("Cache-Control","no-store");return denied;}
 const params=new URL(request.url).searchParams,days=Number(params.get("days")??7),page=Number(params.get("page")??1),type=params.get("type")??"",ip=params.get("ip")?.trim()??"",path=params.get("path")?.trim()??"";
 if(![1,7,30,90].includes(days)||!Number.isSafeInteger(page)||page<1||(type!==""&&type!=="page_view"&&type!=="click")||(ip!==""&&ip!=="未知"&&!isIP(ip))||path.length>120)return Response.json({error:"筛选条件不正确"},{status:400,headers:{"Cache-Control":"no-store"}});
 try{return Response.json(await queryLogs({days,page,type:type||undefined,ip,path}),{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"暂时无法读取访问日志，请稍后重试"},{status:503,headers:{"Cache-Control":"no-store"}});}
}
