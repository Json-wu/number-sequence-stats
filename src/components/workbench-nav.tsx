"use client";
import {useEffect,useState} from "react";
const sections=[
 {id:"candidates",label:"下期预测"},
 {id:"verification",label:"命中记录"},
 {id:"comparison",label:"模型比较"},
 {id:"performance",label:"历史模拟"},
 {id:"rule-console",label:"进阶设置"},
];
export function WorkbenchNav(){
 const [active,setActive]=useState("candidates");
 useEffect(()=>{const sync=()=>setActive(sections.find(section=>`#${section.id}`===window.location.hash)?.id??"candidates");sync();window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync);},[]);
 return <nav className="tabs" aria-label="预测页面内容">{sections.map(section=><a key={section.id} className={active===section.id?"active":""} href={`#${section.id}`} aria-current={active===section.id?"location":undefined} onClick={()=>setActive(section.id)}>{section.label}</a>)}</nav>;
}
