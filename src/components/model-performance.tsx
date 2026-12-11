"use client";
import {CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import type {ReplayPoint} from "@/lib/model/engine";
export function ModelPerformance({points}:{points:ReplayPoint[]}){
 if(!points.length)return <div className="empty-state">历史不足，暂无可回放结果</div>;
 return <div style={{height:240,width:"100%",minWidth:0}}><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{top:12,right:10,left:-18,bottom:4}}><CartesianGrid stroke="var(--line)" vertical={false}/><XAxis dataKey="issue" minTickGap={55} axisLine={false} tickLine={false} tick={{fill:"var(--muted)",fontSize:10}}/><YAxis axisLine={false} tickLine={false} tick={{fill:"var(--muted)",fontSize:10}}/><Tooltip contentStyle={{background:"var(--card)",border:"1px solid var(--line)",borderRadius:8,fontSize:12}} labelFormatter={label=>`第 ${label} 期`} formatter={(v,name)=>[Number(v).toFixed(2),name==="model"?"模型平均命中":"随机平均命中"]}/><Line type="linear" dataKey="baseline" stroke="#a8afbf" strokeDasharray="4 4" dot={false} strokeWidth={1.5} isAnimationActive={false}/><Line type="linear" dataKey="model" stroke="#209a85" dot={false} strokeWidth={2} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>;
}
