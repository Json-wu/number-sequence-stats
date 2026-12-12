"use client";
import {useEffect,useState} from "react";
import {Modal} from "./modal";
import type {schedulerStatus} from "@/lib/scheduler/status";
type Status=Awaited<ReturnType<typeof schedulerStatus>>;
const dateTime=(value:string)=>new Date(value).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});
export function DrawScheduleStatus(){
 const [status,setStatus]=useState<Status|null>(null),[failed,setFailed]=useState(false),[open,setOpen]=useState(false);
 useEffect(()=>{let active=true;const load=async()=>{try{const response=await fetch("/api/scheduler",{cache:"no-store"});if(!response.ok)throw new Error();const body=await response.json();if(active){setStatus(body);setFailed(false);}}catch{if(active)setFailed(true);}};void load();const timer=setInterval(()=>void load(),30_000);return()=>{active=false;clearInterval(timer);};},[]);
 const label=failed?"调度状态读取失败":!status?"调度状态读取中":status.online?"调度服务在线":"调度服务离线或未启动";
 const state=failed?"error":!status?"loading":status.online?"online":"offline";
 return <><button type="button" className="scheduler-indicator" aria-label={`${label}，查看开奖时间与自动同步`} title={label} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><span className={`scheduler-dot ${state}`} aria-hidden="true"/></button><Modal open={open} onClose={()=>setOpen(false)} title="开奖时间与自动同步" description="北京时间 · 开奖后 1 分钟启动 · 未取得当期结果每 1 分钟重试"><DrawScheduleDetails status={status} failed={failed}/></Modal></>;
}
function DrawScheduleDetails({status,failed}:{status:Status|null;failed:boolean}){
 const rows=status?.games;
 return <section id="automatic-sync"><div className="mb-4"><span className={`badge ${!status?.online||failed?"badge-warning":""}`}>{failed?"状态读取失败":!status?"读取调度状态…":status.online?"调度服务在线":"调度服务离线或未启动"}</span></div>
 {failed&&<p className="mb-3 text-xs text-seal">调度状态暂时不可用，请检查数据库和 worker 容器。</p>}
 {!rows?.length?<p className="schedule-state">双色球 / 3D / 七乐彩 21:15；体彩 21:25；快乐 8 21:30。</p>:<div className="table-scroll"><table className="data-table schedule-table"><thead><tr><th>彩种 / 开奖安排</th><th>当前任务</th><th>上次自动完成</th></tr></thead><tbody>{rows.map(row=><tr key={row.game}><td>{row.name}<br/><span className="text-muted">{row.schedule}</span></td><td>{row.pending?<><span className="badge badge-neutral">{row.pending.status==="processing"?"采集 / 核验处理中":"等待 / 重试"}</span><p className="schedule-state">目标 {row.pending.date} · 已尝试 {row.pending.attempts} 次<br/>下次尝试 {dateTime(row.pending.nextAttemptAt)}</p></>:<span className="schedule-state">{row.error??(row.next?`下次开奖 ${row.next.date} ${row.next.time}`:"等待日历更新")}</span>}{row.pending?.lastError&&<p className="schedule-state">{row.pending.lastError}</p>}</td><td className="text-muted">{row.lastCompleted?<>{row.lastCompleted.date}<br/>第 {row.lastCompleted.issue} 期</>:"尚无自动完成记录"}</td></tr>)}</tbody></table></div>}
 {status?.calendarWarning&&<p className="notice warning">{status.calendarWarning}</p>}<p className="mt-4 text-xs leading-6 text-muted">采集成功后自动核验、反馈学习并留档下一期候选；提前保存的预测保持不变。已配置 2026–2027 年官方休市日，休市期间不创建开奖任务。</p></section>;
}
