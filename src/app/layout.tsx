import type { Metadata } from "next";
import { BackToTop } from "@/components/back-to-top";
import { ThemeProvider } from "@/components/theme-provider";
import { SiteShell } from "@/components/site-shell";
import { AnalyticsTracker } from "@/components/analytics-tracker";
import "./globals.css";
export const metadata:Metadata={title:{default:"开奖总览 · 序数观测",template:"%s · 序数观测"},description:"多彩种开奖记录、历史分布与可解释的自适应模型实验室。"};
export default function RootLayout({children}:{children:React.ReactNode}){
  return <html lang="zh-CN" suppressHydrationWarning><body><ThemeProvider><AnalyticsTracker/><SiteShell>{children}</SiteShell><BackToTop/></ThemeProvider></body></html>;
}
