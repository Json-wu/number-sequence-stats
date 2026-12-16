# 序数观测 · Sequence Lab

多彩种真实开奖记录、历史分布与可解释的自适应模型工作台。Next.js 15 / React 19 / TypeScript / MongoDB / Redis / Recharts。

## 当前实现

- 开奖总览：8 个彩种入口，显示实际收录条数、最近入库日期和缺失数据。
- 历史分析：期号搜索、日期筛选、分页、CSV 导出；30 / 100 / 300 / 500 期的频率、奇偶大小、和值、遗漏和按位走势图。
- 模型实验室：历史频率、短期趋势、遗漏间隔、奇偶结构、大小结构、形态转移六因子混合；可视化权重、学习倍率和号码采样分布。
- 规则控制：手动调整因子、窗口、组数、学习率及自适应开关；预览、逐期回放、版本化保存。
- 自动调度：按官方开奖时间分彩种运行，开奖后 1 分钟首查，未取得当期结果每分钟重试；服务器重启后恢复任务，自动入库、核验、学习和留档下一期推荐。
- 命中率曲线：逐期与累计主号/特别号命中比例、整组完全命中率；真实留档和历史回放分别统计，每分钟刷新。
- 逐期命中核验：展开每一期的全部预测组合，命中号码绿色高亮并带勾选；按位彩种严格匹配位置。真实留档与历史回放分别分页，显示主号/特别号命中比例、整组完全命中率及完全命中期次占比，汇总覆盖全部期次。
- 持续反馈：预测与随机基线同时留档；同步后先结算旧预测和学习，再保存下一实际开奖期候选。同一期不覆盖，反馈幂等。

[实施路径、现状与验收标准](docs/IMPLEMENTATION.md)。网站 `/roadmap` 也展示建设进度。

本轮已导入八彩种共 **38,543 期**，最新入库日期为 2026-12-10。数据分来源更新，具体以页面所示为准。

## 启动

```bash
cp .env.example .env.local
npm install
npm run dev
```

打开 <http://localhost:3000>。先配置可用的 MongoDB；Redis 是统计缓存，失败时回退数据库。

彩种页面支持既有中文数据库名称和稳定拼音地址，界面显示正式彩种名称：

| 彩种 | 路径 | 数据库名称（保留兼容） |
| --- | --- | --- |
| 双色球 | `/shuangseq` | 霜色球 |
| 大乐透 | `/daletou` | 大勒头 |
| 福彩 3D | `/fucai3d` | 福采三弟 |
| 七乐彩 | `/qilecai` | 齐勒采 |
| 快乐 8 | `/kuaileba` | 块勒八 |
| 排列三 | `/pailisan` | 排利三 |
| 排列五 | `/pailiwu` | 排利五 |
| 七星彩 | `/qixingcai` | 齐星采 |

模型页面为 `/<彩种>/predict`。

## 环境变量和后台

| 变量 | 用途 |
| --- | --- |
| `MONGODB_URI` | MongoDB 连接串，含数据库名称 |
| `REDIS_URL` | 可选缓存连接，统计缓存 1 小时 |
| `MODEL_ADMIN_TOKEN` | 至少 16 位随机字符，用于保存规则、手动核验和正式留档 |
| `ADMIN_PWD` | 独立的日志管理员密码，自行设置，无固定长度要求；未设置时关闭日志查看 |
| `ANALYTICS_RETENTION_DAYS` | 可选，访问与点击日志保留天数，默认 90 天 |
| `THIRD_PARTY_API_URL` / `THIRD_PARTY_API_KEY` | 公开文本源也失败时的可选采集兜底，须同时配置 |

不配置模型管理员密钥仍可浏览、预览和回放，模型 HTTP 写入关闭。在服务端环境配置 `MODEL_ADMIN_TOKEN` 并重启，将密钥填入工作台的管理员输入框。日志查看单独使用 `ADMIN_PWD`，两者互不替代。凭证仅保留在当前页面内存，使用 HTTPS 访问生产后台。生产前应继续接入独立账号与会话系统。

连续点击左上角四叶草 Logo 5 次可打开日志面板，输入 `ADMIN_PWD` 配置的管理员密码后查看访问 IP、设备、点击、筛选与汇总。采集使用现有 MongoDB，无需额外服务。真实 IP 的代理配置和型号识别限制见 [访问与点击日志](docs/ANALYTICS.md)。

## 数据与模型任务

生产自动化由 Compose 的 worker 服务承担，不依赖网页是否被打开。开奖安排和运维步骤见 [自动调度说明](docs/AUTOMATION.md)。

```bash
# 首次完整导入，或修复旧校验过滤造成的漏期
npm run fetch:history -- --full
# 单彩种补采
npm run fetch:history -- --full --game=shuangseq
# 同步最新一期：清理缓存 → 核验已留档预测 → 学习 → 保存下一期候选
npm run sync:daily
# 不抓数据，直接初始化/推进模型闭环（服务端命令，不需要 HTTP 密钥）
npm run model:cycle
```

主源为体彩官方接口和 500 历史页面；失败时自动使用[乐彩网公开文本下载](https://www.17500.cn/arts/detail-277064.html)，再尝试可选第三方密钥接口。

至少 30 期历史才生成候选。常驻 worker 在历史不足时自动初始化历史和预测；按各彩种官方开奖日期创建持久化任务。未取得目标日期的结果，每次尝试结束 60 秒后重试；停机期间的遗漏日期按顺序补齐，不把旧结果或未来日期当作当期成功。

MongoDB 集合：`draw_results` 为真实开奖，`model_states` 为规则、学习倍率和原子反馈标记，`model_predictions` 为不可覆盖候选及结算。默认使用 v1 初始权重；只有新保存预测的实际结果入库后才执行正式反馈学习。

历史回放独立初始化学习倍率，逐期使用此前历史。模型与均匀随机候选使用相同组数；数字型彩种按位置命中，球型按交集。历史回放不混入真实核验。仅当留档早于实际开奖日期零点（北京时间）时，保守计入“提前留档”。已内置 2026–2027 年官方休市日期；开奖期号以实际数据为准，不机械加一。

`npm run backtest` 命令将修正后的离线结果写入 `backtest_factor_results` 集合，与旧 `backtest_results` 隔离，其结果不进入新工作台。历史回放请使用新工作台。

## 模型比较与严格评估

进入“预测与命中 → 模型比较”，使用 MODEL_ADMIN_TOKEN 冻结计划后，worker 自动积累前瞻对照记录。支持开发集、历史留出、前瞻留档三阶段，以及累计命中曲线、校准图、晋升门槛和回滚审计。没有提前留档的真实证据时不会允许晋升。

## 验证

```bash
npm test
npm run test:integration
npm run build
```

集成测试连接 `.env.local` 的 MongoDB，在唯一命名的 `sequence_model_test_*` 临时数据库运行，并在结束时删除该测试库。覆盖并发核验、重复执行、反馈中断恢复、不可覆盖快照和规则版本冲突。

## 部署

[服务器准备、部署检查与首次验收步骤](docs/DEPLOYMENT.md)。

沿用现有 GitHub Actions → 阿里云 ACR → 服务器 Docker Compose。部署镜像：`crpi-g5p50ww96ven4gi1.cn-shanghai.personal.cr.aliyuncs.com/aivelo/number-sequence-stats:latest`。

GitHub secrets：`ACR_USERNAME`、`ACR_PASSWORD`、`SSH_HOST`、`SSH_USER`、`SSH_PRIVATE_KEY`；可选 `SSH_PORT`（22）、`DEPLOY_PATH`（`/root/workspace/git/number-sequence-stats`）。

服务器准备 `deploy/docker-compose.yml`、`deploy/deploy.sh` 和 `.env`，生产 MongoDB 使用 `172.17.0.1:27017/lottery_stats`。推送 `main` 或手动运行 Deploy to Server 后，宿主机反代 `127.0.0.1:3003`（容器内端口也是 3003）。Compose 同时启动 `web` 和常驻 `worker`。worker 按各彩种开奖时间执行同步与模型闭环，GitHub Sync draws 仅保留手动补同步入口。

## 研究边界

历史特征不保证能够预测随机开奖。旧版回放保留单次确定性随机基线；新增七模型同预算比较、多种子区间、冻结历史留出、边际概率评分与校准，以及固定 60 期提前留档前瞻。达到门槛后可人工晋升并回滚，差值和区间不等于已经证明能提高未来命中。详见 [模型比较与严格评估](docs/MODEL_EVALUATION.md)。本站仅作统计与算法研究，不构成投注建议。
