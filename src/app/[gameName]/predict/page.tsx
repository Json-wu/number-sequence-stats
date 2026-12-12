import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {GAME_CONFIG,GAME_LABELS,resolveGameName} from "@/lib/constants";
import {forecast,replay,type Forecast,type ReplayPoint} from "@/lib/model/engine";
import {initialState,loadModelHistory,modelOverview,getVerificationHistory} from "@/lib/model/store";
import {emptyVerificationPage} from "@/lib/model/verification";
import {ModelWorkbench} from "@/components/model-workbench";
import {WorkbenchNav} from "@/components/workbench-nav";
import {Icon} from "@/components/icon";
export const dynamic="force-dynamic";
type Props={params:Promise<{gameName:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{const game=resolveGameName(decodeURIComponent((await params).gameName));return {title:game?`${GAME_LABELS[game]}预测与命中`:"未找到彩种"};}
export default async function PredictPage({params}:Props){
 const game=resolveGameName(decodeURIComponent((await params).gameName));if(!game)notFound();
 let available=true,history:Awaited<ReturnType<typeof loadModelHistory>>=[],overview:Awaited<ReturnType<typeof modelOverview>>={state:initialState(game),snapshots:[],total:0,verified:0,historyCount:0};
 let verification=emptyVerificationPage();
 try{[history,overview,verification]=await Promise.all([loadModelHistory(game),modelOverview(game),getVerificationHistory(game)]);}catch{available=false;}
 let preview:Forecast|null=null,points:ReplayPoint[]=[];
 if(history.length>=30){preview=forecast(game,history,overview.state.rules,overview.state.multipliers,overview.state.revision);points=replay(game,history,overview.state.rules,60).points;}
 return <main className="page-container"><div className="page-heading"><div><div className="eyebrow">开奖前看预测 · 开奖后核对命中</div><h1>预测与命中 <span className="ml-2 inline-block align-middle text-sm font-normal text-muted">{GAME_LABELS[game]}</span></h1><p>参考号码会提前保存，开奖后自动核对。无需手动更新或调整参数。</p></div><Link href={GAME_CONFIG[game].route} className="btn"><Icon name="chart" size={15}/>查看历史分析</Link></div><WorkbenchNav/><ModelWorkbench key={game} game={game} overview={overview} initialPreview={preview} initialReplay={points} initialVerification={verification} sourceIssue={history.at(-1)?.issue??null} sourceDate={history.at(-1)?.date??null} historyCount={history.length} available={available} adminConfigured={(process.env.MODEL_ADMIN_TOKEN?.length??0)>=16}/></main>;
}
