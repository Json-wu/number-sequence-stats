import {schedulerStatus} from "@/lib/scheduler/status";
export const dynamic="force-dynamic";
export async function GET(){try{return Response.json(await schedulerStatus(),{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"暂时无法读取自动调度状态"},{status:503});}}
