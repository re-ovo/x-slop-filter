# Slop Filter

在 X 时间线和回复区折叠或隐藏疑似低质量 AI 内容，不影响你的关注和拉黑列表。

> **AI slop** 指由人工智能生成的低质量数字内容，如图片、视频等。——译自[《剑桥词典》](https://dictionary.cambridge.org/dictionary/english/ai-slop)

本项目也关注过度吹捧 AI、贩卖焦虑、夸大技术能力等低价值内容，无论其是否由 AI 生成。

## 安装与使用

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)，再从 [Greasy Fork 安装 Slop Filter](https://greasyfork.org/zh-CN/scripts/612933-slop-filter)。
2. 刷新 X，点击帖子右上角的漏斗图标，提交或撤销反馈，也可以屏蔽作者或设为始终显示。
3. 内容被误折叠时，点击折叠条上的“误判”即可展开并反馈。
4. 在油猴菜单中管理个人名单或立即同步社区名单。

社区举报达到一定人数后，内容会先提示、再折叠；完全隐藏只来自管理员或你自己的屏蔽。被隐藏的作者仍可在其主页查看和恢复。

个人名单保存在本机。脚本定期获取社区名单，主动反馈时会发送目标作者 ID、用户名、帖子 ID、投票类型和随机安装标识，不上传帖子正文或 X 登录凭证。

## 本地开发

使用 Bun 1.4.4 和 Node.js 24.11+。

```sh
bun install --frozen-lockfile
bun run dev
```

打开[模拟时间线](http://127.0.0.1:5173/test/fixture.html)或[管理后台](http://127.0.0.1:5173/)。在 X 上调试时，将 `dist/slop-filter.user.js` 导入油猴，暂时禁用正式版。

提交前运行 `bun run check` 和 `bun run test`。推送 `vX.Y.Z` 标签会触发脚本发布。

Worker 需单独部署：将 `.env.example` 复制为 `.env.production` 并填写，再运行 `bun run deploy`。缺少任何一项都会中止部署。新增迁移文件时，先运行 `bunx cf d1 migrations apply <D1_ID>` 更新线上数据库。
