# 宠医图谱 · 架构说明

> 以代码为准，核对日期 2026-10-22。改了架构请同步改这里；改内容字段请改 [CONTENT.md](../CONTENT.md)；改视觉规则请改 [DESIGN.md](../DESIGN.md)。

## 1. 一张图

```
content/*.yaml ──(kb/load → kb/validate)──▶ npm run check      ← 本地 + GitHub Actions 每次 push
      │
      └─(kb/build + kb/git)──▶ build/kb.sql ──(wrangler d1 execute)──▶ Cloudflare D1 vet-atlas-kb
                                                                              │
                        ┌─────────────────────────────────────────────────────┘
                        ▼
              Cloudflare Worker（worker/index.js，只接管 run_worker_first 列出的路径）
                ├─ /、/diseases、/disease/*、/anatomy … 页面：index.html + 这一页自己的 <head>（worker/pages.js）
                ├─ /sitemap.xml   全部页面与条目地址（worker/pages.js）
                ├─ /api/*         只读 JSON（worker/api.js）：边缘缓存 60 s；搜索在 Worker 内存索引里完成
                ├─ /api/ai/*      病例助手（worker/ai/）：检索本站知识 → 通义千问 / Gemini / DeepSeek 流式回答
                ├─ /api/ai/cheer  站长彩蛋（worker/extras/）
                └─ /video/*       视频字节范围（worker/range.js，Safari 需要 206）
                        │
              其余文件（打包后的 JS/CSS、图片、字体、robots.txt）→ 静态资源 dist/
                        │
                        ▼
              浏览器单页应用（src/main.js）：真实路径路由；启动取一次 /api/index，各页按需取详情；3D 由 three.js 程序化生成
```

“纯逻辑”模块同时跑在 Node（构建、校验、测试）、Worker 和浏览器里，它们都在 `src/kb/`、`src/ai/` 和 `src/pages.js`，不碰 DOM、不碰 D1。依赖方向只有一个：`worker/` 和 `kb/` 可以引用这些同构模块，反过来不行；Worker 不引用任何页面或视图文件。

## 2. 目录与职责

| 路径 | 运行环境 | 职责 |
|---|---|---|
| `content/` | 数据 | 唯一原始数据。`systems.yaml`（12 个系统）、`sources.yaml`（分级 + 来源）、`structures/`（104）、`diseases/`（200）、`topics/`（0，目录占位）、`reference/`（10 个速查块）、`epi/`（VetCompass 两个数据集、`compare.yaml`、`global.yaml` 数字卡片/位次对照/口径说明、`global/` 各国研究卡片） |
| `kb/` | Node | `load.mjs` 读取并汇总 YAML 错误；`validate.mjs` 校验；`build.mjs` 生成行与 SQL；`git.mjs` 最后更新日期、数据版本、“审核后有修改”；`schema.sql` |
| `src/kb/` | 同构 | `text.js` 三种标记与唯一的 HTML 转义 `esc`；`normalize.js` 搜索规范化；`rank.js` BM25；`synonyms.js` 口语同义词；`dose.js` 剂量识别；`fields.js` 每类条目的正文字段与顺序；`guards.js` 形状判断；`labels.js` 物种/性别/类型/紧急度/指引场景的中文名；`species.js` 物种识别与“犬/猫”拆分；`reference-blocks.js` 10 个速查块的数据形状 |
| `src/ai/` | 同构 + 浏览器 | 同构：`history.js` 病例卡、`photo-rules.js` 照片规则。浏览器：`client.js` 流式请求、`render.js` 回答渲染、`turn.js` 一轮的显示、`photo.js` 照片压缩、`models.js` 模型选择框、`intent.js` 像不像提问、`examples.js` 示例、`session.js` 会话存储键与“交给病例助手” |
| `src/pages.js` | 同构 | 页面清单（路径、标题、描述、哪些页面显示一个条目）、地址解析、canonical 规则、条目的地址 |
| `src/` 其余 | 浏览器 | `main.js` 外壳与路由；`nav.js` 不刷新的页面跳转；`search.js` 全站搜索弹层；`kb.js` 数据客户端；`util.js` 徽标/链接/富文本/来源列表；`render.js` 视图渲染保护与“新版本刷新一次”；`transition.js`、`motion.js`、`images.js`、`charts.js`、`viewerHost.js`；`views/` 各页面；`three/` 3D |
| `src/extras/` | 同构 | 站长彩蛋：`search-notes.js`（信件与鼓励语的页面部分）、`quotes.js`（名句库、书单、兜底文案）。知识库的任何部分都不依赖这个目录 |
| `worker/` | Cloudflare Worker | `index.js` 路由；`http.js` 响应、安全头、来源检查、限长读取请求体；`kb.js` D1 行与内存搜索索引；`api.js` 只读接口；`pages.js` 页面元数据与 sitemap；`range.js` 视频；`ai/` 病例助手；`extras/cheer.js` 站长彩蛋接口 |
| `tools/` | Node / 浏览器 | `check.mjs` 校验入口（同时构建 4 个 3D 模型取结构 id）、`build-data.mjs` 生成 `build/kb.sql`、`dev.mjs` 本地开发、`render.html/.js` 图版与示意图、`video.html/.js` + `encode.sh` 背景视频 |
| `public/` | 静态 | `_headers`、`robots.txt`、`img/plates`（24 张系统图版）、`img/dx`（200 张疾病示意图）、`video/`（5 段循环视频）、图标 |
| `tests/` | Node | `node --test`，35 个文件；`helpers/d1.mjs` 用 `node:sqlite` 模拟 D1，`helpers/css.mjs` 解析样式表，`helpers/vars.mjs` 读取 `wrangler.toml` 的变量；`fixtures/content-min` 最小内容集 |
| `docs/` | 文档 | 本文；`review/` 审查报告；`research/` 数据调研；`superpowers/` 历史设计与实施计划（部分已被代码取代，文首有说明） |

## 3. 内容到数据库

### 3.1 读取与校验（`npm run check`）

1. `loadContent('content')` 读全部 YAML。任何语法错误（Tab 缩进、重复键、缺空格的冒号、`.yml` 扩展名）汇总成 `ContentError`，每条带 `文件:行号`，一次报全。
2. `tools/check.mjs` 对犬/猫 × 公/母构建 4 个 3D 模型，收集每个部件的 `id → system`，并检查顶点有限。
3. `validate(c, { modelIds, allBlocks: true, reviewChanged })`：
   - 每种类型一张 `SCHEMA` 表（字段名 → 类型，`?` 可选）；未知字段、缺字段、类型不符都报错。物种、紧急度、指引场景的合法值就是 `src/kb/labels.js` 里各表的键。
   - 关系：结构 ↔ 疾病、`figure.structures`、`related`、`sources`、句内 `[@来源]`、`[[链接]]` 都必须存在；id 全站唯一且等于文件名。
   - 文本：只允许 `**粗体**`、`[@来源, 位置]`、`[[id|文字]]`；不允许 HTML；疑似剂量报错；指引每段每条必须有句内引用。
   - 速查块：`src/kb/reference-blocks.js` 规定 10 个块各自 `data` 的形状，缺块或缺键报错；`data` 里不允许标记。速查页按同一张表逐块渲染，测试保证两边的块一致。
   - 数据页：VetCompass 行的百分比与置信区间、研究卡片按 `kind` 的行格式、位次对照的列数与单元格格式、数字卡片 `kpis` 的字段、`sampleNote` 与 `compare.yaml` 的 `note` 的标记与引用。
   - 3D：每个结构条目必须在模型里，且系统一致；模型里的部件也必须有条目。
   - 警告（不阻断）：未被引用的来源、仅有条目级引用、红旗征链接到非急症、已审核后又有提交。

### 3.2 生成与导入（`npm run build:data` → `db:local` / `db:remote`）

`kb/build.mjs` 把内容压成 12 张表，`toSQL` 输出 `DROP TABLE … ; CREATE …; INSERT …`（不含事务，D1 文件导入不接受显式事务），每次发布全量重建，所以改表结构不需要迁移。

| 表 | 内容 |
|---|---|
| `entries` | 四种条目共一张表：索引列 + `body`（其余字段的 JSON）+ `search_text`（规范化后的可搜文本，字段间以 `\u0001` 分隔）+ 审核列 + `updated_at`、`changed_after_review` |
| `links` | `sd` 结构–疾病（两侧声明取并集）、`rel` 指引的关联 |
| `systems`、`tiers`、`sources` | 系统、来源分级、来源（含 `cited_by` 被引用条目数，数据页算一次） |
| `citations` | 每条目的参考文献编号：句内引用按出现顺序，再补条目级 `sources` |
| `epi_datasets`、`epi_rows`、`epi_compare` | VetCompass 犬 2016 / 猫 2019 的精确与分组诊断（含 `sample_note` 样本说明）、犬猫对比 |
| `epi_studies`、`epi_global` | 各国研究卡片（整条 YAML 存为 JSON）；`epi_global` 的键：`kpis` 数字卡片、`ranks` 位次对照、`notes` 口径说明、`compareNote` 犬猫对比图下的结论 |
| `meta` | `version`（git 短哈希，content 有改动时加 `-dirty`，非仓库为 `local`）、`builtAt`、`counts`、`review` 统计 |

构建时还做三件内容层做不了的事：疾病示意图补全物种与性别；结构–疾病链接双向合并；`updated_at` 取该文件最后一次提交日期（未提交的算今天）。

## 4. Worker

### 4.1 路由（`worker/index.js`）

`wrangler.toml` 的 `run_worker_first` 列出进 Worker 的路径：`/api/*`、`/video/*`、`/sitemap.xml`，以及 `src/pages.js` 里的每个页面（`/`、`/anatomy`、`/diseases`、`/disease/*`、`/guides`、`/topic/*`、`/data`、`/reference`、`/sources`、`/ask`）。测试保证这份列表和页面清单一致。其余路径由 Cloudflare 直接从 `dist/` 返回（找不到的路径回退到 `index.html`）。

| 路径 | 处理 | 缓存 |
|---|---|---|
| `/api/ai/cheer` | `handleCheer`（`worker/extras/cheer.js`） | 不缓存 |
| `/api/ai/*` | `handleAi`，流式 | 不缓存 |
| `/api/*` | `handleApi(url, env.DB)`，GET 先查 `caches.default` | 成功 `public, max-age=60`（缓存命中时也重新设为 60 秒，否则区域的“浏览器缓存 TTL”会把它改成 4 小时），失败 `no-store` |
| `/video/*` | `serveRange`：整段读入后按 `Range` 切片返回 206 | 7 天 |
| `/sitemap.xml` | `sitemap` | 1 小时 |
| 页面（GET/HEAD） | `servePage` | `max-age=0, must-revalidate` |
| 其他 | `env.ASSETS.fetch` | 由 `_headers` 决定 |

所有 Worker 响应补 `nosniff` 与 `referrer-policy`（`http.js` 的 `secure`），页面 HTML 另加 `frame-ancestors 'self'` 与 `X-Frame-Options`。内部异常统一返回 JSON `{ error: 'server_error' }`（500）。站点只在 `vet.amoroneself.com` 提供服务（`workers_dev = false`）。

### 4.2 页面与 sitemap（`worker/pages.js`）

页面本身仍是单页应用的 `index.html`，Worker 只换掉 `<head>` 里的几项，让搜索引擎和链接预览看到每一页自己的信息：

- `<title>`、`description`、`og:title`、`og:description`、`og:url`，以及 `<link rel="canonical">`。
- 显示单个条目的页面（`/disease/:id`、`/topic/:id`、`/anatomy?s=:id`）用条目名称做标题，用去掉标记的概述（≤ 150 字）做描述；其余页面用 `src/pages.js` 里的标题和描述。
- canonical 只保留能定位内容的部分（`/disease/gdv`、`/anatomy?s=heart`），去掉 `?sp=`、`?to=` 等视图状态，并一律用 https（本机除外）。
- 不存在的疾病或指引返回 404，加 `noindex`，不给 canonical；3D 页不认识的 `?s=` 与页面一样忽略。
- D1 出错时照常返回页面，只用通用标题。
- `/sitemap.xml` 列出各页面（没有指引时不列指引页）和每个有自己页面的条目（疾病、指引、结构），带最后更新日期；速查块是 `/reference` 的一节，不单独列出。`public/robots.txt` 指向它。

### 4.3 只读接口（`worker/api.js`、`worker/kb.js`）

`worker/kb.js` 持有 D1 查询辅助、行到条目对象的转换（`indexEntry`、`fullEntry`）和内存索引（`entryIndex`），供接口、页面元数据和 AI 检索共用。`db` 只需要 D1 的 `prepare().bind().all()/first()`，所以测试里用 `node:sqlite` 的同形封装直接跑同一份代码。

| 接口 | 返回 |
|---|---|
| `GET /api/meta` | 版本、构建时间、条目计数、审核统计 |
| `GET /api/index` | 启动索引：全部条目的轻量字段 + 系统 + 链接对 |
| `GET /api/entry/:id` | 完整条目 + 按编号排好的参考文献 + 关联条目 |
| `GET /api/list/:type` | 列表卡片字段，`type` ∈ `disease`、`topic`、`structure`。疾病卡片带 `search`（该条目规范化后的搜索文本），疾病库的筛选框直接用它 |
| `GET /api/sources` | 分级说明 + 全部来源（含被引用次数） |
| `GET /api/epi` | VetCompass 两个数据集（含 `sampleNote`）+ 犬猫对比与 `compareNote` + 数字卡片 `kpis` + 各国研究卡片 + 位次对照 + 口径说明 |
| `GET /api/reference` | 10 个速查块（含各块的参考文献） |
| `GET /api/search?q=` | 全站搜索，按类型分组，每组最多 20 条，带命中片段；完全匹配名称/别名的条目标 `exact` |

**搜索怎么排**（`search()`）：

1. `splitSpecies`（`src/kb/species.js`）：查询里单独的“犬/狗/猫”变成物种筛选而不是字面词；“猫腹泻”拆出物种字，“猫瘟”两字词保留。疾病库的筛选框用同一个函数。
2. `terms()` 拆词（最多 5 个，每个 ≤ 32 字），要求每个词都出现在 `search_text` 里（内存里匹配，不读 D1）。
3. 命中条目分四档：名称/别名完全等于查询（`exact`）→ 名称或别名包含 → 英文/拉丁名包含 → 概述或 `keywords` 包含 → 其余正文。同档内按 BM25 相关度，再按 `order`。
4. 同时命中的条目不足 3 条时（整句病例描述），按相关度补足最多 12 条。
5. 分组顺序跟随各组最佳档位；片段取第一个命中词前后各 24 字。

**内存索引**（`entryIndex(db)`）：每个 D1 实例、每次发布（`version + builtAt`）只建一次；并发冷启动共用同一个 Promise，失败不缓存。内容：BM25（中文按字二元组、英文/数字按整词）+ 名称匹配器（整个名称或别名出现在问题里加分；英文缩写只按整词）+ 口语同义词扩展。

### 4.4 病例助手（`worker/ai/`）

| 接口 | 说明 |
|---|---|
| `GET /api/ai/config` | `{ enabled, models: [{ id, label, group, vision }], default }`。模型清单只在 `wrangler.toml` 的 `AI_MODELS`（`id:显示名,…`），代码里没有第二份；只列出服务商密钥已设置的；`gemini/` 前缀走 Google，`deepseek/` 走 DeepSeek，其余走阿里云百炼；`vision` 由 `AI_VISION` 决定；第一个可用模型是默认 |
| `POST /api/ai/chat` | 请求 `{ messages, model, think, images? }`，响应 SSE：`meta` → `thinking` → `delta` → `done`（`{}` 或 `{ truncated }`）或 `error` |

**边界**（站长决定不设口令、不限次数）：`Origin` 必须是本站（本地开发时 `tools/dev.mjs` 给 Worker 设 `LOCAL_DEV=1`）；每条消息 ≤ 2,000 字；≤ 100 条消息；文字部分 ≤ 256 KB；照片规则见 `src/ai/photo-rules.js`（≤ 10 张、每张 ≤ 400 KB、JPEG/PNG/WebP data URL，页面和 Worker 共用），整个请求 ≤ 6 MB；超限直接拒绝。选了不能看图的模型而带了照片 → 400 `model_cannot_see`。

**一次回答的流程**（`handleAi`）：

1. `trimHistory(messages)`（`src/ai/history.js`，页面和 Worker 共用）：保留第一问、之后所有提问（总量 ≤ 6,000 字）、最近 2 轮回答（各 ≤ 4,000 字）。
2. `retrievalText` + `retrieve()`：用病例的全部提问检索内存索引，取 8 条（非疾病条目最多 2 条；问题只提到一种物种时，另一物种的病权重 × 0.3），每条压成以 `[[id]]` 开头、≤ 900 字的纯文本。D1 出错时照常回答，只是没有参考条目。
3. `buildMessages`（`prompt.js`）：系统提示词 + 【病例卡】（含照片）+ 最后一问前拼上【本站资料】。
4. `streamChat`（`stream.js`）：三家都走 OpenAI 兼容的 `/chat/completions`，差异只在 `PROVIDERS[].body(think)`；HTTP 状态映射成 `auth`、`quota`、`busy`、`bad_request`、`upstream`，断开为 `interrupted`，只思考没回答为 `empty`；`finish_reason` 为 `length`/`content_filter` 时 `done` 带 `truncated`。
5. 日志只记错误码、HTTP 状态、模型和服务商的说明（前 300 字），不记问题、回答、照片和密钥。
6. `AI_MOCK=1`（本地 `.dev.vars`）时不调用服务商，返回固定的模拟回答；`AI_MOCK_DELAY` 控制速度。

### 4.5 视频（`worker/range.js`）

静态资源不处理 `Range`，而 Safari/iOS 只有拿到 206 才播放视频。视频都 ≤ 3 MB，Worker 整段读出再切片，越界返回 416。

## 5. 前端

### 5.1 路由与页面（`src/main.js`、`src/nav.js`、`src/pages.js`）

- 地址是真实路径：`/disease/gdv`、`/anatomy?sp=cat&s=heart`、`/reference?to=flags`。`parsePath()` 把地址分成页面、条目 id 和参数；`ROUTES` 按页面懒加载视图模块，键与 `src/pages.js` 的页面清单一致（测试保证）。
- 旧的 `/#/…` 地址（收藏或分享的链接，或在已打开的标签页里输入）自动换成对应路径。
- 站内链接是普通的 `<a href="/…">`：左键单击时由 `main.js` 拦下，用 `navigate()` 换地址并渲染，不刷新页面；新标签页、下载、外站链接交给浏览器。页面自己处理的链接先 `preventDefault`（速查页目录、引用角标）。代码里的跳转（图表点击、搜索结果）也调 `navigate()`。
- 页面只改自己的状态（3D 当前结构、病例助手）时调 `replaceURL()`，路由知道地址仍是当前页，canonical 随之更新。后退/前进时只有片段变化不重新渲染。
- 每个历史条目记住滚动位置（`history.scrollRestoration = 'manual'`），后退/前进回到原处；否则 `?to=` 指定滚到页面的哪一节或哪条参考文献。
- `boot()` 请求一次 `/api/index`；`api.*` 按会话记忆成功结果；15 s 无响应按断网处理。
- 视图模块的契约：可选的 `title(r, data)`（没有就用 `src/pages.js` 里的标题）、可选的 `load(r)`、`render(el, r, data)`、可选的 `update(r)`、可选的 `destroy()`。`renderView` 捕获渲染异常换成错误页。
- 加载超过 150 ms 才显示“正在加载…”；`load` 404 → 404 页，其余失败 → “数据暂时无法加载 + 重试”。
- 发布新版本后，旧标签页按需加载的分包会 404：`reloadForNewVersion()`（`render.js`）整页刷新一次，60 s 内只刷一次。路由和 3D 页共用这一个函数。
- 页面切换用 View Transitions，不支持或减少动态效果时退化为 CSS 进场。

### 5.2 全站搜索弹层（`src/search.js`）

`⌘K` / `Ctrl+K` / `/` 打开，`role="combobox"` + `listbox`，打开时页面其余部分 `inert`。输入 150 ms 去抖后请求 `/api/search`。第一行永远是“问 AI：「…」”：选中后文字经 `sessionStorage` 交给病例助手（`src/ai/session.js`），不放进地址，防止别的网站用链接消耗 AI 调用。完全匹配时预选那一条，否则按 `looksLikeAsk()` 决定预选 AI 行还是第一条结果。搜索失败时保留 AI 行并提示。站长彩蛋见 §6.5。

### 5.3 页面（`src/views/`）

| 地址 | 模块 | 数据 | 要点 |
|---|---|---|---|
| `/` | `home.js` | `epi`、`reference`（都可缺） | Hero 视频循环、四个入口、12 系统图版、VetCompass 前 8 位（条形图刻度按数据取整）、红旗征前 6 条 |
| `/anatomy?sp&sex&s&sys` | `anatomy.js` | 索引 + 按需 `entry` | 三栏：图层/结构列表、3D 舞台、详情面板；结构列表的查找与全站搜索同样不分全半角、大小写和标点；只存在于某物种/性别的结构自动切模型；无 WebGL 时显示静态图版 |
| `/diseases` | `diseases.js` | `list/disease` | `filterDiseases()` 用服务器给的搜索文本和 `splitSpecies` 筛选，规则与全站搜索一致；每页 24 张卡 + 滚动加载 |
| `/disease/:id` | `disease.js` | `entry` + `epi`（可缺） | 编号章节、示意图、3D 入口、VetCompass 卡、审核状态、上一条/下一条 |
| `/guides`、`/topic/:id` | `guides.js`、`topic.js` | `list/topic`、`entry` | 按 15 种场景分组；目前没有内容时显示“正在编写” |
| `/data` | `data.js` | `epi` + `reference` + `sources` | VetCompass 精确/分组切换、犬猫对比、各国研究卡片、位次对照热力表、口径说明、生命体征范围。顶部数字卡片、样本说明、对比图结论、来源行、生命体征的来源都来自内容和来源表，代码里不写数字 |
| `/reference?to=` | `reference.js` | `reference` | `SECTIONS` 每个块一个渲染函数，按内容的 `order` 依次渲染，节号、目录、脚注、参考文献统一处理 |
| `/sources` | `sources.js` | `sources` | 方法四步 + 按分级列出来源 |
| `/ask` | `ask.js` | `ai/config` | 见 §5.5 |

### 5.4 3D（`src/three/`、`src/viewerHost.js`）

- 全站一个 `AnatomyViewer`（`getViewer()` 懒加载 three 分包并创建；失败不缓存），页面 `mount/unmount`。系统清单由调用方传入（`kb.systems`，即 `content/systems.yaml`），查看器里没有第二份。
- `buildAnimal(species, sex)`（`animal.js`、`detail.js`）从 `species.js` 的地标参数程序化生成部件 `{ id, sys, geo, color, kind }`。
- 不依赖 WebGL 的几何逻辑（`layout.js`、`input.js`、`anim.js`、`fit.js`）有 Node 测试。
- 只在画面有变化时渲染；切模型前预编译着色器；WebGL 上下文丢失时遮住舞台，恢复后重建。
- `tools/render.js`、`tools/video.js` 复用同一个查看器渲染图版、示意图和视频。

### 5.5 病例助手前端（`src/views/ask.js`、`src/ai/`）

- 对话状态属于模块：离开页面后回答继续流入，每 60 ms 存进 `sessionStorage`（键在 `src/ai/session.js`），回来时接上。存储格式不对时丢弃；存不下时先去掉照片再存，再不行就清掉。
- 照片在浏览器里压到长边 ≤ 1024、JPEG、略低于 Worker 的单张上限；带照片时自动切到能看图的模型。
- 流式绘制只重绘正在写的一行；`renderAnswer` 只允许 `###`、列表、`**`、`[[id]]`，其余转义；`[[id]]` 只对本次参考条目变成链接；“【模型补充】”之后进灰框；没检索到条目时整段进框；含剂量的行加“剂量仅供参考”并在顶部显示用药提示。

### 5.6 动效与无障碍

`motion.js`：滚动进场、数字滚动、图片淡入，全部遵守 `prefers-reduced-motion`。页面广泛使用 `aria-pressed`、`role="status"`、`aria-busy`、`inert`、焦点恢复；样式规则有对应测试。

## 6. 横切关注点

### 6.1 共享模块

| 模块 | 用在 | 作用 |
|---|---|---|
| `src/kb/text.js` | 构建、校验、Worker、浏览器 | 标记解析、错误检测、去标记、渲染；唯一的 `esc` |
| `src/kb/normalize.js` | 构建、Worker、浏览器 | 全半角/大小写/标点统一；查询拆词 |
| `src/kb/rank.js`、`synonyms.js` | Worker | BM25 与口语同义词 |
| `src/kb/dose.js` | 校验、浏览器 | 剂量识别 |
| `src/kb/fields.js` | 校验、构建、Worker | 每种条目正文的字段与顺序（引用编号、搜索片段、AI 上下文） |
| `src/kb/guards.js` | 读取、校验、字段清单 | `isRecord`、`isStr` |
| `src/kb/labels.js` | 页面、Worker、校验 | 物种、性别、条目类型、紧急度、指引场景的中文名；校验接受的取值就是这些键 |
| `src/kb/species.js` | Worker、页面 | 文字提到哪个物种；搜索里的“犬/狗/猫”拆成物种筛选 |
| `src/kb/reference-blocks.js` | 校验、速查页（测试对照） | 10 个速查块的数据形状 |
| `src/ai/history.js` | Worker、浏览器 | 病例卡：截断、组消息、检索文本 |
| `src/ai/photo-rules.js` | Worker、浏览器 | 照片格式、张数、大小 |
| `src/pages.js` | Worker、浏览器 | 页面清单、地址解析、canonical、条目地址 |
| `src/extras/quotes.js` | Worker、浏览器 | 站长彩蛋的数据 |

### 6.2 缓存层次

浏览器会话内存（`kb.js`）→ Cloudflare 边缘缓存（`/api/*` 60 s）→ Worker 隔离实例内存（搜索索引，按发布版本失效）→ D1。新内容合并后约 1 分钟内全站可见。页面 HTML 不缓存（它引用的打包文件名每次发布都会变）。

### 6.3 安全

- 静态资源：`_headers` 给 `frame-ancestors 'self'`、`X-Frame-Options`、`nosniff`、`Referrer-Policy`；Worker 响应补齐后两项，页面 HTML 四项都有。没有 `script-src` 级别的 CSP（模板大量用内联 `style=`）。
- 所有 HTML 都由字符串模板拼接，输入统一经 `esc()` / `renderText()` 转义；AI 回答不执行任何 HTML；Worker 注入 `<head>` 的内容同样转义。
- AI 接口只接受本站 `Origin`；密钥只在 Worker secrets；不记录内容；照片不落盘。只读接口公开，无鉴权。

### 6.4 配置一览

| 名称 | 类型 | 作用 |
|---|---|---|
| `DB` | D1 绑定 | 知识库 |
| `ASSETS` | 静态资源绑定 | `dist/` |
| `run_worker_first` | `wrangler.toml` | 进 Worker 的路径，须与 `src/pages.js` 一致 |
| `DASHSCOPE_API_KEY` / `GEMINI_API_KEY` / `DEEPSEEK_API_KEY` | secret | 三家服务商；设了哪家才显示哪家的模型 |
| `AI_MODELS` | var | 可选模型 `id:显示名,…`（唯一的模型清单），第一个可用的是默认 |
| `AI_VISION` | var | 能看照片的模型 id（按真实测试填写） |
| `DASHSCOPE_BASE_URL` / `GEMINI_BASE_URL` / `DEEPSEEK_BASE_URL` | var（可选） | 覆盖服务商地址 |
| `CHEER_MODEL` | var（可选） | 站长彩蛋用的模型，默认 `qwen3.7-plus` |
| `AI_MOCK`、`AI_MOCK_DELAY` | `.dev.vars` | 本地模拟回答及其速度 |
| `LOCAL_DEV` | 仅 `tools/dev.mjs` 传入 | 本地 Worker 接受 localhost 页面的 AI 请求 |

### 6.5 站长彩蛋（`src/extras/`、`worker/extras/cheer.js`）

全站搜索里输入特定短语时不搜索，而是显示站长放置的内容：一封信，或两段文字（第一段由通义千问现写，第二段是模型写的经典语句或书评，失败时退回内置名句库）。`POST /api/ai/cheer` 每次发两个并行请求，首个请求 7 s 未回再发一次，20 s 封顶，用 `DASHSCOPE_API_KEY`。这部分单独成目录，只共用服务商客户端（`worker/ai/models.js`、`stream.js`）和请求辅助（`worker/http.js`），知识库和病例助手都不依赖它。

## 7. 开发、测试、发布

```bash
npm install
npm run db:local        # content/ → build/kb.sql → 本地 D1（.wrangler/state）
npm run dev             # tools/dev.mjs：wrangler dev :8787（--var LOCAL_DEV:1）+ Vite :5173（/api 代理到 8787）
npm run check           # 内容校验 + 3D 一一对应
npm test                # node --test tests/**/*.test.mjs
npm run build           # vite build → dist/（three、echarts 单独分包）
npm run deploy          # check → test → db:remote → build → wrangler deploy
```

`npm run dev` 里页面由 Vite 提供（深层路径回退到 `index.html`），`<head>` 是通用的；要在本机看到 Worker 注入的 `<head>` 和 sitemap，先 `npm run build`，再单独 `npx wrangler dev`，打开 http://localhost:8787。

GitHub Actions（`.github/workflows/ci.yml`）：每次 push / PR 跑 `check`、`test`、`vite build`；push 到 `main` 且配置了 `CLOUDFLARE_API_TOKEN` 时再 `db:remote` → `vite build` → `wrangler deploy`，同一分支的发布串行。

## 8. 仍需两处一起改的地方

| 一处 | 另一处 | 校验是否覆盖 |
|---|---|---|
| `content/structures/*.yaml` 的 id 与 `system` | `src/three/animal.js`、`detail.js` 的 `add(id, sys, …)` | ✓ `npm run check` |
| `src/kb/reference-blocks.js` 的块与键 | `src/views/reference.js` 的 `SECTIONS` 如何读取各键 | ✓ 块的集合由测试对照；键的读取需人工对照 |
| `src/pages.js` 的页面 | `src/main.js` 的 `ROUTES`、`wrangler.toml` 的 `run_worker_first` | ✓ 测试 |
| `worker/ai/handler.js` 的 SSE 事件 | `src/views/ask.js` / `src/ai/turn.js` 的处理 | 仅测试覆盖 |
