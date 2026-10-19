# 宠医图谱 · 数据层升级设计

日期：2026-10-19 · 状态：已实现（已含你的决定：维护者主要是你；合并到 main 自动上线）。下文已按实现更新：来源分级 A–E、数据页文件、按提交判断的审核规则、速查块也必须有来源、实际的表和接口；第 8 节已被 AI 搜索设计取代。

## 1. 为什么要做

现在所有知识写死在 `src/data/*.js` 里，和前端代码一起打包。每加一条都要改 JS、重新部署；出处只标到整条（看不出哪句话出自哪里）；审核状态全站一个开关；没有自动校验进仓库。接下来要按实际业务场景（接诊、化验、麻醉、住院、急诊、沟通、法规……）大量补充知识，在现在的结构上做，规模一上去质量就管不住。

这次升级只做“地基”：把知识变成独立、可校验、可追溯的内容文件，发布时导入 Cloudflare D1 数据库，网站改为从数据库读取。**新的业务场景知识放到下一阶段**，用这次搭好的结构来写。

## 2. 目标、非目标、反目标

**目标**
1. 知识从代码里拆出来，成为仓库里的结构化内容文件，是唯一的“原始数据”。维护者（主要是你，加上我）改文件、提交即可，不用碰 JS。
2. 每次提交在 GitHub 上自动校验：字段、链接、来源、与 3D 模型的对应关系。校验不过就不能发布。
3. 支持**句子级引用**：任何一句话都可以标出自哪个来源；每条知识有自己的审核状态、审核人、审核日期和“最后更新”日期。
4. 发布时把内容导入 Cloudflare D1；网站通过同域名下的 `/api/*` 读取，搜索在服务端做。
5. 数据模型里加入“临床指引”（topic）类型，为下一阶段的业务场景内容做好准备，并有通用的展示页面。
6. **合并到 `main` 就自动上线**（你的决定）：GitHub Actions 校验、测试通过后，自动导入 D1 并部署网站。也保留在本机手动 `npm run deploy`。

**非目标（这次不做）**
- 网页后台、登录、在线编辑（维护者只有你，用 GitHub 改文件）。
- 撰写新的医学内容（下一阶段）。
- 药物剂量（继续不收录）。
- 改视觉设计或 3D 模型。

**反目标（做到了也算失败）**
- 迁移过程中丢失或改动任何一条现有知识。
- 网站明显变慢，或者接口出问题时页面一片空白。
- 出现没有来源的知识条目。
- 以后加知识还得改 JS 代码。

## 3. 约束

- Cloudflare 免费额度：Workers 每天 10 万次请求；D1 每天 500 万行读取、10 万行写入、5 GB 存储。
- 部署仍在 `vet.amoroneself.com`，不能影响主域名 `amoroneself.com`。
- 仓库是私有的，但不能提交任何密钥。Cloudflare API 令牌由你在 Cloudflare 后台创建，并由你存进 GitHub 仓库的 Secrets（`CLOUDFLARE_API_TOKEN`）；我不经手令牌。Cloudflare 账号 ID 不是密钥，写在 `wrangler.toml` 里。
- 国内可访问：不引入外部 CDN；接口和网站同域名。
- 保持现有技术栈：原生 JS + Vite + three.js + ECharts，Cloudflare Workers。
- Node.js ≥ 22.13（测试要用 Node 自带的 `node:sqlite`）；GitHub Actions 用 Node 24。

## 4. 已定的方案

### 4.1 数据流

```
content/*.yaml（GitHub 仓库，唯一原始数据）
   │  npm run check   校验（本地 + GitHub Actions 每次提交）
   │  npm test        单元测试
   ▼
npm run build:data   → build/kb.sql（全量导入脚本）+ 数据版本号
   ▼
wrangler d1 execute  → D1 数据库 vet-atlas-kb（你的 Cloudflare 账号）
   ▼
worker.js  /api/*    → 只读 JSON 接口（带缓存）
   ▼
前端各页面            → 按需请求，启动时只取一份轻量索引
```

`npm run deploy` 按顺序执行：校验 → 测试 → 生成数据 → 导入 D1 → 构建前端 → 部署 Worker。任何一步失败就停止，不会部署半成品。

### 4.2 内容文件

一条知识一个文件，便于在 GitHub 上看改动、回退。格式用 YAML（中文可读、长文本友好）。

```
content/
  systems.yaml                 12 个系统（名称、拉丁名、颜色、说明、顺序）
  sources.yaml                 分级说明 tiers（A 术语标准与指南共识、B 教科书与手册、C 流行病学与原创研究、
                               D 国内标准与行业文件、E 行业数据）+ 全部来源（分级、是否已核对原文）
  structures/<id>.yaml         解剖结构（id 必须与 3D 模型一致）
  diseases/<id>.yaml           疾病
  topics/<id>.yaml             临床指引（下一阶段的业务场景内容）
  reference/<block>.yaml       临床速查各块（生命体征、疫苗、BCS、疼痛、中毒、CPR、IRIS……），
                               每块保留现在的字段结构，速查页的各个专用展示组件不变，只换数据来源
  epi/<dataset>.yaml           流行病学数据集（VetCompass 犬 2016、猫 2019）
  epi/compare.yaml             犬猫分组对照表——其中犬“心脏病”取自原文第 16 行，不能由前 15 行推出，需单独保存
  epi/global/<study>.yaml      数据页的全球研究卡片（一个研究一张，同一 region 合成一张卡片）
  epi/global.yaml              跨国位次对照 ranks 和口径说明 notes
```

示例（疾病）：

```yaml
id: mmvd
name: 犬黏液瘤性二尖瓣病
en: Myxomatous mitral valve disease
system: cardiovascular
species: [dog]
urgency: urgent            # emergency | urgent | routine
order: 130                 # 列表排序（迁移时按现有顺序生成）
structures: [heart, pulmonaryVeins]
figure:                    # 示意图（原 images.js 里的配置）
  structures: [heart, pulmonaryVeins]
  species: dog             # 可选；不写则取 species 的第一个（糖尿病、胃肠道异物现为猫）
summary: >-
  二尖瓣发生黏液瘤样退行性变……犬最常见的获得性心脏病。[@acvim_mmvd]
signs:
  - 左侧心尖部收缩期杂音（多为首个发现）[@acvim_mmvd]
  - 咳嗽、运动耐量下降
sources: [acvim_mmvd, vc_dog]   # 条目级来源（迁移来的旧条目只有这一层）
review:
  status: pending          # pending 待审核 | reviewed 已审核
  by: ~
  date: ~
```

**写作规则**
- 句中用 `[@来源id]` 标出处，可带位置：`[@ettinger, 第 250 章]`。网站上显示为上标编号，点击跳到该条的参考文献。
- 文本里只允许两种标记：`**加粗**` 和 `[@…]`。其余一律按纯文本显示（不允许 HTML）。
- “最后更新”不用手填：构建时取该文件最后一次 git 提交的日期。
- 审核：改为 `reviewed` 时必须填 `by` 和 `date`。“审核后有修改”按**提交**判断，不比日期（审核往往隔一两天才提交）：最近一次改动 `review` 值的提交记下了审核；之后又有提交（或未提交的改动）而 `review` 没变，就是审核后改过内容，校验给出警告，网站显示“审核后有修改”。比较的是解析后的 `review` 值，写成一行或分多行都行（`kb/git.mjs`）。
- `order` 控制列表顺序（侧栏、疾病库、来源页），迁移时按现有顺序以 10 为步长生成，方便以后插入。

**临床指引（topic）类型**：为业务场景内容准备的通用结构。

```yaml
id: triage-basics
kind: workflow       # 见下方清单
title: 接诊分诊的基本流程
en: Triage basics
species: [dog, cat]
scenario: [接诊, 急诊]
summary: ……[@来源]
sections:
  - heading: 第一眼评估
    items:
      - ……[@来源]
related: [gdv, uo, hcm]      # 可关联疾病、结构、其他指引
sources: [...]
review: { status: pending, by: ~, date: ~ }
```

`kind` 的初始清单（我的判断，下一阶段可增减）：接诊与分诊 workflow、体格检查 exam、实验室检查解读 lab、影像 imaging、操作规范 procedure、麻醉与镇痛 anesthesia、住院护理与输液 inpatient、急诊与重症 emergency、药物（不含剂量）drug、营养 nutrition、行为 behavior、预防保健 prevention、院感与人畜共患病 biosecurity、客户沟通 communication、法规与病历 regulation。

### 4.3 校验规则（`npm run check`）

错误（阻止发布）：
- 必填字段缺失、类型不对、枚举值不合法（system、species、urgency、kind、review.status）。
- 所有 id 唯一；文件名与 id 一致。
- 引用的结构、疾病、指引、来源都必须存在；`[@id]` 必须是已知来源。
- 每条知识至少有一个来源（句内或条目级），**速查块也一样**（以前速查块缺来源只算警告）。
- **临床指引**的每个段落/列表项至少带一个 `[@…]`（新内容必须句子级引用）。
- 解剖结构与 3D 模型一一对应（沿用现有检查）。
- `reviewed` 缺审核人或日期。
- 文本中出现 HTML 标签。
- 文本中出现药物剂量写法（数字加 mg/kg、μg/kg、U/kg、mg/m² 等，`q12h`，`sid/bid/tid/qid`）；化验和生理单位不算。
- 速查块的数据字段不全（速查页需要全部 10 个块）；数据页卡片的行格式不对。

警告（不阻止发布，输出汇总）：
- 审核后又被修改。
- 仅有条目级引用、没有句内引用的条目数量（迁移来的旧条目都在这里，作为以后补引用的待办清单）。
- 被引用次数为 0 的来源。
- 红旗征链接到的疾病不是急症（`urgency` 不是 `emergency`）。

### 4.4 数据库（D1：`vet-atlas-kb`）

采用“关系表 + JSON 字段”：常用于筛选、排序、搜索的字段单独成列，各类型的完整内容放在 `body`（JSON）里。

| 表 | 主要字段 |
|---|---|
| `entries` | `id` 主键, `type`（structure/disease/topic/reference）, `name`, `en`, `latin`, `system`, `species`（JSON）, `only_sp`, `sex`, `kind`, `urgency`, `ord`, `aliases`（JSON）, `summary`, `body`（JSON）, `search_text`, `review_status`, `reviewed_by`, `reviewed_at`, `updated_at`, `changed_after_review` |
| `links` | `a`, `b`, `kind`（structure–disease、topic–相关条目）；结构↔疾病双向合并去重 |
| `systems` | 12 个系统 |
| `tiers` | 来源分级 A–E 的名称和说明 |
| `sources` | 来源全部字段 + `cited_by`（被引用的条目数；出现在数据页的再加 1） |
| `citations` | `entry_id`, `source_id`, `pos`（参考文献编号：句内引用按阅读顺序在前，条目级补在后）, `inline`（是否句内引用） |
| `epi_datasets` / `epi_rows` | 数据集元信息；每行：类型（精确诊断/分组）、名次、中英文名、患病率、95% CI、关联疾病 |
| `epi_compare` | 犬猫分组对照表 |
| `epi_studies` | 数据页研究卡片，每张一行（`body` 为 JSON） |
| `epi_global` | 跨国位次对照 `ranks` 和口径说明 `notes`（JSON） |
| `meta` | 数据版本（git 提交号；有未提交改动时加 `-dirty`）、生成时间、各类条目数量、已审核/待审核/审核后有修改数量 |

每次发布全量重建（数据量小，几秒钟）。导入失败时发布中止，前端不会被更新。

### 4.5 接口（Worker，`/api/*`，只读）

| 接口 | 用途 |
|---|---|
| `GET /api/index` | 启动时取一次：所有条目的 id、类型、名称、系统、物种、紧急度、审核状态 + 系统列表 + 链接。给导航、3D 标签、列表页用，几十 KB |
| `GET /api/entry/:id` | 单条完整内容，附带编号好的参考文献和相关条目名称 |
| `GET /api/list/:type` | 列表页卡片所需字段，`type` 为 `disease`、`structure` 或 `topic`（实现时取代了原定的 `/api/diseases`） |
| `GET /api/sources` | 来源页（含分级说明和被引用次数） |
| `GET /api/epi` | 数据页、首页排行（含全球研究卡片、位次对照和口径说明） |
| `GET /api/reference` | 临床速查各块 |
| `GET /api/search?q=` | 全站搜索（结构、疾病、指引、速查各块），按类型分组，带摘要片段；物种词和排序规则见 AI 搜索设计 5.2 |
| `GET /api/meta` | 数据版本、更新时间、审核统计（页脚显示） |

- 响应带数据版本的 ETag，Worker 用 Cloudflare 缓存挡住重复请求，减少 D1 读取；新数据发布后 1 分钟内生效。
- 中文搜索：~~3 个字及以上用 FTS5 trigram 全文索引，1–2 个字用 LIKE 匹配~~（已改）。现在整个知识库按发布（版本号 + 构建时间）在 Worker 内存里建一次索引，搜索在内存里匹配每个词并按相关度排序，每次搜索只读一次版本号；排序规则见 AI 搜索设计 5.2。
- `wrangler.toml` 增加 D1 绑定 `DB`，`run_worker_first` 增加 `/api/*`；其余静态资源照旧直接返回。

### 4.6 前端改造

- 新增 `src/api.js`：统一请求、内存缓存、错误处理。删除 `src/data/`。
- 各页面改为异步加载：先显示骨架/加载态，再填内容；接口失败显示“数据暂时无法加载”和重试按钮，不能白屏。
- 3D 查看器的结构名称、侧栏分组、全局搜索、首页统计数字都改从接口取。
- 句内引用渲染为上标编号；每条知识显示审核状态（待审核 / 已审核 · 审核人 · 日期 / 审核后有修改）和“最后更新”。
- 新增临床指引页 `#/topic/:id` 和列表页 `#/guides`；**有已发布的指引后**导航才显示该入口。
- 页脚显示数据版本和审核统计，替代现在的全站审核开关。
- `tools/render.html`（图版渲染）、`tools/video.html` 改为从接口取数据，继续可用。

### 4.7 开发与发布

- `npm run dev`：同时启动 Vite 和本地 Worker（本地 D1），Vite 把 `/api` 代理过去；`npm run db:local` 把内容导入本地 D1。
- GitHub Actions 两个流程：
  - **校验**：每次 push、每个 PR 运行 `npm ci`、`npm run check`、`npm test`。PR 上校验不过会标红，提示不要合并。
  - **发布**：推送到 `main`（包括合并 PR）且校验通过后，自动执行：生成数据 → 导入 D1 → 构建前端 → 部署 Worker。同一时间只跑一个发布（后来的排队）。检出完整 git 历史，保证“最后更新”日期正确。
  - 仓库里还没有 `CLOUDFLARE_API_TOKEN` 时，发布步骤跳过并在日志里写明原因，校验照常运行。
  - 令牌需要的权限（写进 `CONTENT.md`，供你创建时对照）：用 Cloudflare 的“编辑 Cloudflare Workers”模板，再加上“账户 → D1 → 编辑”；账户限定为你的账号，区域限定为 `amoroneself.com`。
- 推荐的改内容方式：在 GitHub 网页上直接改 YAML 并开 PR（或在本机改好推送），看校验结果，合并即上线；改坏了可以在 GitHub 上回退那次提交，回退同样会自动上线。
- 新建 D1 数据库 `vet-atlas-kb`（在你的 Cloudflare 账号里，用本机已登录的 wrangler 创建）。
- 新增 `CONTENT.md`：怎么加一条知识、YAML 字段说明、引用写法、审核流程、怎么为新疾病渲染示意图。

### 4.8 迁移

1. 一次性脚本把现有 `src/data/*.js` 转成 `content/` 下的 YAML（文字原样保留，含 `only`/`sex` 等字段，`order` 按现有顺序生成，`figure` 来自 `images.js`）。
2. **黄金对照测试**：从 YAML 读回的数据必须与旧 JS 模块里的每一条、每一个字段完全一致（结构↔疾病按合并后的结果比对）。通过后才删除旧文件。
3. 旧条目只有条目级来源，无法自动推断句子级引用；它们全部计入“仅条目级引用”的警告清单，状态保持“待审核”。

### 4.9 测试

用 Node 自带的测试工具（`node:test`）和 Node 自带的 SQLite（`node:sqlite`，与 D1 同为 SQLite）：
- 内容读取与每条校验规则：每条规则都有一个应当报错的样例。
- SQL 生成：导入内存 SQLite 后查询结果正确。
- 接口处理函数：用一个模仿 D1 接口的 SQLite 适配层测试每个 `/api/*`，包括中文 1/2/3 字搜索。
- 迁移黄金对照测试。
- 前端：在浏览器中逐页检查（桌面 + 手机宽度），包括接口失败时的提示。

## 5. 留给实现者决定

- YAML 解析库、校验写法（手写或用 schema 库）。
- `search_text` 的具体组成、搜索排序细节、FTS5 trigram 在 D1 上的可用性验证（不可用则全部走 LIKE）。
- Worker 缓存的具体实现（Cache API 的键、TTL）。
- 导入时是否用临时表 + 重命名来缩短不一致窗口。
- 加载态、错误提示的具体样式（遵守 `DESIGN.md`）。
- 本地开发时 Vite 与 Worker 的启动方式。

## 6. 风险

- **发布瞬间的数据不一致**：全量导入的几秒内接口可能读到部分数据；导入失败则发布中止。可接受，或用临时表规避（见第 5 节）。
- **D1 读取额度**：搜索会扫描整张表；按当前规模（约 200 条）每天数千次搜索在免费额度内，缓存进一步降低。内容到几千条时再评估。
- **首屏多一次请求**：启动索引几十 KB 且可缓存，预期影响小；需在验证阶段实测。

## 7. 范围追加（2026-10-19，你在设计确认后提出）

1. **D1 直接接上**：用本机已登录的 wrangler 创建 `vet-atlas-kb` 并接入（与在控制台点选等效）。自动发布用的 API 令牌仍由你创建并存进 GitHub Secrets。
2. **疾病库扩充**：从 40 种扩到约 100 种（新增 63 种，分 4 批：感染与寄生虫；皮肤、眼耳、口腔；消化、泌尿、生殖；心肺、神经、骨骼、血液、急诊）。每条有来源、3D 示意图，状态“待审核”。具体清单见实施计划 Task 13–16。（我的判断：先覆盖门急诊最常见、实习最常遇到的病种；若你说的“病例”是指真实病例记录，那是另一种内容类型，告诉我再加。）
3. **模糊搜索**：每个条目可写 `aliases`（俗名、缩写、英文——只写名字，不写症状）和 `keywords`（正文里没有、但常用来搜索的症状词和口语说法，能搜到但不算名字）；搜索忽略大小写、全半角、空格和标点；多个词按“同时包含”匹配（如“猫 呕吐”）；疾病的症状、病因、诊断文字也参与搜索。实现上只用 LIKE（我的判断：约 300 条规模下 1 个字到任意长度都一致可用；FTS5 推迟到条目数 > 2000 时再评估），替代 4.5 中的 FTS5 方案。
4. **文本标记补充**：除 `**粗体**` 和 `[@来源]` 外，增加 `[[条目id|文字]]` 站内链接（速查说明里本来就有指向 3D 结构的链接，指引内容也需要）。

## 8. AI 问答（2026-10-19 追加，你的决定已标注）

> **已被取代**：本节由 `2026-10-19-ai-search-design.md`（AI 搜索设计）取代。口令 `AI_PASSCODE`、每日和每 IP 上限、D1 的 `ai_usage` 表、Claude 模型、单独的 `#/ai` 页面都没有实现；现在接通义千问、Gemini、DeepSeek，不设口令和次数限制，对话在病例助手页 `#/ask`。下面保留原文仅作记录。

**你的决定**：凭口令使用；知识库优先，可用模型自身知识补充但要标明；默认 Claude、可切换通义千问；前端可选多个模型，默认最新；Claude 密钥为 Anthropic 官方控制台密钥；疾病库目标扩到约 200 种（之后可到 1000）。

- **页面** `#/ai`，导航“AI 问答”。首次使用输入口令（Worker 机密 `AI_PASSCODE`），通过后保存在本机浏览器；口令错误或未开通时给出明确提示。
- **模型清单**写在 `worker/ai/models.js`（可编辑）：Claude Opus 5.5（默认，当前最新的 Opus）、Claude Sonnet 5.5、Claude Haiku 5.5；通义千问 Max / Plus / Turbo（阿里的“自动指向最新稳定版”别名）。只显示已配置密钥的服务商。
- **检索**：对问题按中文双字词和英文单词打分，从结构、疾病、指引、速查中取最相关的 6 条，把正文（去标记）连同 id 交给模型。不使用向量库（条目数千以内足够）。
- **回答规则**（系统提示，固定、可缓存）：先依据检索到的条目回答，并用 `[[条目id|名称]]` 标注依据；条目中没有的内容可以补充，但必须单独成段并以“【模型补充】”开头；不给药物剂量；不确定时直说；建议就诊的情形要提醒；中文、简洁、分点。
- **对话**：支持多轮，浏览器发送最近 6 轮；服务端按最新问题重新检索。
- **调用方式**：Claude 用官方 `@anthropic-ai/sdk`，流式输出；Opus 5.5 / Sonnet 5.5 开启服务端拒答回退（`fallbacks: "default"`），Haiku 5.5 不支持则不开；effort 设为 `medium`。通义千问用阿里云百炼的流式接口（接口地址可用 `DASHSCOPE_BASE_URL` 修改，默认中国区）。
- **费用保护**：每天全站上限（`AI_DAILY_LIMIT`，默认 300 次）和每个 IP 上限（默认 60 次），记在 D1 的 `ai_usage` 表（不随知识库重建清空）。
- **密钥**：`ANTHROPIC_API_KEY`、`DASHSCOPE_API_KEY`、`AI_PASSCODE` 都是 Worker 机密，由你用 `wrangler secret put` 设置；仓库和日志里都不出现。本地开发用 `AI_MOCK=1` 的模拟回答测试界面。
- **反目标**：编造站内不存在的引用；给出剂量；口令或密钥出现在前端代码或接口响应里。
