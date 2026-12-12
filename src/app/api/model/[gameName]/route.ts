import { resolveGameName } from "@/lib/constants";
import { checkAdmin } from "@/lib/model/auth";
import { forecast, replay, validateRules } from "@/lib/model/engine";
import { loadModelHistory, modelOverview, readState, runModelCycle, saveRules } from "@/lib/model/store";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Context={params:Promise<{gameName:string}>};
export async function GET(_request:Request,{params}:Context){
  const game=resolveGameName((await params).gameName);
  if(!game)return Response.json({error:"未知彩种"},{status:404});
  try{return Response.json(await modelOverview(game));}catch{return Response.json({error:"暂时无法连接模型数据库"},{status:503});}
}
export async function POST(request:Request,{params}:Context){
  const game=resolveGameName((await params).gameName);
  if(!game)return Response.json({error:"未知彩种"},{status:404});
  try{
    if(Number(request.headers.get("content-length")??0)>16000)return Response.json({error:"请求内容过大"},{status:413});
    const body=await request.json();
    if(body.action!=="preview" && body.action!=="replay"){
      const denied=checkAdmin(request);if(denied)return denied;
    }
    if(body.action==="save")return Response.json(await saveRules(game,body.rules,body.revision));
    if(body.action==="cycle")return Response.json(await runModelCycle(game));
    if(body.action==="preview" || body.action==="replay"){
      const rules=validateRules(body.rules), history=await loadModelHistory(game);
      if(history.length<30)return Response.json({error:"当前彩种历史不足 30 期"},{status:422});
      if(body.action==="replay")return Response.json(replay(game,history,rules,60));
      const state=await readState(game);
      return Response.json({...forecast(game,history,rules,state.multipliers,state.revision),sourceIssue:history.at(-1)?.issue,sourceDate:history.at(-1)?.date});
    }
    return Response.json({error:"未知模型操作"},{status:400});
  }catch(error){
    const message=error instanceof Error?error.message:"模型操作失败";
    if(/Mongo|connect|ECONN|timeout|Topology/i.test(message))return Response.json({error:"模型数据库暂时不可用"},{status:503});
    return Response.json({error:message},{status:400});
  }
}
