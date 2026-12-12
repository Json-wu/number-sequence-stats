import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {cleanPath,clientIp,deviceInfo,readEventBody,validateEvents} from "./validation";
import {checkAdmin} from "../model/auth";
const event=()=>({id:randomUUID(),visitorId:randomUUID(),sessionId:randomUUID(),type:"click",path:"/霜色球?token=secret#details",referrer:"https://example.com/start?key=secret#password",label:" 查看预测 \n ",target:"/霜色球/predict?token=secret",occurredAt:new Date().toISOString(),viewport:"390x844"});
test("analytics: validated events discard query secrets, payload fields and invalid types",()=>{
 const [record]=validateEvents({events:[{...event(),token:"secret",ip:"forged"}]});assert.equal(record.path,"/霜色球");assert.equal(record.target,"/霜色球/predict");assert.equal(record.referrer,"https://example.com/start");assert.equal("token" in record,false);assert.equal("ip" in record,false);
 for(const patch of [{type:"secret"},{path:"https://foreign.test/"},{path:"//foreign.test/"},{path:"/api/analytics/logs"},{visitorId:{$ne:""}},{id:"short"}])assert.throws(()=>validateEvents({events:[{...event(),...patch}]}));
 assert.throws(()=>validateEvents({events:Array.from({length:21},event)}));assert.equal(cleanPath("javascript:alert(1)"),"");
});
test("analytics: IP uses overwritten proxy header, last forwarded peer or explicit unknown",()=>{
 assert.deepEqual(clientIp(new Headers({"x-real-ip":"::ffff:203.0.113.9","x-forwarded-for":"forged, 198.51.100.7"})),{ip:"203.0.113.9",ipSource:"x-real-ip"});
 assert.equal(clientIp(new Headers({"x-forwarded-for":"1.2.3.4, 198.51.100.7"})).ip,"198.51.100.7");assert.equal(clientIp(new Headers({"x-real-ip":"invalid"})).ip,"未知");assert.equal(clientIp(new Headers({"x-real-ip":"2001:db8::1"})).ip,"2001:db8::1");
});
test("analytics: device hints identify Android model without inventing iPhone or desktop hardware",()=>{
 const android="Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36";
 assert.equal(deviceInfo(android,"Pixel 9").model,"Pixel 9");assert.equal(deviceInfo(android).model,"Android（型号未提供）");assert.equal(deviceInfo("Mozilla/5.0 (Linux; Android 12; SM-G991B Build/SP1A) Chrome/120 Mobile Safari/537.36").model,"SM-G991B");
 const iphone=deviceInfo("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17 Mobile Safari/604.1");assert.equal(iphone.os,"iOS");assert.equal(iphone.browser,"Safari");assert.equal(iphone.model,"iPhone（具体型号未提供）");assert.equal(iphone.kind,"mobile");assert.equal(deviceInfo("Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120 Safari/537.36").model,"macOS（型号未提供）");
});
test("analytics: streamed payload limit and admin authorization cannot be bypassed by malformed headers",async()=>{
 await assert.rejects(readEventBody(new Request("http://localhost/api",{method:"POST",body:"x".repeat(48001)})),/过大/);
 const original=process.env.MODEL_ADMIN_TOKEN;process.env.MODEL_ADMIN_TOKEN="test-admin-token-12345678";
 try{assert.equal(checkAdmin(new Request("http://localhost/api",{headers:{host:"localhost",origin:"null",authorization:"Bearer test-admin-token-12345678"}}))?.status,403);assert.equal(checkAdmin(new Request("http://localhost/api",{headers:{host:"localhost"}}))?.status,401);assert.equal(checkAdmin(new Request("http://localhost/api",{headers:{host:"localhost",authorization:"Bearer test-admin-token-12345678"}})),null);}finally{if(original===undefined)delete process.env.MODEL_ADMIN_TOKEN;else process.env.MODEL_ADMIN_TOKEN=original;}
});
