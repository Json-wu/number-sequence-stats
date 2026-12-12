import {createHash,timingSafeEqual} from "node:crypto";

export function checkLogsAdmin(request:Request):Response|null{
 const expected=process.env.ADMIN_PWD;
 if(!expected?.trim())return Response.json({error:"日志查看未启用：请在服务端配置 ADMIN_PWD"},{status:503});
 const origin=request.headers.get("origin");
 if(origin){let allowed=false;try{allowed=new URL(origin).host===request.headers.get("host");}catch{}if(!allowed)return Response.json({error:"不允许跨站访问后台"},{status:403});}
 const encoded=request.headers.get("authorization")?.match(/^Basic ([A-Za-z0-9+/]{1,4096}={0,2})$/i)?.[1];
 const decoded=encoded?Buffer.from(encoded,"base64").toString("utf8"):"";
 const supplied=decoded.startsWith("admin:")?decoded.slice(6):null;
 const digest=(value:string)=>createHash("sha256").update(value,"utf8").digest();
 if(supplied===null||!timingSafeEqual(digest(supplied),digest(expected)))return Response.json({error:"管理员密码不正确"},{status:401});
 return null;
}
