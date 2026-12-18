# 部署检查与服务器准备（2026-12-11）

## 检查结论

代码具备部署基础，可以进入服务器联调；当前不能标记为“生产部署已验证”。

已通过：17 项模型/命中统计测试、独立 MongoDB 集成验证、Next.js 生产构建、Compose 静态配置和部署脚本语法检查。standalone 生产入口、首页及静态资源实测返回 200；数据库正常时 `/api/ready` 返回 200，数据库不可用时返回 503；部署脚本读取 Compose 实际发布端口；生产统一使用宿主机和容器端口 3003。

尚未验证：Linux Docker 镜像实际构建和容器启动（本机 Docker daemon 未运行）、服务器数据库连通性、ACR/SSH 权限、服务器实际同步任务。

项目源码、Dockerfile 和 workflows 现已提交，流水线已进入镜像推送阶段。后续 workflow 修正仍需提交并推送 `main`，新任务才会读取新配置；直接重跑旧失败任务会继续使用原提交。`.env.local` 等真实凭证应继续忽略。

## 一、提前准备的服务器能力

- Linux 服务器，能够运行与构建产物架构一致的 Docker 镜像。现有 Actions 使用 Ubuntu runner 的默认平台，未配置 ARM64 多平台构建；ARM 服务器需先调整构建平台。
- Docker Engine 和 Docker Compose v2 或更高，Docker 服务开机启动。服务器只拉取镜像，不必安装 Node.js、npm 或项目源码。
- `curl`，用于部署后的就绪检查；SSH 用户能够执行 `docker` 和 `docker compose`，并有部署目录写权限。
- 数据持久化的 MongoDB；可复用现有实例。Redis 可选，未配置或不可用时统计回退数据库。
- 宿主机反向代理和域名 HTTPS。站点容器只映射至宿主机 `127.0.0.1`，由反向代理对外提供访问。
- 服务器能出站访问阿里云 ACR、`webapi.sporttery.cn`、`datachart.500.com`、`data.17500.cn` 的 HTTPS。GitHub runner 能通过 SSH 访问服务器。

服务器先执行：

```bash
docker info
docker compose version
command -v curl
docker network inspect bridge --format '{{(index .IPAM.Config 0).Gateway}}'
```

### 数据库地址是最容易出错的配置

本地开发配置使用 `127.0.0.1:27018`，这是电脑上的端口转发，**不能复制到生产容器中**。当前转发还有握手超时，需要恢复后才能从本机读取原数据。

已确认生产 MongoDB 地址为 `172.17.0.1:27017`，数据库名 `lottery_stats`。Redis 保留 `host.docker.internal` 映射；该映射指向 Docker 默认桥接网络的宿主机地址，见 [Docker 网络说明](https://docs.docker.com/compose/how-tos/networking/)。MongoDB/Redis 需监听容器可达的地址，仅绑定宿主机 `127.0.0.1` 时无法通过网桥访问。

按服务器现状选择：

- 数据库运行在宿主机：允许 MongoDB/Redis 监听实际 Docker 网桥可达的宿主机地址，配置应用认证和对应的内网访问范围；不用把数据库端口开放到公网。
- 数据库也运行在 Docker：将网页与数据库加入同一个 Docker network，并以数据库服务名连接；需相应调整 Compose 的 networks。
- 使用云数据库：填写容器可达的内网地址、认证及实例要求的 TLS 参数。

现有数据使用的数据库名是 **`lottery_stats`**。若继续连接同一个实例和库，38,543 期记录及模型快照可以复用；若换新数据库，需要重新采集或迁移，不能只复制网页镜像。应用账号需要该数据库的 `readWrite` 权限，包含索引创建权限，见 [MongoDB 内置角色](https://www.mongodb.com/docs/manual/reference/built-in-roles/)。

## 二、服务器目录与 .env

默认目录：`/root/workspace/git/number-sequence-stats`。普通 SSH 用户应使用有权限的目录，并在 GitHub Secrets 设置相同的 `DEPLOY_PATH`。

```text
/root/workspace/git/number-sequence-stats/
├── docker-compose.yml   # 来自 deploy/docker-compose.yml
├── deploy.sh           # 来自 deploy/deploy.sh
└── .env                # 仅保留在服务器
```

以 `.env.production.example` 为起点，设置以下内容：

```dotenv
# 下面是宿主机数据库场景。端口、认证必须符合服务器实际配置。
MONGODB_URI=mongodb://172.17.0.1:27017/lottery_stats
REDIS_URL=redis://host.docker.internal:6379
APP_PORT=3003
TZ=Asia/Shanghai
MODEL_ADMIN_TOKEN=
ADMIN_PWD=
```

- MongoDB 开启认证时，连接串填写应用账号、URL 编码后的密码和正确的 `authSource`。不要直接使用无认证示例。
- Redis 开启认证时，填写实际认证连接串；不使用 Redis 时可以删除这一项。
- `APP_PORT` 已按服务器要求固定为 3003，映射容器内的 3003 端口；反向代理指向 `127.0.0.1:3003`。
- `MODEL_ADMIN_TOKEN` 至少 16 位；生成独立的生产密钥，不复用本地密钥。可用 `openssl rand -hex 32` 生成后填入。
- `ADMIN_PWD` 为独立的日志查看密码，无固定长度要求，没有默认值。它与模型密钥分别配置；修改后重建 web 容器。
- `THIRD_PARTY_API_URL` 和 `THIRD_PARTY_API_KEY` 可不配；只有官方/500 页面和公开文本源都失败时才使用它们。

```bash
chmod 600 .env
```

不要把真实 `.env` 复制到 Git 或镜像构建目录中。

## 三、GitHub 与 ACR

先确认阿里云 ACR 中已有仓库：

```text
crpi-g5p50ww96ven4gi1.cn-shanghai.personal.cr.aliyuncs.com/aivelo/number-sequence-stats:latest
```

GitHub 仓库的 Settings → Secrets and variables → Actions 中配置：

| Secret | 必需 | 内容 |
| --- | --- | --- |
| `ACR_USERNAME` | 是 | 对上述镜像仓库有推送、拉取权限的用户名 |
| `ACR_PASSWORD` | 是 | ACR 密码 |
| `SSH_HOST` | 是 | 服务器地址 |
| `SSH_USER` | 是 | 部署用户，能使用 Docker 且可写部署目录 |
| `SSH_PRIVATE_KEY` | 是 | 对应服务器 authorized_keys 的私钥全文 |
| `SSH_PORT` | 否 | 默认 22 |
| `DEPLOY_PATH` | 否 | 默认 `/root/workspace/git/number-sequence-stats` |

先准备好 `.env`，再提交源码并推送 `main` 或手动执行 Deploy to Server。Actions 会构建、推送镜像、同步部署文件并使用 `latest` 启动。构建仍保留提交 SHA 标签，便于需要时回滚。未实际检查你的 GitHub Secrets 或服务器配置，因此这些项目不能视为已经完成。

## 四、域名与反向代理

将域名解析到服务器，开放网站使用的 80/443，在现有 Nginx/宝塔/Caddy 中启用 HTTPS，并反代到 `127.0.0.1:APP_PORT`。

Nginx 的 location 示例（添加到实际域名的 HTTPS server 配置；按实际端口修改）：

```nginx
location / {
    proxy_pass http://127.0.0.1:3003;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 90s;
    proxy_buffering off;
}
```

保留请求的 Host 很重要：后台会比较 Origin 与 Host 以拒绝跨站写入。Nginx 默认会改写 Host，因此需要明确设置，见 [Nginx 代理文档](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header)。

访问日志依赖上述可信代理覆盖的 `X-Real-IP` 获取来源地址。新版本自动在现有 MongoDB 建立 `site_events` 集合与过期索引，默认保留 90 天，可通过 `.env` 中的 `ANALYTICS_RETENTION_DAYS` 调整。连点左上角 Logo 5 次并输入 `ADMIN_PWD` 配置的密码可查看日志；详见 [访问与点击日志](ANALYTICS.md)。

## 五、首次启动与验收

Actions 部署后，进入部署目录：

```bash
docker compose ps
docker compose logs --tail=80 web
# 按实际 APP_PORT 修改以下端口
curl -fsS http://127.0.0.1:3003/api/health
curl -fsS http://127.0.0.1:3003/api/ready
```

- `/api/health`：网页进程存活。
- `/api/ready`：MongoDB 连通且可读取开奖记录。数据库不可用时返回 503，部署脚本和容器健康检查以它为准。
- `/api/ready` 不检查历史数据完整性、管理员密钥或采集源，因此还需执行下列验收。

如果是新数据库，首次导入：

```bash
docker compose exec -T web npm run fetch:history -- --full
docker compose exec -T web npm run model:cycle
```

复用已有数据库时先查看页面记录数，不必盲目重建或覆盖数据。

手动验证最新同步链路：

```bash
docker compose exec -T web npm run sync:daily
```

最后在域名页面确认：八彩种记录和日期、模型候选、命中明细可读取；使用生产管理员密钥预览、保存规则与核验。保存规则会生成新版本，只在需要变更规则时执行。

## 六、定时同步与长期运行

生产 Compose 现包含 `web` 和常驻 `worker`。worker 使用相同镜像和 `.env`，不开放端口；按彩种官方开奖时间独立运行。开奖后 1 分钟首次拉取，未取得目标开奖日期的有效号码时，每次尝试结束 60 秒后重试，不设最大尝试次数。结果入库后自动核验旧预测、更新模型权重、保存下一期候选。

任务、每次重试时间与执行租约写入 MongoDB，进程/机器重启后恢复；历史不足时自动导入历史。单彩种顺序补偿停机期间缺失的开奖日期，多副本通过租约防止并发处理。2026–2027 年已按官方公告排除休市日，可用 `DRAW_EXTRA_CLOSED_DATES` 配置额外停开日期。后续年度的官方休市公告需要更新日历。

GitHub Sync draws 已取消每天 22:00 的 schedule，仅保留人工触发补同步。不要再额外配置一分钟的 GitHub cron 或服务器 cron。

升级后执行：

```bash
docker compose pull
docker compose up -d --remove-orphans
docker compose ps
docker compose logs --tail=100 worker
curl -fsS http://127.0.0.1:3003/api/scheduler
```

`/api/scheduler` 返回 worker 心跳、各彩种目标日期、尝试次数和下一次重试时间。顶部“统计研究”左侧的状态圆点可点击查看调度详情。同步与命中率统计会自动刷新。更多细节见 [AUTOMATION.md](AUTOMATION.md)。

容器 `unhealthy` 不等于自动重启；当前部署失败会返回错误，不会自动回滚。回滚可在部署目录使用已知可用的旧 SHA：

```bash
IMAGE_TAG=替换为旧的提交SHA docker compose up -d web
```

## 本轮修正

- Docker 构建排除 `.next-dev` 与 TypeScript 增量缓存。
- 镜像构建先运行 17 项回归测试，再执行生产构建。
- 新增 MongoDB 就绪端点 `/api/ready`。
- 部署脚本从实际端口映射读取端口，兼容 `.env` 中的 `APP_PORT`。
- 移除部署过程中对全局未使用镜像的自动清理，保留回滚镜像。
- GitHub 同步 workflow 增加并发控制，避免手动运行与定时任务同时执行。


## 七、ACR 推送 OCI manifest 错误

如果推送出现 `denied: unknown manifest class for application/vnd.oci.empty.v1+json`，表明目标仓库拒绝了该 OCI 配置类型。BuildKit 的 OCI 构建证明使用这一类型，见 [Docker attestations 说明](https://docs.docker.com/build/metadata/attestations/)。

当前构建步骤采用以下兼容配置。`BUILDX_NO_DEFAULT_ATTESTATIONS` 阻止 Actions 在公开仓库上自动附加 provenance；输出使用 Docker v2 schema 2 和 gzip 层，不再生成带空 config 的 OCI image index：

```yaml
env:
  BUILDX_NO_DEFAULT_ATTESTATIONS: "1"
with:
  platforms: linux/amd64
  provenance: false
  sbom: false
  outputs: type=image,push=true,oci-mediatypes=false,compression=gzip,force-compression=true
```

`outputs` 已包含推送动作，保留 `latest` 与提交 SHA 两个标签，生产仍部署 `latest`。提交 workflow 变更并推送后启动新任务。配置语法已验证；实际 ACR 推送是否成功，以新任务结果为准。

## 模型评估部署补充（2026-12-16）

本轮新增模型比较与固定前瞻流程，需要同时更新 web 和 worker；沿用现有 MongoDB 与 MODEL_ADMIN_TOKEN，无新增环境变量。创建评估时自动建立索引，应用账号应保留 readWrite 和建索引权限。部署后进入彩种预测页“模型比较”，由管理员冻结计划，worker 才会开始积累对照记录。模型管理密钥和日志密码 ADMIN_PWD 继续分别使用。方法、集合和晋升口径见 [MODEL_EVALUATION.md](MODEL_EVALUATION.md)。

## 首页曲线与喜报部署补充（2026-12-18）

全彩种命中率曲线与命中喜报沿用 `model_predictions` 的真实留档，不需要迁移数据、新建集合或增加环境变量。更新镜像后检查首页曲线和 `/api/model/hit-rates`；`/api/model/celebrations` 在没有最近三天合格留档时返回空列表属于正常情况，不应补入模拟喜报。端口 3003、MongoDB 地址及两套管理员凭证配置保持现有值。
