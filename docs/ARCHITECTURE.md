# 宠医图谱 · 架构说明

> 以代码为准，核对日期 2026-10-23。改了架构请同步改这里；改内容字段请改 [CONTENT.md](../CONTENT.md)；改视觉规则请改 [DESIGN.md](../DESIGN.md)。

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
                ├─ /api/ai/*      病例助手（worker/ai/）：检索本站知识 → 通义千问 / Gemini / DeepSeek / Claude 流式回答
                ├─ /api/ai/cheer  站长彩蛋（worker/extras/）
                └─ /video/*       视频字节范围（worker/range.js，Safari 需要 206）
                        │
              其余文件（打包后的 JS/CSS、图片、字体、robots.txt）→ 静态资源 dist/
                        │
                        ▼
              浏览器单页应用（src/main.js）：真实路径路由；启动取一次 /api/index，各页按需取详情；3D 由 three.js 程序化生成
              iOS App（src/app/main.js → dist-app/ → Capacitor ios/）：同一套接口和知识渲染，手机布局；跨域读取，AI 只用用户自己的 key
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
| `src/app/` | 浏览器（iOS App） | App 的前端，见第 7 节。只引用共享模块和网页的视图模块（复用它们的加载与渲染），网页不引用它 |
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

**跨域（给 iOS App）**：只读接口 `/api/*`（GET）在命中、未命中和出错时都带 `Access-Control-Allow-Origin: *`（数据本来公开；边缘缓存只按网址区分，按来源区分会把网页那份缓存原样发给 App）。AI 接口只对 `capacitor://localhost`（和本地开发的 localhost）回显来源，`OPTIONS` 预检返回 204 并允许 `content-type, x-ai-key`（`worker/http.js` 的 `aiCors`、`AI_PREFLIGHT`）。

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
| `GET /api/ai/config` | `{ enabled, models: [{ id, label, group, provider, vision }], default, catalog }`；`catalog` 是 `AI_MODELS` 的全部模型（不看服务器有没有 key），App 用它按用户填了 key 的服务商筛选。模型清单只在 `wrangler.toml` 的 `AI_MODELS`（`id:显示名,…`），代码里没有第二份；只列出服务商密钥已设置的；`gemini/` 前缀走 Google，`deepseek/` 走 DeepSeek，其余走阿里云百炼；`vision` 由 `AI_VISION` 决定；第一个可用模型是默认 |
| `POST /api/ai/chat` | 请求 `{ messages, model, think, images? }`，响应 SSE：`meta` → `thinking` → `delta` → `done`（`{}` 或 `{ truncated }`）或 `error` |
| `POST /api/ai/check` | `{ provider }` + 请求头 `x-ai-key` → `{ ok }` 或 `{ ok: false, code: auth \| quota \| busy \| upstream \| network }`：读服务商的模型列表（不产生对话费用），没有该接口（404）时发一次 1 个 token 的对话 |

**用户自己的 key**（`worker/http.js` 的 `userKey`）：请求头 `x-ai-key` 有值时只用它（可以用服务器没设 key 的那家模型）；来源是 App 而没带 key → 401 `key_required`，**从不回落到服务器的 key**；网页照旧用服务器的 key。彩蛋接口同理（App 没带百炼的 key 时 401，页面显示内置的两段话）。

**边界**（站长决定不设口令、不限次数）：`Origin` 必须是本站（本地开发时 `tools/dev.mjs` 给 Worker 设 `LOCAL_DEV=1`）；每条消息 ≤ 2,000 字；≤ 100 条消息；文字部分 ≤ 256 KB；照片规则见 `src/ai/photo-rules.js`（≤ 10 张、每张 ≤ 400 KB、JPEG/PNG/WebP data URL，页面和 Worker 共用），整个请求 ≤ 6 MB；超限直接拒绝。选了不能看图的模型而带了照片 → 400 `model_cannot_see`。

**一次回答的流程**（`handleAi`）：

1. `trimHistory(messages)`（`src/ai/history.js`，页面和 Worker 共用）：保留第一问、之后所有提问（总量 ≤ 6,000 字）、最近 2 轮回答（各 ≤ 4,000 字）。
2. `retrievalText` + `retrieve()`：用病例的全部提问检索内存索引，取 8 条（非疾病条目最多 2 条；问题只提到一种物种时，另一物种的病权重 × 0.3），每条压成以 `[[id]]` 开头、≤ 900 字的纯文本。D1 出错时照常回答，只是没有参考条目。
3. `buildMessages`（`prompt.js`）：系统提示词 + 【病例卡】（含照片）+ 最后一问前拼上【本站资料】。
4. `streamChat`（`stream.js`）：三家都走 OpenAI 兼容的 `/chat/completions`，差异只在 `PROVIDERS[].body(think)`；HTTP 状态由 `errorCode(status, detail)` 映射成 `auth`、`quota`、`busy`、`bad_request`、`upstream`（`/api/ai/check` 用同一个；Gemini 用 400 + “API key not valid” 表示 key 无效，也算 `auth`），断开为 `interrupted`，只思考没回答为 `empty`；`finish_reason` 为 `length`/`content_filter` 时 `done` 带 `truncated`。
   Claude（模型 id 以 `anthropic/` 开头；目前 Opus 5.5 和 Fable 5.1，后者最强但较慢较贵，排在后面）不走兼容接口，而是用 Anthropic 官方 SDK（`@anthropic-ai/sdk`，`worker/ai/claude.js`）：系统提示单独传，照片换成 base64 图片块；自适应思考，深度思考时 effort 为 high、否则 low；`max_tokens` 16000（思考也算在内）；带 `fallbacks: "default"`（安全分类器拒答时由 API 自动换备用模型接着答）和顶层 `cache_control`（追问时病例卡和照片走缓存）；SDK 的错误类映射到同一套错误码，不重试。“测试连接”查模型列表，不产生对话费用。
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

- 提问、流式、停止、重试、照片、模型和存储都在 `src/ai/conversation.js`（`createConversation`），页面只负责画；流式绘制在 `src/ai/live.js`。网页和 App 用的是同一份。
- 对话状态属于模块：离开页面后回答继续流入，每 60 ms 存进 `sessionStorage`（键在 `src/ai/session.js`），回来时接上。存储格式不对时丢弃；存不下时先去掉照片再存，再不行就清掉。
- 照片在浏览器里压到长边 ≤ 1024、JPEG、略低于 Worker 的单张上限：先降质量（0.82→0.72→0.62），还超就每次缩到 80%（长边不低于 480），细节多的相机原图也能进来。能打开的格式都收（iOS 上 JPEG、PNG、HEIC/HEIF、WebP、AVIF、GIF、TIFF、BMP 实测都行；选文件时没有类型就认扩展名），`createImageBitmap` 打不开时再用 `<img>` 解一次。打不开和太大分开提示。带照片时自动切到能看图的模型。App 里照片在输入框上方一排可横滑的缩略图，每张右上角一个小圆叉删除（400 ms 内的第二下不算，免得删掉滑到原位的下一张）。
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
| `src/ai/conversation.js`、`live.js`、`session.js` | 网页、App | 病例助手的对话控制器、流式绘制、会话存储（网页用 sessionStorage；App 每个病例一份，存在病例历史的文件里） |
| `src/kb/disease-filter.js` | 网页、App | 疾病列表的筛选规则 |
| `src/kb/atlas.js` | 网页、App | 3D 的地址规则（`?sp&sex&s&sys`，只存在于某物种/性别的结构自动换模型）与结构查找 |
| `src/views/data.js` 的 `renderData`、`src/views/reference.js` 的 `SECTIONS`、各页面的 `load` | 网页、App | App 直接复用网页的加载与知识渲染，只换外框和排版 |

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
| `DASHSCOPE_API_KEY` / `GEMINI_API_KEY` / `DEEPSEEK_API_KEY` / `ANTHROPIC_API_KEY` | secret | 四家服务商；设了哪家才显示哪家的模型（App 只用访客自己在设置里填的 key） |
| `AI_MODELS` | var | 可选模型 `id:显示名,…`（唯一的模型清单），第一个可用的是默认 |
| `AI_VISION` | var | 能看照片的模型 id（按真实测试填写） |
| `DASHSCOPE_BASE_URL` / `GEMINI_BASE_URL` / `DEEPSEEK_BASE_URL` | var（可选） | 覆盖服务商地址 |
| `CHEER_MODEL` | var（可选） | 站长彩蛋用的模型，默认 `qwen3.7-plus` |
| `AI_MOCK`、`AI_MOCK_DELAY` | `.dev.vars` | 本地模拟回答及其速度 |
| `LOCAL_DEV` | 仅 `tools/dev.mjs` 传入 | 本地 Worker 接受 localhost 页面的 AI 请求 |

### 6.5 站长彩蛋（`src/extras/`、`worker/extras/cheer.js`）

全站搜索里输入特定短语时不搜索，而是显示站长放置的内容：一封信，或两段文字（第一段由通义千问现写，第二段是模型写的经典语句或书评，失败时退回内置名句库）。`POST /api/ai/cheer` 每次发两个并行请求，首个请求 7 s 未回再发一次，20 s 封顶，用 `DASHSCOPE_API_KEY`。这部分单独成目录，只共用服务商客户端（`worker/ai/models.js`、`stream.js`）和请求辅助（`worker/http.js`），知识库和病例助手都不依赖它。

## 7. iOS App（`src/app/`、`app/`、`ios/`）

- **构建**：`vite.app.config.js` 以 `app/index.html` 为入口输出 `dist-app/`；`__API_BASE__` 在开发时是本地 Worker（`http://127.0.0.1:8787`），打包时是 `https://vet.amoroneself.com`（可用 `VA_API_BASE` 覆盖）；`public/img` 复制进包里，示意图离线可看。`npm run app:ios` 构建并 `cap sync ios`；`npm run app:ipa`（`tools/app-ipa.sh`）不签名归档成 `release/VetAtlas-<版本>.ipa`，任何人可用自己的证书重签安装。
- **数据**：`configureApi({ base, cache, aiKey })`（`src/kb.js`）。只读接口先给缓存再后台刷新（`src/app/cache.js`，localStorage，最多 50 条，最久没用的先淘汰；搜索不缓存）；后台刷新失败（网不稳、超时）什么也不改，屏幕上的缓存照用；没缓存又拿不到的页面显示失败和“重试”。顶部“离线，显示上次的内容”只看手机本身有没有网（`src/app/network.js`：iOS 报告的 `navigator.onLine` 和 online/offline 事件，回到前台再判断一次），不因为某一个请求失败就出现。
- **导航**（`tabs.js` 模型、`router.js` 画面）：四个标签各有页面栈，地址就是网页的地址；跨标签的链接切到目标所属标签并压栈；`/ask` 是盖在标签上的覆盖层，覆盖层本身也是一个栈：病例助手开着时，病例历史的页面（`/cases`、`/folder/<id>`、`/trash`）从右边压在它上面，返回和左边缘右滑一层层回来，再打开 `/ask…` 就退回病例助手并原地更新；病例历史只从病例助手右上角打开（今天页不放入口，设置里只显示数量和占用）；左边缘右滑返回；页面自己记录状态（3D 选中的结构）时也记进“最近看过”。
- **动效**（`motion.js`、`router.js`、`lens.js`、`dock.js`、`sheet.js`、`styles/glass.css`）：只动 transform 和 opacity，交给合成器。切换标签是瞬时的，手指抬起那一刻就显示新标签（不淡入、不等内容）；压栈时新页面立即开始滑入，内容在滑动开始后的下一帧再画（滑动由 GPU 跑，画长页面的 50–90 ms 不再推迟滑动的开始），下面那页退到 -30% 并变暗：变暗是两页之间一层单独的黑色遮罩（每个标签一层，放在最上面那页之下，只动它的透明度），像 iOS 原生那样；以前降整页的透明度，iPhone 每帧都要把整页离屏重画一遍。回到“今天”时，内容没变就不重画，变了也等滑完再画；启动后空闲时预取所有页面的代码并先建好疾病、速查两个标签，所以第一次打开也不等。左边缘右滑时两页都跟手，松手按距离（四成）或甩动速度决定完成还是退回，剩下的路程按手指速度走完；从 Dock、分段控件、滑块上开始的拖动不算返回。病例助手可以从左边缘右滑关闭（跟手往右滑走），也可以拖顶栏向下关闭；底部面板可以向下拖关闭；它们滑走的途中不挡手，点 Dock 立即生效。键盘（`keyboard.js`）：Capacitor 的键盘插件只报告键盘（`resize: none`，外层网页不滚 `ios.scrollEnabled: false`），因为原生缩放网页要等键盘动画再加 0.2 s 才动；病例助手的输入栏和对话随键盘用 transform 一起升降（实测 iOS 27 键盘约 330 ms 的曲线，网页晚约 40 ms 才知道，所以用 290 ms 同一条曲线），需要的滚动先做完再用等量 transform 抵掉（FLIP），键盘升到一半变高时从输入栏此刻的位置接着走；输入栏的底往下延伸到键盘后面，键盘先动的那一帧不露出对话；离开输入框去点按钮时立刻跟着收（在点按结束后判断：点示例问题会把焦点立刻放回输入框，键盘不收、输入栏也不动）；照片按钮本身就是透明的文件选择框，点它不拿走输入框的焦点，所以键盘和输入栏都不动，iOS 的照片菜单从按钮那里弹出；菜单关上时 iOS 会把键盘收下又马上弹回，输入框还有焦点时输入栏等 180 ms，键盘回来了就不动。其他页面键盘弹起时底部留出键盘的高度，被挡住的输入框滚到屏幕中间。帧率：Info.plist 的 `CADisableMinimumFrameDurationOnPhone` 让 ProMotion 屏上的 Core Animation（滚动、页面滑动、Dock 镜片、键盘输入栏）用满 120 Hz；网页自己的帧节奏（requestAnimationFrame）保持 WebKit 默认，关掉它的“60 fps 附近”开关在模拟器上反而降到 30 fps。图表（ECharts）不在页面渲染时一起创建：等页面滑入后一帧一个（`src/chart-queue.js`，App 启动时设延迟），启动 2.5 s 后空闲时先画一个看不见的小图，ECharts 第一次的准备工作（约 190 ms）不再落在打开数据页的那一刻。App 里图表不用 ECharts 自己的生长动画（主线程每帧重画约 1 秒），画好一次后整张淡入（`chart-fade`，GPU 上的透明度过渡）；网页照旧有动画。启动后空闲时（手指 0.8 s 内没碰屏幕），数据页和一个疾病页还会先在屏幕外各建一次再丢掉（`router.js` 的 warm），第一次打开时不再为字体、样式和编译停顿；预热的页面不记进“最近看过”。3D 模型在主线程里生成（模拟器上约 0.3 s，只在第一次进 3D 和换犬猫公母时），这时显示“正在生成 3D 模型…”。3D 页的舞台铺到屏幕底，抽屉是盖在上面的玻璃；抽屉上下动时画布尺寸不变（改尺寸会重新分配 GPU 缓冲、模型跳一下），而是用相机的视图偏移把画面往上挪被盖住部分的一半：拖动时跟手，松手后每帧读抽屉的实际位置一起滑；方位球跟着走。抽屉收起时正文是透明的（不是隐藏，免得每次展开都重画八张系统图），系统图在抽屉画出来时就先解码。
- **液态玻璃**（`styles/glass.css`，最后加载）：照网页 `.liquid-glass` 的做法，几乎透明、4px 模糊、上下亮中间透的 1.4px 受光边（`::before` 遮罩出的环）、顶部 1px 内高光、不加投影；Dock 底栏和病例助手按钮整个是玻璃（很淡的底、14px 模糊，后面滚过的内容透得出来）；从底部出来的面板（弹出面板、搜索、3D 抽屉）也是玻璃，底稍厚一点、28px 模糊，字压在什么上面都看得清；浅色模式下 Dock 压在深色内容上会变成中灰，所以没选中的标签用深一档的字色；浅色模式同样的结构，白色玻璃配深色受光边和很淡的投影；3D 舞台两种模式下都是深色玻璃。选中项或主要按钮是实心的（深色白、浅色黑）。页面里的按钮、胶囊、分段控件只有底色、受光边和高光，不各自模糊，受光边也不用遮罩（用上下两道内阴影画，圆角上看起来一样；每个带遮罩的元素 WebKit 都要多画一遍，打开新页面时实测多掉 30–70 ms），只有悬浮的 Dock、爪子、面板和镜片用遮罩画渐变环：它们后面是纯色背景，模糊看不出来，页面一滚动或滑动每个都要每帧重算；会压在动的内容上的才模糊（Dock、病例助手按钮、面板、页面顶栏、3D 舞台上的按钮）。所有“几选一”（Dock、3D 的犬/猫和公/母、工具里的视角和剖切、数据的部分、外观）都是同一个镜片控件（`lens.js`）：点选或按住左右拖，选中镜片跟手，松手弹到位。横向滚动的一排玻璃按钮上下留出阴影的位置。右边的病例助手按钮是 App 图标那只爪子，颜色跟文字（浅色黑、深色白）。
- **外观**（`tokens.js`、`theme.js`）：网页的变量名，深色、浅色两套，所有文字颜色对背景和卡片 ≥ 4.5:1（测试计算）；跟随系统或在设置里手动选，状态栏文字随之变化；Dynamic Type 按系统字号缩放（0.85–1.3）。3D 舞台和示意图在两种模式下都是深色。
- **key**（`keys.js`）：每家服务商一把，存 iOS 钥匙串（`ios/App/App/KeychainPlugin.swift`：通用密码、服务名 `com.amoroneself.vetatlas`、首次解锁后可读、默认访问组）。IPA 不签名，重签后有没有钥匙串权限取决于签名工具：没有时钥匙串返回 -34018（errSecMissingEntitlement），插件改把 key 存进 App 容器里的文件（`Application Support/ai-keys/`，首次解锁后才能读、不进备份），每次读写都告诉页面存在哪，“设置”里的说明照实显示；其他失败把错误码显示出来。浏览器开发时只存内存。提问时只把所选模型那一家的 key 放进 `x-ai-key`。
- **病例历史**（`cases.js` 规则、`case-store.js` 存储、`case-files.js` + `ios/App/App/CaseFilesPlugin.swift` 文件、`views/cases.js` 页面、`swipe-row.js` 左滑和长按、`toast.js` 撤销提示）：病例助手的每段对话是一个病例，第一次提问时建立，永久保存在手机上，连同照片。文件在 `Application Support/cases/`（随 iCloud / 电脑备份）：`index.json` 是目录（每个病例的标题、全部文字、模型名、时间、文件夹、置顶、删除时间、照片数和大小），`c/<id>.json` 是对话，`c/<id>/<n>.jpg` 是照片（发给模型的那份压缩 JPEG）；列表和搜索只读目录，照片只在打开病例时读。每次写入都是整份替换（原生 `Data.write(.atomic)`）；先写病例文件再写目录，启动时目录里没有的病例从病例文件找回，目录里有、文件已没有的去掉。病例助手的每段对话有自己的存储（`open(id)`），对话的状态以对象直接进出（`turn.js` 的 `persist` 遇到 `putState` 就不过 JSON），所以切到别的病例或点新对话时，还在回答的那段照常答完并存进它自己的病例。写入攒 300 ms 一次，App 进后台时立即写完。升级后第一次启动，原来存在 localStorage 的那段对话变成第一个病例。归档就是移进文件夹（一个病例只在一个地方）；删除先进最近删除，30 天后（启动和打开病例历史时检查）连同照片彻底删除；每个改动（归档、删除、恢复、置顶、删文件夹）都返回只还原它改过的字段的撤销，提示条约 4 秒；永久删除和清空先确认、不能撤销。长按出操作面板（置顶、改名、归档、删除），右上角“选择”进入多选，底部玻璃操作栏代替 Dock。左滑的方向在手指动了 8 pt 后判断：明显横向才是左滑，从屏幕左边缘开始的始终是返回手势。
- **原生工程**：Capacitor 8（Swift Package Manager）；`MainViewController` 注册钥匙串插件和病例文件插件；只支持 iPhone、只竖屏；相机和相册用途说明；`ITSAppUsesNonExemptEncryption = false`；图标和启动图由 `tools/app-icon.swift` 画（黑底白爪）。Capacitor 本体是 GitHub 上的预编译框架；有的机器上（本地 HTTP 代理之后）Xcode 自己下载它们会卡住，后续构建都排在它的文件锁后面，所以 `app-ipa.sh` 先用 `tools/ios-prime-spm.sh` 以 curl 把它们放进 SwiftPM 的下载缓存（SwiftPM 仍会核对校验和）。

## 8. 开发、测试、发布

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

## 9. 仍需两处一起改的地方

| 一处 | 另一处 | 校验是否覆盖 |
|---|---|---|
| `content/structures/*.yaml` 的 id 与 `system` | `src/three/animal.js`、`detail.js` 的 `add(id, sys, …)` | ✓ `npm run check` |
| `src/kb/reference-blocks.js` 的块与键 | `src/views/reference.js` 的 `SECTIONS` 如何读取各键 | ✓ 块的集合由测试对照；键的读取需人工对照 |
| `src/pages.js` 的页面 | `src/main.js` 的 `ROUTES`、`wrangler.toml` 的 `run_worker_first` | ✓ 测试 |
| `worker/ai/handler.js` 的 SSE 事件 | `src/ai/conversation.js` / `src/ai/turn.js` 的处理 | 仅测试覆盖 |
| `src/pages.js` 的页面 | `src/app/tabs.js` 的 `TAB_OF`、`src/app/main.js` 的 `ROUTES` | ✓ 测试（每个页面都有标签） |
| 已发出的 App | Worker 接口 | 只加字段、不删不改（App 可能很久不更新） |
