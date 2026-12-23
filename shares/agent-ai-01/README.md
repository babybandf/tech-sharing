# Agent AI 网页讲稿 · 完整 20 页

按已确认的深色、绿色强调与逐步演示风格独立设计。内容依据 `docs/content/slide-outline.md`，设计记录见 `docs/design/web-slides-full.md`。未参考 PPT 设计或代码。

## 使用

直接打开交付目录 `index.html` 即可离线演示。讲者窗口建议通过本地服务使用：在源目录执行 `npm install`、`npm run dev`，访问 http://127.0.0.1:4173 。

- 右方向键 / 空格：下一步，完成本页后进入下一页；左方向键：回退。
- 底部下拉菜单：跳页；Esc：总览；R：重播；A：本页终态。
- S / 讲稿：独立讲者窗口，包含逐页备注与计时，需要浏览器允许弹窗。
- F：全屏；H：隐藏控制栏。图片上的放大入口可查看原图，Esc 关闭。
- 第 13 页可点击流程节点；第 19 页通过逐步连接 GAP 展示人的作用；第 20 页为照片彩蛋。

全稿 20 页、50 个状态，计划讲述 37 分钟；实际时长需要排练确认。动画支持系统减少动态效果设置。正式分享建议横屏，只共享演示窗口。

## 构建与备份

`npm run build` 从 `pages/01.html` 至 `20.html`、样式、脚本和 `speaker-notes.md` 生成网页。`index.html` 为生成文件。产物写入本目录 `dist/` 与项目 `dist/web-slides/`，依赖、图片及 Handbook PDF 均本地化。外部来源链接需要网络。

项目交付目录另有 `Agent-AI-web-slides-19-pages.pdf` 静态备份。第 5 页合并三张图，第 7 页显示 GUI 全貌，第 13 页停在人工确认，其余采用末态；逐步演示以网页为准。重新导出可访问 `?print-pdf`，启用打印背景。

在线访问：<https://babybandf.github.io/agent-ai-practice-sharing_web/>。

## 证据边界

GUI 图片显示历史版本 0.1.0，不能当作 v0.1.9 截图。Release 与 CI 记录分开呈现。Token 为个人粗略统计，不换算成本。第 13 页返工和接受为分支示意。第 10 页使用已有用途回顾，第 16 页使用精简稿；更具体的个人故事仍需讲者补充。PNG Analyzer 主要体现 Harness 实践。

来源与日期记录在项目大纲、逐字稿及 `references/repo-notes/`。三张 AI 图保留 River、Jing、Eric 的归属与原链接。PNG Handbook PDF 来自 bac1475 快照（133 页）。GUI 来自公开仓库 preview，采集 2026-09-10。Reveal.js 5.2.1，MIT 许可随交付附带。当前仓库用于 GitHub Pages 在线发布 Web slide；源项目与演讲工作文件保留在上级项目仓库。
