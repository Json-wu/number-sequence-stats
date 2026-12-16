import {Icon,type IconName} from "@/components/icon";
export const metadata={title:"建设进度"};
const steps:{title:string;status:string;description:string;icon:IconName}[]=[
 {title:"真实开奖记录与历史统计",status:"已落地 · 八彩种已导入",description:"已支持 8 个彩种适配器、最新开奖、历史记录查询、日期筛选、CSV 导出、频率、奇偶大小分布、和值与遗漏走势。实际入库覆盖以开奖总览为准。",icon:"database"},
 {title:"统一界面与模型工作台",status:"已落地",description:"响应式侧栏、开奖总览、历史分析与模型实验室。六个因子可手动调整，展示归一化权重、号码抽样分布与规则版本。",icon:"grid"},
 {title:"预测留档、核验与反馈学习",status:"已落地 · 积累核验样本",description:"MongoDB 保存不可覆盖的预测快照。新结果入库后核验模型和随机基线，通过概率损失更新因子学习倍率。反馈幂等、版本冲突检查和后台密钥验证已接入。",icon:"refresh"},
 {title:"数据补齐与采集可靠性",status:"已落地 · 待生产运行确认",description:"八彩种按官方时间独立调度，目标结果未取得时每分钟重试；持久化任务、断点恢复和 2026–2027 休市日历已接入。下一步完善来源冲突审计与生产告警。",icon:"layers"},
 {title:"模型比较与严格评估",status:"已落地 · 待前瞻证据",description:"七种方案按相同预算、多种子比较；开发集预先选定候选，历史留出、概率评分和校准分开展示。固定 60 期提前留档前瞻通过门槛后才允许人工晋升，支持版本审计及回滚。",icon:"flask"},
 {title:"生产运维与权限完善",status:"后续迭代",description:"独立管理员账号、会话、操作日志、任务队列、数据库备份、失败告警与来源许可核验。发布前完成生产环境连接、密钥和调度检查。",icon:"check"},
];
export default function Roadmap(){return <main className="page-container"><div className="page-heading"><div><div className="eyebrow">BUILD LOG / DELIVERY PATH</div><h1>让每一步建设都有依据。</h1><p>先把数据与验证链路做实，再用持续积累的结果检验模型。</p></div><span className="badge badge-neutral">实施进度 · 2026.12.16</span></div><div className="notice warning">本页状态描述代码已实现的能力。生产调度是否成功、数据是否及时，以真实运行记录为准；模型尚未证明能稳定超越随机基线。</div><section className="panel">{steps.map(s=><article className="roadmap-step" key={s.title}><span className="step-icon"><Icon name={s.icon} size={19}/></span><div><h3>{s.title}</h3><p>{s.description}</p></div><span className={`badge ${s.status.includes("已落地")?"":"badge-neutral"}`}>{s.status}</span></article>)}</section><section className="panel mt-5"><h2>模型评价口径</h2><p className="mt-4 text-sm leading-8 text-muted">历史回放按时间顺序执行，每一期只使用此前历史。数字型彩种按位置相同计分，球型彩种按集合交集计分。均匀随机对照使用相同候选组数。真实核验只读取当时保存的候选，且仅在保存时间早于实际开奖日期零点时，保守计为提前留档。</p></section></main>;}
