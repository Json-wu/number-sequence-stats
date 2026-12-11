import {getDb} from "@/lib/mongodb";
export const dynamic="force-dynamic";
export const runtime="nodejs";
/** Liveness remains /api/health; deployment readiness requires MongoDB. */
export async function GET(){
 try{
  const db=await getDb();
  await db.command({ping:1});
  await db.collection("draw_results").findOne({},{projection:{_id:1},maxTimeMS:2000});
  return Response.json({ok:true,mongodb:"ready"},{headers:{"Cache-Control":"no-store"}});
 }catch{
  return Response.json({ok:false,mongodb:"unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
