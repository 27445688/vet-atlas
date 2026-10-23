# 架构与实现审查 · 2026-10-21

> 范围：`main` @ ae307e7（124 次提交），本地工作副本与远端一致。方法：通读 `kb/`、`worker/`、`src/`、`tools/`、`tests/`、`content/` 样例与三份文档，运行 `npm run check`（通过，3 条警告）与 `npm test`（290 / 290，5.4 s）。本文只记录事实与建议，代码一行未改；文档的修正已直接落在 README.md、DESIGN.md、CONTENT.md 和新增的 [ARCHITECTURE.md](../ARCHITECTURE.md)。

## 0. 结论

**架构是健康的。** 四层（内容 → 构建校验 → D1/Worker → SPA）边界清楚，纯逻辑被刻意剥离成可在 Node 里测试的模块（文本标记、搜索、病例卡、3D 的几何与输入），接口层对 D1 只依赖三个方法所以测试不需要 Cloudflare，视图模块有统一契约，错误态、无障碍、移动端和降级（无 WebGL、AI 未开通、D1 故障、旧标签页）都有处理。内容层做到了“新增疾病、来源、研究卡片不改代码”。

**需要处理的，按影响排序：**

1. 站内搜索里嵌着与产品无关的站长私人内容（一封信和一个按人名触发的 AI 鼓励语接口），线上站点的前端代码里含信件正文和第三方真实姓名（仓库本身是私有的，但打包后的网页脚本任何人都能下载查看），匿名访客可以触发付费的 AI 调用。建议抽成受开关控制的独立模块或移除（§4.1、§5 P0）。
2. AI 接口没有任何频控（站长决定不限次数），`/api/ai/chat` 与 `/api/ai/cheer` 都是公开 POST。建议至少在 Cloudflare 侧加速率限制规则，零代码（§5 P0）。
3. “临床指引”是最贴近实习场景的内容层，整条链路已就绪但 0 篇；审核机制完整但 0 / 314 条已审核。产品的两个核心主张（“按场景查”“经兽医审核”）都还没兑现（§4.2、§4.3）。
4. hash 路由让 200 个疾病页、104 个结构没有可被搜索引擎收录的地址（§4.5）。
5. 一批重复逻辑与方向错误的跨层依赖，单个都小，合起来会让后续改动踩坑（§2、§3）。

## 1. 文档与代码的差异（已修正）

| 文档 | 原来的说法 | 代码实际 | 处理 |
|---|---|---|---|
| README 功能 | 疾病库只写“常见病”；没提临床指引、全站搜索、无 WebGL 降级 | 200 种（急症 53 / 尽快 67 / 常规 80）；指引链路齐全但 0 篇、导航自动隐藏；搜索有物种词、同义词、完全匹配 | 已改写 |
| README 架构 | 一行数据流 | 缺边缘缓存、Worker 内存索引、AI 链路、视频 Range、SPA 回退、CI | 已改写，细节移到 ARCHITECTURE.md |
| README 目录 | 缺 `worker/ai/*`、`src/ai/*`、`kb/git.mjs`、`search-notes.js`/`quotes.js`、`docs/`、CI | — | 已补全 |
| README 开发 | 无 Node 版本要求、无 `AI_MOCK_DELAY` | 测试用 `node:sqlite`，需 ≥ 22.13 | 已补 |
| DESIGN §1 断点 | 4 档 | 样式表有 1180 / 901–1180 / 1000 / 900 / 700+无悬停 / 560 / 横屏≤500 / 4:5 共 8 处 | 已按样式表改写 |
| DESIGN §3 “主操作每屏最多一个” | 规则 | 导航胶囊“进入 3D”每页都是主按钮，与页内主按钮并存 | 规则保留，注明现状，待决定 |
| DESIGN §3 解剖色 | 省略号 | 8 个 token（含肺动脉、肺静脉、淋巴管） | 已补 |
| DESIGN §7 搜索 | 未提 AI 行与完全匹配 | 第一行永远是“问 AI”；完全匹配预选 | 已补 |
| DESIGN §8 AI | 固定提示写“不提供药物剂量” | 提示已改为“剂量仅供参考”+ 隐私提示；含剂量行有标记；无条目时整段进框；截断提示 | 已改写 |
| DESIGN §9 | “不提供药物剂量” | 知识库不写（校验拦截）；AI 可写并标注 | 已改写 |
| CONTENT §3 | 指引“见下方字段” | 0 篇、导航隐藏；表里缺系统与 VetCompass 数据集 | 已补 |
| CONTENT §4 | 只有疾病、指引、研究卡片的字段 | 结构、10 个速查块各自的 `data` 形状、来源、系统、VetCompass 数据集、`compare.yaml` 都有校验却没有文档 | 已补全 |
| CONTENT §9 AI | 只有三把密钥与 `AI_MODELS` | 还有 `AI_VISION`、`CHEER_MODEL`、`*_BASE_URL`、`AI_MOCK_DELAY`；彩蛋接口也用阿里云密钥计费 | 已补 |
| CONTENT §10 | 15 条报错 | 还有 `.yml`、`figure.species`、置信区间、id 重复、模型多出的部件、4 类警告 | 已补 |
| `docs/superpowers/*` | 设计与计划 | 数据层设计 §8（口令、限额、Claude、`#/ai` 页）已被取代，文内有说明 | README 标为历史文稿 |

## 2. 重复逻辑

| # | 重复的内容 | 位置 | 建议 |
|---|---|---|---|
| 1 | HTML 转义 `esc()` 三份实现 | `src/util.js:16`、`src/kb/text.js:6`、`src/search-notes.js:106` | 只保留 `src/kb/text.js` 的并导出 |
| 2 | `isRecord` / `isStr` 三份 | `kb/load.mjs:16`、`kb/fields.mjs:3`、`kb/validate.mjs:49` | `kb/util.mjs` |
| 3 | “新版本发布后旧标签页刷新一次”的守卫（`RELOAD_KEY`、`recentReload`、`markReload`）逐字相同 | `src/main.js:185–187`、`src/views/anatomy.js:21–23` | 挪到 `src/render.js`，与 `isStaleChunk` 放一起 |
| 4 | JSON 响应与 500 响应构造 | `worker/api.js:9`、`worker/ai/handler.js:47`、`worker/index.js:23` 与 `:35` 两处 500 | `worker/http.js`：`json()`、`serverError()` |
| 5 | 安全解析 JSON 的 `parse()` | `worker/api.js:11`、`worker/ai/retrieve.js:12` | 同上 |
| 6 | 照片契约双写：正则、最多 10 张、单张上限（页面 380 KB / Worker 400 KB） | `src/ai/photo.js:3–4`、`worker/ai/handler.js:18–20` | 像 `src/ai/history.js` 一样抽一个同构的 `src/ai/photo-limits.js`，Worker 与页面共用常量 |
| 7 | 物种识别正则四份：`/猫/`、`/犬\|狗/` | `worker/ai/retrieve.js:33`、`src/ai/turn.js:39`（`spOf`）、`src/ai/intent.js:4`、`worker/api.js:210`（`SPECIES` 表） | `src/kb/species.js`：`speciesIn(text)` + 中文名表 |
| 8 | 物种 / 条目类型 / 紧急度的中文标签散落 | `anatomy.js:35`（`SPN`）、`data.js:136`（`SP`）、`retrieve.js:7–9`（`URGENCY`、`TYPE`、`SP`）、`topic.js:5`（`TYPE`）、`util.js:88`（`SEARCH_GROUP`）、`ask.js:40` 内联、`diseases.js`/`home.js` 内联“犬/猫” | `src/kb/labels.js`，Worker 也能用 |
| 9 | 疾病库页的客户端筛选复刻了服务端搜索的字段与规则（“same rules as the server search”），字段清单与 `kb/build.mjs:60` 的 `search` 列表第三次出现 | `src/views/diseases.js:14–26` vs `worker/api.js search()` vs `kb/build.mjs` | 列表接口直接返回规范化后的 `search_text`（已在库里），页面只做 `includes`；或把“字段清单”收进 `kb/fields.mjs` 一处 |
| 10 | 3D 页结构列表的过滤用的是 `toLowerCase().includes`，没有 `normalize()`，全角/半角、标点处理与其他地方不一致 | `src/views/anatomy.js:135`、`:143` | 用 `src/kb/normalize.js` |
| 11 | 12 个系统 id 双写 | `content/systems.yaml`、`src/three/viewer.js:11–12`（`SYSTEMS`、`DEFAULT_HIDDEN`） | `check.mjs` 加一条对照；或 viewer 从索引取系统顺序 |
| 12 | 指引的 15 种场景双写（英文枚举与中文名） | `kb/validate.mjs:10`（`KINDS`）、`src/util.js:4`（`TOPIC_KIND`） | 一张表放 `src/kb/labels.js`，校验用它的键 |
| 13 | 模型清单双写：`wrangler.toml` 的 `AI_MODELS` 与 `worker/ai/models.js` 的 `DEFAULT_MODELS` 是同一个字符串 | 两处 | `DEFAULT_MODELS` 只留一个最保守的回退模型，或读不到配置就视为未开通 |
| 14 | 速查块的数据形状双写：校验的 `BLOCKS` 表与页面的解构读取 | `kb/validate.mjs:32–44`、`src/views/reference.js:31–37`、`home.js:50–51` | 见 §3.3 的通用块方案；至少把 `BLOCKS` 挪到 `src/kb/` 让页面也引用它 |
| 15 | “内容写进了代码”：数据页 KPI 里的“350.6 万 / 犬 2,250,417 / 猫 1,255,130 / 占 1.4%”、犬猫对比图的结论句、对比图例年份 | `src/views/data.js:263`、`:274`、`:70` | 这些是有出处的数字和判断，应进 `content/epi/`（比如 `global.yaml` 加 `kpis` 与 `compareNote`），否则更新数据时会漏 |
| 16 | 首页排行条的满刻度 `16%` 为魔法数 | `src/views/home.js:20`、`:35` | 取数据最大值 |

**用不到的代码**（删除不影响功能，减少维护面）：`src/images.js` 的 `posterSrc`；`/api/list/structure` 变体与 `/api/meta`（前端只用 `/api/index` 里的 `meta`，`kb.linked()` 建了链接表却无人读）；`src/charts.js` 监听的 `va-theme` 事件与 `prefers-color-scheme`（全站只有深色，事件从未派发）；`src/util.js` 的 `sun`、`moon` 图标；`src/views/diseases.js` 导出的 `URG_ORDER`；`viewer.setInteractive()` 只被以 `true` 调用。

**做得对的共享**（反例，说明项目知道怎么做）：`src/kb/dose.js` 一套正则同时服务内容校验与 AI 回答标记；`src/ai/history.js` 一份病例卡规则页面和 Worker 共用；`src/kb/text.js` 一份标记解析服务构建、校验、Worker、浏览器。

## 3. 解耦性

### 3.1 做得好的

- **依赖方向总体正确**：`content` ← `kb` ← `worker`；`src/kb/*` 与 `src/ai/history.js` 是无环境依赖的叶子模块；视图只通过 `kb.js` 的 `api`/`kb` 拿数据。
- **可替换的边界**：`worker/api.js` 对数据库只要求 `prepare().bind().all()/first()`，所以 `tests/helpers/d1.mjs` 用 `node:sqlite` 就能跑全部接口测试；`streamChat` 对三家服务商只差一个 `body(think)`；`viewerHost` 让 3D 是可替换的单例，来源页也写明“后续可替换为 CT/MRI 重建模型，知识条目按结构 id 对接”。
- **纯逻辑外置**：`three/layout.js`、`input.js`、`anim.js`、`fit.js` 不碰 WebGL；`ai/render.js`、`ai/turn.js` 不碰 DOM；因此 290 个测试 5 秒跑完，不需要浏览器。
- **页面契约**：`title / load / render / update / destroy` 统一，`renderView` 兜底，离开页面有清理（视频、观察器、图表、3D）。
- **发布安全**：校验拦在合并前；D1 全量重建 + 版本号；接口缓存 60 s；旧标签页自愈。

### 3.2 问题

1. **跨层依赖方向错了三处**
   - `worker/ai/handler.js` 引 `src/quotes.js`，`worker/ai/cheer.js` 引 `src/search-notes.js`：服务端依赖了前端视图层的文件（里面还有 HTML 拼接函数和整封信的正文）。
   - `worker/api.js`、`worker/ai/retrieve.js` 引 `kb/fields.mjs`：运行时依赖了“构建工具目录”。它事实上是同构模块，应住在 `src/kb/`。
   - `worker/ai/retrieve.js` 从 `worker/api.js` 引 `entryIndex`、`fullEntry`：AI 模块依赖 REST 模块，而两者其实都依赖“内存知识库”。
2. **`src/main.js` 三合一**：路由、导航胶囊、全站搜索弹层（约 110 行、含彩蛋分支）在一个文件。搜索弹层是独立功能，应是 `src/search.js`。
3. **视图的模块级可变状态**：`home.js` 7 个、`data.js` 10 个、`anatomy.js` 一组 `st`/`viewer`/`root`/`off`，`render()` 先给全局赋值再拼模板。能用，但 `views-load.test` 只能测 `load`，`render` 无法在 Node 里验证；两个页面同时存在（将来的对比视图）也做不到。`ask.js` 的模块级状态是有意为之（离开页面回答继续流），其余不是。
4. **速查页与校验双写形状**，新增一个块要改 YAML、`BLOCKS`、`reference.js` 三处，违背数据层设计的反目标“以后加知识还得改 JS”。
5. **配置来源不唯一**：模型清单（见 §2 第 13 条）；照片限制（第 6 条）；系统列表（第 11 条）。
6. **样式测试绑实现**：`tests/styles.test.mjs` 用自写的 CSS 解析器断言具体选择器和属性值。它抓过真问题（iPhone 圆按钮、横向滚动），但改样式时会频繁误报；更稳的做法是少数几条 Playwright 视口断言。

### 3.3 建议的模块边界

```
src/kb/              同构叶子：text、normalize、rank、synonyms、dose、fields（从 kb/ 搬来）、species（新）、labels（新）、reference-schema（BLOCKS 搬来）
src/ai/              同构：history、photo-limits（新）；浏览器：client、render、turn、models、photo、intent、examples
worker/kb.js         内存知识库：entryIndex / buildIndex / fullEntry（从 api.js 搬出）
worker/http.js       json / serverError / 安全头
worker/api.js        只做路由到查询
worker/ai/*          只依赖 worker/kb.js 与 src/kb、src/ai 的同构模块
src/search.js        全站搜索弹层（从 main.js 搬出）
src/extras/ + worker/extras/   站长彩蛋，受变量 OWNER_NOTES 控制，默认关闭（或删除）
```

速查块通用化：给每个块加一个 `layout`（`table` / `cards` / `steps` / `timeline` / `scales`），`data` 按 layout 的通用形状写，页面按 layout 渲染；10 个现有块能映射到 4–5 种 layout（生命体征的条形图单独保留）。之后新增块只写 YAML。

## 4. 业务场景核对（使用者：小动物医院的实习生与新手兽医）

**契合的部分**：疾病条目的组织顺序（概述 → 易感 → 症状 → 诊断 → 治疗原则 → 预后 → 实习要点）就是接诊思路；53 条急症全站带图标、首页与速查都有红旗征；速查块选题（生命体征、疫苗、BCS/MCS、疼痛、脱水、毒物、采血注射、CPR、IRIS）是实习日常；病例助手的回答结构（先排除急症 → 鉴别 → 检查 → 处理 → 要问主人的问题）和“病例卡”多轮记忆贴合真实问诊；照片隐私提示到位；3D 与知识双向链接是差异化能力；每条知识可追溯来源是正确的底线。

**偏离或缺口：**

### 4.1 站长私人内容嵌在产品里

`src/search-notes.js`（109 行，内置一封约 1,000 字的信，标题含收信人全名）、`src/quotes.js`（92 行名句与书单）、`worker/ai/cheer.js`（约 215 行：主题、语气、伪名言黑名单、对冲请求）、`handler.js` 的 `cheer()` 入口、`main.js` 的分支、对应样式，以及 3 个测试文件约 34 个用例。它们与兽医知识库没有关系，但：

- 仓库是私有的（2026-10-23 更正：本报告初稿误写为公开），但信件正文和第三方的真实姓名打包进了网页脚本，任何人都能从线上站点下载查看；线上任何人输入这个名字就能看到为其写的内容。
- 每次触发向阿里云发 2–4 个付费请求，没有频控，也没有登录。
- 占用了搜索弹层的入口语义（“输入这几个字就不搜索”），测试和文档都要绕着它写。

这是站长自己的决定，本审查不替站长做取舍；但从产品、隐私和成本三个角度，建议至少做到：从主代码里隔离成 `extras`，用一个默认关闭的变量控制（线上开、仓库默认关），信件正文不放进公开仓库（放 Worker secret 或私有 KV）。

### 4.2 “按场景查”还没有内容

`topics` 类型的 schema、校验（每条必须有句内引用）、接口、两个页面、15 种场景枚举都在，`content/topics/` 为空。对实习生而言，“怎么做”（分诊、体检顺序、血常规/生化/尿检怎么读、留置针、输液速度、术前评估、知情同意、院感）比“是什么”更常用；现有 200 条疾病和 104 个结构都偏“是什么”。建议首批 8–10 篇就能让导航出现这一栏（候选：接诊分诊第一分钟、TPR 与体格检查顺序、血常规解读、生化解读、尿检解读、胸腹 X 线读片基础、静脉留置与采血、输液量与速度的计算、麻醉前评估、客户沟通与知情同意）。

### 4.3 “经兽医审核”还没有开始

审核状态、审核人、日期、“审核后有修改”的 git 检测都齐了，但 0 / 314 已审核，首页、来源页、页脚都在说“待审核”。建议：按风险排队（53 条急症 → 10 个速查块 → 红旗征链接的疾病 → 其余），把队列写进 CONTENT.md；每条知识页加“报告问题 / 我是兽医想审核”链接到 GitHub issue（预填 id），零后端；审核过第一批后页脚会自动显示“已审核 x / 314”。

### 4.4 剂量政策是最高风险点

知识库禁止剂量（校验拦截）；AI 回答允许剂量并由页面标注——站长已决定。现有缓解（逐行标记 + 顶部提示 + 提示词要求“不确定只写药物类别”）是合理的。仍建议留一个站长开关 `AI_DOSES`：关掉时提示词改回“不给剂量”，并把仍出现剂量的行整行放进“模型补充”框。这样政策可以随审核进度收紧或放开，而不用改代码。

### 4.5 搜索引擎看不到知识库

所有页面都在 `#/…` 之后，搜索引擎只会收录首页；200 个疾病页、104 个结构、10 个速查块没有独立地址，`og:` 标签也只有一套。对一个靠“可追溯的知识”立身的站点，这是传播上的硬伤。`wrangler.toml` 已经配置 `not_found_handling = "single-page-application"`，迁到 history 路由主要是前端改动（`parse()`、所有 `#/` 链接、`?to=` 定位、测试）；Worker 已经连着 D1，可以顺手给 `/disease/:id` 等路径注入标题、描述和 `og:` 标签。

### 4.6 AI 接口无频控

`/api/ai/chat` 单次请求有上限，但次数没有；`/api/ai/cheer` 更是每次 2–4 个上游请求。公开站点 + 公开 POST + 付费上游 = 一个脚本就能刷账单。设计文档也写了“需要时可加每 IP 每分钟 20 次”。最省事的是 Cloudflare 仪表盘里的 Rate Limiting 规则（路径 `/api/ai/*`，按 IP），不改代码；要在 Worker 里做则用 KV 或 Durable Object 计数。

### 4.7 其他

- 速查块的“数据里不能写标记、新增块要改页面”与 CONTENT.md 开头的“不需要改任何代码”矛盾（§3.3 的通用块方案解决）。
- 数据页的 KPI 与结论句写在代码里（§2 第 15 条），更新数据时容易漏改。
- 数据页的投入（355 行、最复杂的页面）相对实习生的使用频率偏高；它是“来源严谨”的展示窗口，建议保持现状不再扩张，把精力转到 4.2、4.3。
- DESIGN 的“主操作每屏最多一个”与实现不符（导航“进入 3D”每页都是主按钮）。两种收法：导航里的改成玻璃次按钮，或页面内不再出现第二个白底按钮。
- 只有中文、只有犬猫、只有深色主题：与目标用户一致，不是问题；`charts.js` 里的主题切换代码可以删。

## 5. 优化方案（按优先级）

**P0 · 安全、成本、合规（各 0.5–1 天）**
1. Cloudflare Rate Limiting 规则覆盖 `/api/ai/*`（零代码）；如需更细，Worker 内按 IP 计数。
2. 站长彩蛋隔离到 `src/extras/`、`worker/extras/`，受 `OWNER_NOTES` 控制、默认关闭；信件正文不打包进前端（改由接口按需返回或放进 Worker 的密钥/私有存储）。或整体移除并删除对应测试。
3. 补 `Content-Security-Policy`（`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self'; connect-src 'self'; frame-ancestors 'self'`），静态在 `_headers`，Worker 响应在 `secure()`。模板里大量内联 `style=` 所以样式需 `'unsafe-inline'`；脚本是打包模块，`'self'` 即可。

**P1 · 业务价值（各 2–5 天，内容为主）**
4. 首批 8–10 篇临床指引（只写 YAML，链路已就绪）。
5. 审核启动：队列文档 + 知识页“报告问题”链接 + 页脚进度。
6. history 路由 + Worker 为详情页注入 `title`/`description`/`og:`（SEO）。
7. 速查块通用化（`layout` 字段），同时把数据页写死的 KPI 与结论句移入 `content/epi/`。
8. `AI_DOSES` 开关（§4.4）。

**P2 · 工程质量（可分散进行，各 0.5 天内）**
9. §2 的 16 条去重与 §3.3 的边界调整：`worker/kb.js`、`worker/http.js`、`src/search.js`、`src/kb/fields.js`、`src/kb/species.js`、`src/kb/labels.js`。
10. `check.mjs` 增加两条对照：`systems.yaml` ↔ `viewer.SYSTEMS`；`KINDS` ↔ `TOPIC_KIND`。
11. 删除未使用代码（§2 末尾）。
12. `/api/list/disease` 载荷瘦身：`signs` 只用于客户端筛选，改为返回 `search_text`。
13. 4 条 Playwright 冒烟（首页、疾病页、无 WebGL 的 3D 页、模拟模式的病例助手）进 CI，替代部分样式正则测试。
14. 可选：去掉 D1。当前索引已全在 Worker 内存，D1 只在冷启动和 `entry/list` 查询时被读。改为构建时输出 `build/kb.json` 作为静态资源，Worker 冷启动 `ASSETS.fetch` 一次并缓存，`api.js` 的 7 个 SQL 换成内存查找。收益：发布少一步 `db:remote`、本地开发不需要 `db:local`、少一个付费组件；代价：半天改动 + `tests/helpers/d1.mjs` 退役。规模不到两千条时值得评估。

## 6. 需要站长决定的事项

| 事项 | 现状 | 选项 |
|---|---|---|
| 搜索彩蛋 | 内置于主代码并上线 | 隔离并默认关闭 / 移除 / 保持 |
| AI 频控 | 不限次数（曾决定） | Cloudflare 规则 / Worker 计数 / 保持 |
| 剂量政策 | AI 可给剂量，页面标注 | 加开关 / 保持 |
| 主按钮规则 | 导航“进入 3D”每页主按钮 | 改导航 / 改页面 / 改规则 |
| 路由 | hash 路由 | 迁 history + SEO 注入 / 保持 |
| D1 | 全量重建的 D1 | 保持 / 换静态 JSON 快照 |

## 7. 处理结果（2026-10-22）

站长要求修复 §4.5（搜索引擎看不到知识库）和 §2（重复逻辑与依赖方向），并允许顺带解耦。结果如下，细节见 [ARCHITECTURE.md](../ARCHITECTURE.md)。

**§4.5 已修复：每页都有真实地址**
- 路由从 `#/…` 改为真实路径（`/disease/gdv`、`/anatomy?s=heart`）；站内链接不刷新页面；旧的 `/#/…` 链接自动跳到新地址。
- Worker 接管页面路径，给每一页注入自己的 `<title>`、描述、Open Graph 与 canonical；不存在的疾病返回 404 + `noindex`；新增 `/sitemap.xml`（311 个地址）与 `robots.txt`。
- 页面清单只有一份（`src/pages.js`），路由表、`run_worker_first`、Worker 的页面元数据都由它对照，测试保证一致。

**§2 已修复：16 处重复**

| # | 处理 |
|---|---|
| 1 | `esc` 只留 `src/kb/text.js` 一份 |
| 2 | `isRecord`/`isStr` 移到 `src/kb/guards.js` |
| 3 | “新版本刷新一次”合并为 `render.js` 的 `reloadForNewVersion` |
| 4 | JSON 与 500 响应合并到 `worker/http.js` |
| 5 | `parseJSON` 合并到 `worker/kb.js` |
| 6 | 照片规则合并为 `src/ai/photo-rules.js`，页面与 Worker 共用 |
| 7 | 物种识别合并为 `src/kb/species.js`（含 `splitSpecies`） |
| 8 | 中文标签合并为 `src/kb/labels.js` |
| 9 | 疾病库筛选改用接口给的搜索文本和 `splitSpecies`，与全站搜索同规则；列表接口不再重复携带别名、症状、搜索词 |
| 10 | 3D 页结构查找改用 `normalize` |
| 11 | 3D 查看器的系统清单改由调用方传入（来自 `systems.yaml`） |
| 12 | 校验接受的指引场景就是 `TOPIC_KIND` 的键 |
| 13 | 模型清单只在 `wrangler.toml`，代码里的 `DEFAULT_MODELS` 删除 |
| 14 | 速查块结构移到 `src/kb/reference-blocks.js`；速查页改为每块一个渲染函数、按 `order` 渲染，测试对照两边的块 |
| 15 | 数据页的数字卡片、猫样本说明、对比图结论、图例年份、来源行、生命体征来源全部来自内容与来源表；猫样本占比从“1.4%”更正为“约 1.5%”（18,249 ÷ 1,255,130 = 1.45%） |
| 16 | 首页条形图刻度按数据取整（`axisMax`，数据页共用） |

**§3.2 已修复：依赖方向与解耦**
- Worker 不再引用前端视图文件：彩蛋拆到 `src/extras/`（数据）与 `worker/extras/cheer.js`（接口），病例助手的处理器只剩 config 与 chat。
- 运行时不再引用构建目录：`kb/fields.mjs` 移为 `src/kb/fields.js`。
- AI 检索不再依赖 REST 模块：两者都依赖新的 `worker/kb.js`。
- `src/main.js` 拆出 `src/search.js`（搜索弹层）与 `src/nav.js`（页面跳转）；病例助手的存储键与“交给病例助手”集中到 `src/ai/session.js`。

**仍未处理**（不在这次范围）：P0 的 AI 频控、彩蛋是否默认关闭与信件移出仓库、CSP 的 `script-src`；P1 的临床指引内容、审核启动、速查块按 `layout` 通用化、`AI_DOSES` 开关；P2 的 Playwright 冒烟测试、去掉 D1、§2 末尾“用不到的代码”清单；主按钮规则。P2 第 12 条（列表载荷瘦身）已随第 9 项完成。

## 附：本次运行结果

- `npm run check`：结构 104 · 疾病 200 · 指引 0 · 速查块 10 · 来源 67；通过。警告 3 条：红旗征“癫痫发作 >5 分钟”链接的 `epilepsy` 为 `urgent` 而非 `emergency`；来源 `nav` 未被引用；154 条只有条目级引用没有句内引用。
- `npm test`：31 个文件，290 个用例全部通过，5.4 s。
- 内容统计：疾病按物种 犬 61 / 猫 30 / 犬猫 109；58 条疾病写了 `keywords`；来源分级 A 36 / B 8 / C 12 / D 3 / E 8；200 张疾病示意图与 200 条疾病一一对应；仅限单一物种或性别的结构 7 个（锁骨、乳腺、前列腺、阴茎、睾丸、卵巢、子宫）。
