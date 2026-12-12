import test from "node:test";
import assert from "node:assert/strict";
import {checkLogsAdmin} from "./auth";
import {checkAdmin} from "../model/auth";

function request(password?:string,extra:Record<string,string>={}){
 return new Request("https://example.com/api/analytics/logs",{headers:{host:"example.com",...(password===undefined?{}:{authorization:`Basic ${Buffer.from(`admin:${password}`,"utf8").toString("base64")}`}),...extra}});
}
function withConfig(password:string|undefined,run:()=>void){
 const previousPassword=process.env.ADMIN_PWD,previousModel=process.env.MODEL_ADMIN_TOKEN;
 process.env.MODEL_ADMIN_TOKEN="model-only-token-12345678";if(password===undefined)delete process.env.ADMIN_PWD;else process.env.ADMIN_PWD=password;
 try{run();}finally{if(previousPassword===undefined)delete process.env.ADMIN_PWD;else process.env.ADMIN_PWD=previousPassword;if(previousModel===undefined)delete process.env.MODEL_ADMIN_TOKEN;else process.env.MODEL_ADMIN_TOKEN=previousModel;}
}
test("log password: absent or blank ADMIN_PWD stays disabled even with a model token",()=>{
 for(const password of [undefined,"","   "])withConfig(password,()=>{assert.equal(checkLogsAdmin(request())?.status,503);assert.equal(checkLogsAdmin(request(undefined,{authorization:"Bearer model-only-token-12345678"}))?.status,503);});
});
test("log password: accepts an independently chosen short password and rejects model credentials",()=>{
 withConfig("luck88",()=>{assert.equal(checkLogsAdmin(request("luck88")),null);assert.equal(checkLogsAdmin(request("wrong"))?.status,401);assert.equal(checkLogsAdmin(request())?.status,401);assert.equal(checkLogsAdmin(request(undefined,{authorization:"Bearer model-only-token-12345678"}))?.status,401);assert.equal(checkLogsAdmin(request("model-only-token-12345678"))?.status,401);assert.equal(checkAdmin(request(undefined,{authorization:"Bearer model-only-token-12345678"})),null);assert.equal(checkAdmin(request("luck88"))?.status,401);});
});
test("log password: UTF-8, colon and spaces compare exactly without fixed length rules",()=>{
 withConfig("幸运:88 密码",()=>{assert.equal(checkLogsAdmin(request("幸运:88 密码")),null);assert.equal(checkLogsAdmin(request("幸运:88 密码 "))?.status,401);assert.equal(checkLogsAdmin(request(undefined,{authorization:"Basic !!!"}))?.status,401);});
});
test("log password: cross-site and invalid origins are rejected with correct credentials",()=>{
 withConfig("luck88",()=>{assert.equal(checkLogsAdmin(request("luck88",{origin:"https://other.test"}))?.status,403);assert.equal(checkLogsAdmin(request("luck88",{origin:"null"}))?.status,403);assert.equal(checkLogsAdmin(request("luck88",{origin:"https://example.com"})),null);});
});
