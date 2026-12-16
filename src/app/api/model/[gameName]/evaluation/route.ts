import {resolveGameName} from "@/lib/constants";
import {checkAdmin} from "@/lib/model/auth";
import {loadModelHistory,readState,runModelCycle} from "@/lib/model/store";
import {archiveExperiment,createExperiment,deployExperiment,evaluationOverview} from "@/lib/model/evaluation-store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=120;
type Context={params:Promise<{gameName:string}>};
export async function GET(request:Request,{params}:Context){
 const game=resolveGameName((await params).gameName);if(!game)return Response.json({error:"未知彩种"},{status:404});
 try{const [history,state]=await Promise.all([loadModelHistory(game),readState(game)]);return Response.json(await evaluationOverview(game,history,state,new URL(request.url).searchParams.get("id")??undefined),{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"暂时无法读取评估记录"},{status:503});}
}
export async function POST(request:Request,{params}:Context){
 const denied=checkAdmin(request);if(denied)return denied;
 const game=resolveGameName((await params).gameName);if(!game)return Response.json({error:"未知彩种"},{status:404});
 try{
  const text=await request.text();if(text.length>4000)return Response.json({error:"请求过大"},{status:413});
  const body=JSON.parse(text);if(!body||typeof body!=="object")throw new Error("请求格式不正确");
  const [history,state]=await Promise.all([loadModelHistory(game),readState(game)]);
  if(body.action==="create")return Response.json(await createExperiment(game,history,state,body.options));
  if(body.action==="advance"){await runModelCycle(game);return Response.json({updated:true});}
  if(typeof body.id!=="string"||body.id.length>100)throw new Error("评估标识不正确");
  if(body.action==="archive")return Response.json(await archiveExperiment(game,body.id));
  if(body.action==="promote"||body.action==="rollback")return Response.json(await deployExperiment(game,body.id,body.revision,history,body.action==="rollback"));
  throw new Error("未知评估操作");
 }catch(error){const message=error instanceof Error?error.message:"评估操作失败";return Response.json({error:/Mongo|ECONN|Topology|timeout/i.test(message)?"评估数据库暂时不可用":message},{status:/Mongo|ECONN|Topology|timeout/i.test(message)?503:400});}
}
