import {resolveGameName} from "@/lib/constants";
import {getVerificationHistory} from "@/lib/model/store";
export const dynamic="force-dynamic";
export async function GET(request:Request,{params}:{params:Promise<{gameName:string}>}){
 const game=resolveGameName((await params).gameName);if(!game)return Response.json({error:"未知彩种"},{status:404});
 const query=new URL(request.url).searchParams,page=Number(query.get("page")??1);
 if(!Number.isSafeInteger(page)||page<1)return Response.json({error:"页码必须为正整数"},{status:400});
 try{return Response.json(await getVerificationHistory(game,page,query.get("verified")==="1"));}catch{return Response.json({error:"暂时无法读取逐期核验记录"},{status:503});}
}
