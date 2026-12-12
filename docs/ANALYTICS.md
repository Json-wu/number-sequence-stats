# 访问与点击日志

## 查看入口

连续点击左上角四叶草 Logo 5 次，打开“用户访问与点击日志”。相邻点击间隔超过 6 秒会重新计数；点击站点名称或“开奖总览”仍可返回首页。

面板使用独立环境变量 `ADMIN_PWD` 设置的管理员密码，无固定长度要求，支持中文和符号，没有默认密码。关闭面板后清除密码，再次打开需要重新输入；密码不写入地址、浏览器存储或埋点日志。未配置或只配置空白字符时，日志采集仍可工作，查看接口保持关闭。原有 `MODEL_ADMIN_TOKEN` 继续用于模型规则和正式留档，不能登录日志面板，日志密码也不能操作模型后台。

在服务器 `.env` 中自行填写密码后，重建 web 容器生效：

```dotenv
ADMIN_PWD=你设置的密码
```

```bash
docker compose up -d --force-recreate web
```

面板提供：

- 当前筛选内的页面访问 PV、浏览器匿名访客 UV、点击次数和 IP 数。
- 最近 24 小时 / 7 天 / 30 天 / 90 天、访问 / 点击类型、完整 IP、页面路径筛选。
- 按接收时间倒序显示，每页 25 条；分页不会改变筛选总数与汇总指标。
- 常见点击、设备型号、系统、浏览器、页面路径，以及可展开的来源、会话和窗口尺寸等详情。

## 采集与存储

页面初次打开和前端路由切换生成 `page_view`；链接、按钮、展开控件和选择框的点击生成 `click`。这是浏览器页面访问与交互日志，不包含健康检查、静态资源、爬虫 HTTP 请求等服务器请求全集；如需这些请求，继续使用 Nginx `access_log`。

客户端每 3 秒合并上报，页面离开时尝试 `sendBeacon`。使用随机访客标识和当前标签页会话标识进行关联；清理浏览器存储后会视为新访客。采集失败不阻塞页面，暂存最多 100 条；网络故障、广告拦截或关闭 JavaScript 可能造成缺失，因此 PV / UV 属于站内使用统计。

日志写入现有 MongoDB 的 `site_events` 集合，首次访问自动创建查询索引与过期索引，无需额外服务。事件按随机事件 ID 幂等写入，重复上报不会重复计数。

服务端记录接收时间、IP、User-Agent、设备和有效的事件字段，不采集表单输入值。地址与来源会移除查询参数和锚点；日志面板自身不产生点击埋点。

默认保留 90 天，可在服务器 `.env` 增加：

```dotenv
ANALYTICS_RETENTION_DAYS=90
```

有效范围 1–3650 天。每条日志写入时确定到期时间，修改配置影响之后写入的记录；到期记录由 MongoDB TTL 后台删除，并立即从查看结果中排除。修改后重建 web 容器。

## 真实 IP 与设备型号

IP 从服务端请求头读取，客户端事件中的 IP 字段不会被采纳。生产环境按 [部署说明](DEPLOYMENT.md)将网站端口绑定到本机回环地址，由可信反向代理覆盖 `X-Real-IP`：

```nginx
proxy_set_header Host $http_host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

优先读取有效 `X-Real-IP`，其次使用 `X-Forwarded-For` 最后一项，均不可用时显示“未知”。以上适用于现有单层 Nginx 代理；若前面还有 CDN 或负载均衡，应在可信代理配置中正确恢复来源 IP，避免把代理节点或可伪造的头当作用户地址。

设备型号优先使用浏览器 Client Hints 的 `model`，否则从 User-Agent 提取。Chrome / Android 在浏览器允许时可提供具体型号；iPhone 通常只能识别设备系列，电脑通常不能提供硬件型号，页面会明确显示“具体型号未提供”。这些信息由浏览器报告，可被更改，不能用于身份验证。[MDN：设备型号与 Client Hints](https://developer.mozilla.org/en-US/docs/Web/API/NavigatorUAData/getHighEntropyValues)

## 接口

| 接口 | 用途 | 权限 |
| --- | --- | --- |
| `POST /api/analytics/events` | 批量访问与点击上报；最多 20 条 / 批、48KB / 请求 | 同源请求；受每进程 IP 限流保护 |
| `GET /api/analytics/logs` | 筛选、分页与汇总 | HTTP Basic，固定用户名 `admin`，密码为 `ADMIN_PWD`；使用 HTTPS |

查看接口禁止缓存，读取不会返回管理员密码。采集限流为每进程每 IP 每分钟最多 1800 条，并限制本地限流表大小；多个 web 副本不共享此限流计数。

## 验证命令

```bash
npm test
MODEL_INTEGRATION_TEST=1 npx tsx --test src/lib/analytics/store.integration.test.ts
npm run build
```

集成测试创建唯一命名的临时数据库，验证幂等、保留期限、汇总、筛选和分页，结束后清理测试库。浏览器验收同样使用独立模拟库。
