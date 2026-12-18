import {getCelebrations} from "@/lib/model/celebrations-store";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(request:Request){
 try{return Response.json(await getCelebrations(new URL(request.url).searchParams.get("fresh")==="1"),{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"暂时无法读取命中喜报"},{status:503,headers:{"Cache-Control":"no-store"}});}
}
