"use client";
import { useMemo, useState } from "react";
import { NumberRow } from "./NumberBall";
import { Icon } from "./icon";
export type RecentRow={issue:string;date:string;main:number[];special:number[];sum:number;oddEven:string;sizeRatio:string};
export function RecentTable({rows,pad}:{rows:RecentRow[];pad:boolean}){
  const [page,setPage]=useState(0),[search,setSearch]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState("");
  const filtered=useMemo(()=>rows.filter(r=>(!search||r.issue.includes(search))&&(!from||r.date>=from)&&(!to||r.date<=to)),[rows,search,from,to]);
  const pages=Math.max(1,Math.ceil(filtered.length/15)),current=Math.min(page,pages-1),slice=filtered.slice(current*15,current*15+15);
  function download(){
    const data=[["期号","日期","主号","特别号","和值","奇偶比","大小比"],...filtered.map(r=>[r.issue,r.date,r.main.join(" "),r.special.join(" "),r.sum,r.oddEven,r.sizeRatio])];
    const csv="\ufeff"+data.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8;"})),a=document.createElement("a");a.href=url;a.download="开奖记录.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div><div className="mb-5 flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1"><span className="field-label">搜索期号</span><input className="field w-full" placeholder="输入完整或部分期号" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label><label><span className="field-label">开始日期</span><input className="field" aria-label="开始日期" type="date" value={from} onChange={e=>{setFrom(e.target.value);setPage(0);}}/></label><label><span className="field-label">结束日期</span><input className="field" aria-label="结束日期" type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setPage(0);}}/></label><button className="btn" disabled={!filtered.length} onClick={download}><Icon name="download" size={15}/>导出 CSV</button></div>
  {from&&to&&from>to?<p role="alert" className="mb-3 text-sm text-seal">开始日期不能晚于结束日期。</p>:null}
  <div className="table-scroll"><table className="data-table" style={{minWidth:700}}><thead><tr><th>期号</th><th>开奖日期</th><th>开奖号码</th><th>和值</th><th>奇 : 偶</th><th>大 : 小</th></tr></thead><tbody>{slice.map(row=><tr key={row.issue}><td className="font-mono">{row.issue}</td><td className="text-muted">{row.date}</td><td><NumberRow main={row.main} special={row.special} size="sm" pad={pad}/></td><td>{row.sum}</td><td>{row.oddEven}</td><td>{row.sizeRatio}</td></tr>)}</tbody></table></div>{!slice.length&&<p className="empty-state">没有符合条件的开奖记录</p>}
  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted"><span>共 {filtered.length.toLocaleString()} 条 · 第 {current+1} / {pages} 页 · 每页 15 条</span><div className="flex gap-2"><button className="btn btn-small" onClick={()=>setPage(0)} disabled={!current}>首页</button><button className="btn btn-small" onClick={()=>setPage(Math.max(0,current-1))} disabled={!current}>上一页</button><button className="btn btn-small" onClick={()=>setPage(Math.min(pages-1,current+1))} disabled={current===pages-1}>下一页</button></div></div></div>;
}
