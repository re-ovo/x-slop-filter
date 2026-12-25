# Slop Filter

Tampermonkey 脚本在浏览器里折叠 X 时间线和回复。Cloudflare Worker 使用 Hono、D1 和 Cache API 提供投票与名单服务，管理界面使用 React。脚本不调用 X 拉黑接口，不操作你的关注关系，也不使用大模型判断内容。

## 本地运行

使用 Bun 1.4.4 管理依赖和执行项目脚本。Cloudflare CLI 仍需 Node.js 22.19+ 的 22.x LTS 或 24.11+ 的 24.x LTS。请在项目根目录运行以下命令。

```sh
bun install --frozen-lockfile
bun run dev
```

1. 首次启动时如果提示本地数据库迁移，选择 Yes。在浏览器打开 [本地审核后台](http://127.0.0.1:5173/)。
2. 将本地生成的 `dist/slop-filter.user.js` 复制到 Tampermonkey 新脚本编辑器中并保存。本地版标为 Slop Filter (Local)，需要保持本机服务运行。正式版本只通过 Greasy Fork 安装。
3. 刷新 X，在推文或回复上点击「Slop Filter · 反馈」。可投票、撤销、单独屏蔽、始终显示、复制作者 ID。展开按钮只影响这次查看。
4. 后台可搜索用户名或数字 ID，查看近期原帖和操作日志。点击「管理账号」可直接按 ID 加入黑白名单。「自动判断」会取消人工决定。油猴菜单可立即同步或管理个人规则。

不安装扩展也可打开[本地模拟时间线](http://127.0.0.1:5173/test/fixture.html)验证反馈、展开和同步。测试页面模拟油猴 API 和 React 属性，向本地 D1 写入测试票，刷新时重置测试安装标识。该页面不随生产构建发布。

## 如何识别作者

- 在新版 X，从外层 `[role="article"][data-href]` 取用户名与帖子 ID。兼容旧版 `article[data-testid="tweet"]` 的时间链接。
- 在同一容器定位作者本人的个人资料链接，沿 React Fiber 向上最多 15 层查找 `memoizedProps.user.rest_id`。不使用引用作者、头像文件名或回复对象作为标识。ID 在脚本、API 和 SQLite 全程是十进制字符串，避免大整数失真。
- 组件是 X 内部实现，随版本和油猴沙箱而变。取不到 ID 时只提供按用户名的本地操作，不提交社区票，也不会把旧用户名规则自动转移到新 ID。排查时先看反馈菜单是否显示数字 ID。
- 普通浏览只请求公共名单。主动反馈发送目标 ID、用户名、帖子 ID、投票类型和本机随机安装标识。D1 存储标识的 SHA-256 摘要，不保存帖子正文、浏览记录或 X 登录凭证。个人规则留在油猴存储。

## 评分和权限

有效期 90 天，按 UTC 天统计。每个安装标识对同一作者同一帖子可修改或撤销一票。作者评分只取每个标识最近一票，撤销后回退到之前的有效票。帖子独立评分。使用 Wilson 95% 区间下界乘 100。分数衡量社区举报支持度，不能证明内容由 AI 生成。

| 分数    | 处理               |
| ------- | ------------------ |
| 低于 40 | 正常               |
| 40 起   | 提示               |
| 60 起   | 默认折叠           |
| 75 起   | 屏蔽，保留展开入口 |

作者自动屏蔽另需 15 个有效标识，举报票覆盖至少 5 条内容、3 个 UTC 日期，否则降为折叠。个人规则优先，随后是人工决定，最后才是社区规则。白名单同时放行账号和帖子。公共名单只含触发规则的数字 ID 或 ID/帖子 ID 和级别。管理备注和票数不对外公开。

每个安装标识每天最多提交 60 次，撤销不占日配额。每 IP 每分钟在每个 Cloudflare 节点限 30 次，撤销也计入。脚本每 30 分钟同步，边缘缓存最长 60 秒。凌晨 00:05 UTC 清理过期投票，历史操作保留。D1 视图在查询时重新计算评分。

**适合小范围试用。** 安装标识可重置，投票者提供的作者与帖子关联未经 X 核验，无法保证一人一票。公开推广前建议引入验证身份、异常投票复核和申诉流程。公开名单可被下载。管理页目前一次取回全部账号，数据量增长后应做服务端分页和预计算。

## 上线到 Cloudflare

本地不需要登录或创建远端资源。生产环境不接受本地管理员身份。以下步骤会创建资源并发布服务，仅在准备上线时执行。

1. 运行 `bun run cf auth login` 和 `bun run cf auth whoami` 确认目标账号。运行 `bun run cf d1 create --name x-slop-filter`，把返回的数据库 UUID 写入 `cloudflare.config.ts` 的 `DB.id`，替换本地占位值。再运行 `bun run cf d1 migrations apply <实际数据库UUID>`，不要带 `--local`。改变 ID 也会切换本地模拟数据集。
2. 在 Cloudflare Access 创建自托管应用，保护最终域名的 `/api/admin/*`，仅允许你的邮箱。不要覆盖公开的 `/api/list` 和 `/api/vote`。在配置文件里填写 `ACCESS_TEAM`（团队子域名前缀）、`ACCESS_AUD`（此应用的 AUD）、`ADMIN_EMAIL`（允许的邮箱）。Worker 验证 JWT 的签名、签发方、受众、过期时间和邮箱。配置为空时管理 API 拒绝访问。页面外壳公开，数据和操作均需认证。
3. 运行 `bun run check`、`bun run test`、`bun run build`、`bun run cf deploy --dry-run`。确认资源及域名后运行 `bun run deploy`。首次访问在后台点击「管理员登录」。安装 Greasy Fork 正式版后请禁用本地测试版。
4. 不要通过隧道对外暴露本地开发服务。上线前检查日志、追踪采样和资源费用。项目不需要 Worker KV 或额外令牌。

## 通过 Greasy Fork 发布

用户从 Greasy Fork 安装和更新正式脚本。Worker 只提供 API 与管理后台。GitHub 的 `dist` 分支是 Greasy Fork 的同步源。工作流不会部署 Worker，也不需要 Cloudflare 凭据。

### 首次配置

1. 部署 Worker，确认其 `/api/list` 可公开访问。在 [Actions 仓库变量](https://github.com/re-ovo/x-slop-filter/settings/variables/actions) 添加 `SLOP_API_ORIGIN`，填写生产 HTTPS 源，例如 `https://filter.example.org`。地址会写入脚本，不要填令牌、路径或查询参数。
2. 按下方步骤推送首个版本标签。等 [Actions](https://github.com/re-ovo/x-slop-filter/actions/workflows/greasy-fork.yml) 两个任务都成功后，才会有同步源。
3. 登录 Greasy Fork，使用[导入脚本](https://greasyfork.org/zh-CN/import)或新建脚本，设置下方完整 URL 为自动同步源。首次提交需确认介绍、授权和数据用途。请说明名单请求与主动投票发送的字段，见上文。
4. 打开 [Greasy Fork 的 Webhook 设置](https://greasyfork.org/en/users/webhook-info)，按页面指引在 [GitHub Webhooks](https://github.com/re-ovo/x-slop-filter/settings/hooks) 配置对应地址和密钥，选择 JSON 和 Push 事件。不要将密钥提交到仓库。
5. 后续发版后检查 GitHub Webhook 的 Recent Deliveries 与 Greasy Fork 版本历史。Actions 成功只代表同步源已更新。若没有同步，检查返回消息、URL 和版本号，可在 Greasy Fork 手动同步。

同步源地址固定为

```text
https://raw.githubusercontent.com/re-ovo/x-slop-filter/dist/slop-filter.user.js
```

### 发版

从已通过检查的 main 提交打标签。以下以首版为例，之后每次递增版本号。

```sh
git tag v0.1.0
git push origin v0.1.0
```

工作流对 main 的推送和拉取请求只跑验证。推送 `vX.Y.Z` 后，从标签生成 `@version`，按 API 地址配置 `@connect`，生成未压缩的脚本。发布任务单独获取仓库写权限，保留 dist 分支历史。缺少有效地址、标签格式不符、版本倒退或相同版本内容变化都会阻止发布。没有面向 Greasy Fork 的直接上传 API，参见[官方说明](https://greasyfork.org/en/help/api)和[脚本规则](https://greasyfork.org/en/help/code-rules)。

## 开发

格式化和静态检查使用 Vite+ 自带的 `vp fmt` 和 `vp lint`，规则统一在 `vite.config.ts` 中维护。

依赖版本由 `bun.lock` 锁定。使用 `bun add` 或 `bun remove` 管理依赖。项目测试使用 Vitest 的 Workers 环境，请用 `bun run test`。

| 命令                   | 用途                                     |
| ---------------------- | ---------------------------------------- |
| `bun run format`       | 用 Oxfmt 格式化项目                      |
| `bun run format:check` | 只检查格式                               |
| `bun run lint`         | 用 Oxlint 检查代码，警告也会导致命令失败 |
| `bun run lint:fix`     | 自动修复可安全修复的问题                 |
| `bun run typecheck`    | 检查 Worker 和浏览器端类型               |
| `bun run check`        | 依次检查格式、代码质量和类型             |

- `userscript/author.ts` 负责从动态 DOM 识别作者，`userscript/index.ts` 负责界面和本地状态。改动后运行 `bun run script` 并重装脚本。本地脚本输出到 `dist/slop-filter.user.js`，不会提交到 main。
- `src/score.ts` 包含阈值和评分，`src/index.ts` 提供 API 及定时任务，`src/auth.ts` 校验管理员。数据库变更在 `migrations` 中新增迁移。
- `web/` 是后台。生产构建入口为 `bun run build`。

参考 [Cloudflare CLI](https://developers.cloudflare.com/cf/)、[Workers Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)、[Tampermonkey 沙箱](https://www.tampermonkey.net/documentation.php#meta:sandbox)。
