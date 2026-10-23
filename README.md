# 宠医图谱 · VetAtlas

面向实习兽医的犬猫 3D 解剖与临床知识库。线上地址：https://vet.amoroneself.com

- **3D 解剖**：程序化生成的犬、猫（公/母）示意模型，12 个系统、104 个结构，含全身动静脉、门脉、神经与淋巴；可按系统分层、拆解、剖切、只看一个结构，带方位罗盘；无 WebGL 时退回静态图版。
- **疾病库**：200 种常见病（急症 53、尽快处理 67、常规 80），按“概述 → 易感因素 → 症状 → 诊断 → 治疗原则 → 预后 → 实习要点”组织，每种配一张由 3D 模型渲染的受累结构示意图，并与结构双向链接。知识库不收录药物剂量。
- **临床指引**：按 15 种工作场景（接诊分诊、体格检查、化验解读、操作、麻醉、住院、急诊……）组织的指引类型。数据模型、校验、接口和页面都已就绪，**目前还没有发布任何一篇**，导航入口在有内容前自动隐藏。
- **数据**：英国 VetCompass 犬（2016）、猫（2019）初级诊疗患病率为方法学基准（已逐行核对原文），加上美国/北美、澳大利亚、瑞典、日本、中国的保险理赔、主人问卷和连锁医院数据，跨国只比位次不比数值，并附口径说明。
- **临床速查**：生命体征、WSAVA 2024 疫苗程序、体况与肌肉评分、疼痛评分、脱水评估、中毒速查、采血与注射部位、急诊红旗征、CPR、IRIS 分期，共 10 个块。
- **病例助手（AI）**：输入病例描述或问题，可附照片（每个病例最多 10 张，只交给经过真实测试能看图的模型）。左侧列出本站检索到的知识条目，右侧由通义千问（可切换 Google Gemini、DeepSeek）依据这些条目流式回答：照片所见、先排除的急症、可能的诊断、建议的检查、处理建议、还要问主人的问题；追问时只给“根据补充信息更新”。“病例卡”保证多轮对话里第一问、所有补充和照片都不丢。模型自己补充的内容单独标出；回答中的药物剂量一律标为“仅供参考”。站内搜索的第一行永远可以把输入交给病例助手。
- **全站搜索**：`⌘K`；中英文、缩写、症状口语（有同义词表）；“犬/狗/猫”作为物种筛选；名称完全匹配时回车直接打开。
- **每页都有自己的地址**：如 `/disease/gdv`、`/anatomy?s=heart`、`/reference?to=flags`。Worker 给每一页注入标题、描述和 canonical，并提供 `/sitemap.xml`，搜索引擎能收录每个疾病和结构；旧的 `/#/…` 链接自动跳到新地址。

**iOS App**：同一仓库里的手机专用前端（`src/app/`，Capacitor 包成 iOS 工程 `ios/`），与网页共用数据、接口和知识渲染。首页“今天”（继续上次的病例、最近看过、急诊红旗征）；底部悬浮液态玻璃 Dock（今天 · 3D · 疾病 · 速查）和单独的 ✦ 圆球（病例助手）；每个标签有自己的页面栈，左边缘右滑返回；深色、浅色两套配色（跟随系统或手动）。大模型 key 由用户在 App 的“设置”里自己填（只存在本机：钥匙串；重签的安装包没有钥匙串权限时存在 App 自己的受保护存储里；从不使用服务器的 key）。发布物是不签名的 IPA，任何人都可以用自己的证书重签安装。

全部知识条目当前为“待执业兽医审核”状态（0 / 314 已审核）。本站用于学习，不能代替执业兽医的诊断与治疗。

## 架构

```
content/*.yaml（唯一原始数据）
  → npm run check（字段、引用、标记、剂量、与 3D 模型一一对应）
  → npm run build:data → build/kb.sql → Cloudflare D1 vet-atlas-kb
  → Worker：页面（index.html + 这一页自己的标题、描述、canonical）、/sitemap.xml
            /api/*（只读 JSON，边缘缓存 60 s，搜索在内存索引里完成）
            /api/ai/*（检索本站知识 → 服务商流式回答）
            /video/*（字节范围）
  → 浏览器单页应用：真实路径路由；启动取一次 /api/index，各页按需读取；3D 由 three.js 程序化生成
  → iOS App（Capacitor）：同一套接口与知识渲染，手机布局；只读接口跨域开放，AI 只用用户自己的 key
```

合并到 `main` 后由 GitHub Actions 校验、测试、导入 D1、构建、部署。

- 架构细节（路由、接口、搜索排序、AI 流程、数据表、页面契约、耦合点）：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- 维护知识（字段、写作规则、审核、发布、报错速查）：[CONTENT.md](CONTENT.md)
- 视觉与交互规范：[DESIGN.md](DESIGN.md)
- 架构与实现审查（重复逻辑、耦合、业务偏离、优化方案）：[docs/review/2026-10-21-architecture-review.md](docs/review/2026-10-21-architecture-review.md)
- 历史设计与实施计划：[docs/superpowers/](docs/superpowers/)（部分已被代码取代，文首有说明）；数据调研：[docs/research/](docs/research/)

## 开发

```bash
npm install
npm run db:local   # 把 content/ 导入本地 D1（每次改完内容运行一次）
npm run dev        # wrangler dev :8787 + Vite :5173，打开 http://localhost:5173
npm run check      # 知识库校验
npm test           # 单元测试（node:test + node:sqlite）
npm run build      # vite build → dist/
npm run deploy     # 校验 + 测试 + 导入远程 D1 + 构建 + 部署（需 wrangler login）
```

iOS App（需要 macOS + Xcode 27）：

```bash
npm run app:dev    # App 前端开发服务 :5180（数据和 AI 走本地 Worker :8787）
npm run app:ios    # 构建 dist-app/ 并同步进 ios/（之后可用 Xcode 打开 ios/App/App.xcodeproj）
npm run app:ipa    # 不签名的 release/VetAtlas-<版本>.ipa（tools/app-ipa.sh）
```

本地调试 AI：项目根目录建 `.dev.vars`（已在 `.gitignore`），写一行 `AI_MOCK=1`，病例助手返回固定的模拟回答，不调用任何服务商；`AI_MOCK_DELAY=0` 可去掉模拟的打字间隔。

需要 Node ≥ 22.13（测试用到不带实验标志的 `node:sqlite`）；CI 用 Node 24。

## 目录

| 路径 | 内容 |
|---|---|
| `content/` | 知识库：`systems.yaml`、`sources.yaml`、`structures/`、`diseases/`、`topics/`（空）、`reference/`、`epi/`（VetCompass 数据集、犬猫对比、`global.yaml` 位次对照与口径说明、`global/` 各国研究卡片） |
| `kb/` | Node：读取（`load.mjs`）、校验（`validate.mjs`）、生成 SQL（`build.mjs`）、git 日期与版本（`git.mjs`）、`schema.sql` |
| `tools/` | `check.mjs` 校验入口、`build-data.mjs` 生成数据、`dev.mjs` 本地开发、`app-icon.swift` App 图标与启动图、`app-ipa.sh` 打包 IPA、`ios-prime-spm.sh` 预取 Capacitor 的二进制框架、`render.html/.js` 图版与示意图渲染、`video.html/.js` + `encode.sh` 背景视频 |
| `worker/` | Cloudflare Worker：`index.js` 路由、`http.js` 响应与请求辅助、`kb.js` 内存知识库、`api.js` 只读接口与搜索、`pages.js` 页面元数据与 sitemap、`range.js` 视频字节范围、`ai/`（`handler.js` 接口、`models.js` 服务商与模型、`retrieve.js` 检索、`prompt.js` 提示词、`stream.js` 流式客户端）、`extras/cheer.js` 站长彩蛋 |
| `src/main.js`、`nav.js`、`pages.js`、`search.js` | 外壳与路由、不刷新的页面跳转、页面清单与地址规则（与 Worker 共用）、全站搜索弹层 |
| `src/kb.js`、`src/kb/` | 浏览器端数据客户端；与 Node/Worker 共用的模块：文本标记与转义、搜索规范化、BM25、同义词、剂量识别、正文字段清单、中文标签、物种识别、速查块结构 |
| `src/views/` | 各页面：`home`、`anatomy`、`diseases`、`disease`、`guides`、`topic`、`data`、`reference`、`sources`、`ask`、`footer` |
| `src/three/` | 程序化解剖模型（`animal.js`、`detail.js`、`species.js`、`geo.js`）与查看器（`viewer.js`），以及可在 Node 测试的几何/输入/动画/取景逻辑 |
| `src/ai/` | 病例助手前端：`client.js` 流式请求、`history.js` 病例卡与 `photo-rules.js` 照片规则（都与 Worker 共用）、`render.js` 回答渲染、`turn.js` 一轮的显示、`photo.js` 照片压缩、`models.js` 模型选择、`intent.js` 像不像提问、`examples.js` 示例、`session.js` 会话存储 |
| `src/util.js`、`render.js`、`transition.js`、`motion.js`、`images.js`、`charts.js`、`viewerHost.js` | 徽标/链接/富文本、视图渲染保护与新版本刷新、页面过渡、滚动动效、图片路径、ECharts 封装、3D 查看器单例 |
| `src/app/` | iOS App 前端：`main.js` 入口、`router.js`/`tabs.js` 标签与页面栈、`shell.js` Dock 与圆球、`theme.js`/`tokens.js` 深浅两色、`keys.js`/`settings-model.js` 用户自己的 key、`cache.js` 离线缓存、`recent.js` 最近看过、`sheet.js` 底部面板、`views/` 各屏、`styles/` |
| `app/`、`vite.app.config.js`、`capacitor.config.json`、`ios/` | App 的页面入口与构建配置、Capacitor 配置、Xcode 工程（含钥匙串插件 `KeychainPlugin.swift`） |
| `src/extras/` | 站长在搜索里放置的彩蛋内容（信件、鼓励语与名句库）；知识库不依赖这个目录 |
| `public/` | `_headers`、`robots.txt`、系统图版 `img/plates/`、疾病示意图 `img/dx/`、背景视频 `video/`、图标 |
| `tests/` | 单元测试、`helpers/`（D1 模拟、CSS 解析、`wrangler.toml` 变量）、`fixtures/`（最小内容集、指引样例） |
| `docs/` | 架构说明、审查报告、调研、历史设计与计划 |
| `.github/workflows/ci.yml` | 校验与发布 |

## 内容规则

每条知识注明来源（可句内引用 `[@来源id]`，网站显示为上标编号）；能核对原文的数字标注“已核对原文”；知识库不写药物剂量（校验会拦下）；病例助手的回答可以给出剂量，但页面一律标为“仅供参考”，不进入知识库；全部内容目前为“待执业兽医审核”，审核后显示审核人与日期，审核后又有修改会显示“审核后有修改”。
