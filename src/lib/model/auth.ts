import { timingSafeEqual } from "node:crypto";

export function checkAdmin(request:Request):Response|null {
  const expected=process.env.MODEL_ADMIN_TOKEN;
  if(!expected || expected.length<16)return Response.json({error:"后台尚未启用：请在服务端配置至少 16 位的 MODEL_ADMIN_TOKEN"},{status:503});
  const origin=request.headers.get("origin");
  // Compare public host (reverse proxies may terminate TLS) without trusting an
  // arbitrary forwarded host header supplied by a caller.
  if(origin){let allowed=false;try{allowed=new URL(origin).host===request.headers.get("host");}catch{}if(!allowed)return Response.json({error:"不允许跨站访问后台"},{status:403});}
  const supplied=request.headers.get("authorization")?.replace(/^Bearer /,"")??"";
  const a=Buffer.from(supplied),b=Buffer.from(expected);
  if(a.length!==b.length || !timingSafeEqual(a,b))return Response.json({error:"管理员密钥不正确"},{status:401});
  return null;
}
