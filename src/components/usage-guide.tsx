"use client";
import {useState} from "react";
import {Modal} from "./modal";
import {Icon} from "./icon";
export function UsageGuide({navigation=false}:{navigation?:boolean}){
 const [open,setOpen]=useState(false);
 return <><button type="button" className={navigation?"guide-nav":"guide-trigger"} onClick={()=>setOpen(true)} aria-label="打开使用指南" aria-haspopup="dialog" aria-expanded={open} title="使用指南"><Icon name="help" size={navigation?20:18}/><span>使用指南</span></button><Modal open={open} onClose={()=>setOpen(false)} title="第一次来？从这三件事开始。" description="无需注册，也不用调整参数。选择你关注的彩种就能查看。"><div className="guide-steps">{[{icon:"grid" as const,title:"查最新开奖",text:"首页卡片直接展示最近一期号码。点击“历史开奖”，可查询期号、日期和历史走势。"},{icon:"flask" as const,title:"看下期预测",text:"卡片出现“已预测”，表示下一期参考号码已经保存。点击即可预览，不会重新抽取号码。"},{icon:"check" as const,title:"核对命中情况",text:"实际开奖后，系统自动核对已保存的预测。绿色并带勾的是命中号码，曲线展示逐期表现。"}].map(s=><div className="guide-step" key={s.title}><span className="guide-step-icon"><Icon name={s.icon}/></span><div><h3>{s.title}</h3><p>{s.text}</p></div></div>)}</div><div className="guide-faq"><h3>你可能还想知道</h3><details><summary>我需要手动刷新或调整模型吗？</summary><p>不需要。开奖结果、下期预测和核验记录由系统自动更新。调整规则属于进阶功能，普通浏览可以跳过。</p></details><details><summary>“真实留档”和“历史回放”有什么区别？</summary><p>真实留档使用当时已经保存的预测核对实际开奖；历史回放用旧数据重建预测，用于模拟比较。两者分开统计，回放不当作实际预测成绩。</p></details><details><summary>为什么有些彩种没有“已预测”？</summary><p>当前还没有生成与最新开奖对应的下一期预测。系统会自动处理；你可以先查看历史开奖，稍后再来。</p></details><details><summary>能否保证预测命中？</summary><p>不能。历史分布与模型预测只供参考，历史命中也不代表下一期表现。</p></details></div><p className="guide-tip">点击彩种卡片上的星标，可把常看的彩种加入“我的关注”。关注只保存在当前浏览器。</p></Modal></>;
}
