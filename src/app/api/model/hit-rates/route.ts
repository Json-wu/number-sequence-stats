import {getAllGameHitRates} from "@/lib/model/overview-hit-rates-store";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(request:Request){
 try{return Response.json(await getAllGameHitRates(new URL(request.url).searchParams.get("fresh")==="1"),{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"暂时无法读取各彩种命中率，请稍后重试"},{status:503,headers:{"Cache-Control":"no-store"}});}
}
