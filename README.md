# River · 个人创作

在线访问：https://babybandf.github.io/tech-sharing/

个人创作（网页、Slide 等）的静态展示仓库，包含列表与宫格两种显示、关键词搜索和分类筛选。

## 发布新作品

1. 在 `shares/<slug>/` 中放入适合公开的静态演示网页及其资源，入口为 `index.html`。资源使用相对路径。
2. 将封面放入 `assets/`。
3. 编辑 `shares.json`，增加记录（标题、ISO 日期、类型 `type`（如 Slide、网页，出现两种以上时自动成为筛选项）、分类、标签、摘要、封面、入口以及可选的附件链接）。时间线自动按日期倒序排列。
4. 执行 `node --test tests/catalog.test.cjs` 检查搜索功能，运行 `python3 -m http.server 8000` 后访问 http://localhost:8000/ 预览。
5. 提交并推送 main 分支，GitHub Pages 从 main 根目录部署。

更新已有分享时替换对应目录的发布文件即可。请保留第三方署名及许可证。演示源文件、内部材料与录像可继续在独立的源项目中维护。

首页主标题的字体 `assets/fonts/title.woff2` 是只含「记录与分享」五个字的子集，修改标题文字时需从马善政毛笔楷书（Ma Shan Zheng）重新生成，否则新字会回退为系统字体。

## 版权

© 2026 River，原创内容保留所有权利。第三方内容按各自许可使用。详见 [版权与素材声明](copyright.html)。
