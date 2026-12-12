import {GAME_CONFIG,type GameName} from "./constants";

export const DRAW_TIMES:Record<GameName,string>={霜色球:"21:15",福采三弟:"21:15",齐勒采:"21:15",块勒八:"21:30",大勒头:"21:25",排利三:"21:25",排利五:"21:25",齐星采:"21:25"};
export const SCHEDULE_SOURCES={fucai:"https://www.sxfc.gov.cn/sy/syttB/index.shtml",sport:"https://www.sxtc.com.cn/",holidays2026:"https://mzj.gz.gov.cn/gzfcw/tzgg/content/post_10657201.html",holidays2027:"https://zhs.mof.gov.cn/zhengcefabu/202612/t20261210_4006271.htm"};
export const CLOSED_RANGES=[
 {start:"2026-02-14",end:"2026-02-23"},{start:"2026-10-01",end:"2026-10-04"},
 {start:"2027-02-04",end:"2027-02-13"},{start:"2027-10-01",end:"2027-10-04"},
];
export const RETRY_MS=60_000;
export const FIRST_FETCH_DELAY_MS=60_000;
export function chinaDate(now:Date):string{return new Date(now.getTime()+8*3600_000).toISOString().slice(0,10);}
export function shiftDate(date:string,days:number):string{return new Date(Date.parse(`${date}T00:00:00Z`)+days*86400_000).toISOString().slice(0,10);}
export function isDrawDate(game:GameName,date:string,extraClosed:readonly string[]=[]):boolean {
 return GAME_CONFIG[game].drawWeekdays.includes(new Date(`${date}T12:00:00+08:00`).getUTCDay()) && !CLOSED_RANGES.some(r=>date>=r.start&&date<=r.end) && !extraClosed.includes(date);
}
export function drawAt(game:GameName,date:string):Date{return new Date(`${date}T${DRAW_TIMES[game]}:00+08:00`);}
export function firstFetchAt(game:GameName,date:string):Date{return new Date(drawAt(game,date).getTime()+FIRST_FETCH_DELAY_MS);}
export function nextScheduledDraw(game:GameName,now:Date,extraClosed:readonly string[]=[]){
 let date=chinaDate(now);
 for(let i=0;i<370;i++,date=shiftDate(date,1))if(isDrawDate(game,date,extraClosed)&&drawAt(game,date)>now)return {date,time:DRAW_TIMES[game],at:drawAt(game,date).toISOString()};
 return null;
}
export function scheduleLabel(game:GameName){const weekdays=GAME_CONFIG[game].drawWeekdays;return `${weekdays.length===7?"每天":"周"+weekdays.map(n=>["日","一","二","三","四","五","六"][n]).join("、")} ${DRAW_TIMES[game]}`;}
export function parseClosedDates(input:string|undefined):string[]{
 if(!input)return [];
 const dates=input.split(",").map(d=>d.trim()).filter(Boolean);
 if(dates.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(`${d}T00:00:00Z`))||new Date(`${d}T00:00:00Z`).toISOString().slice(0,10)!==d))throw new Error("DRAW_EXTRA_CLOSED_DATES 必须为逗号分隔的 YYYY-MM-DD 日期");
 return dates;
}
