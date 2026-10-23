# 知识库维护手册

网站的所有知识都在 `content/` 目录的 YAML 文件里，一条知识一个文件。改文件、提交到 GitHub，校验通过后合并到 `main`，网站在几分钟内自动更新。不需要改任何代码。

## 1. 工作方式

```
在 GitHub 上改 content/ 里的文件 → 开 PR → 自动校验（约 1 分钟）
   → 绿色 ✓ 就合并到 main → 自动导入数据库并发布到 vet.amoroneself.com
```

- 校验不通过（红色 ✗）时，点进 “校验与发布” 的日志，会逐条列出 **哪个文件、哪一行、什么问题**。
- 改错了可以在 GitHub 上对那次提交点 “Revert”，回退同样会自动上线。
- 网站最多 1 分钟内显示新内容（接口有 60 秒缓存）。
- iOS App 读的是同一套接口：内容改了不用重新出包，App 下次联网时就会显示新内容（离线时先显示上次看过的）。
- 每条知识都有自己的网址，可以直接分享或收藏：疾病 `/disease/<id>`、临床指引 `/topic/<id>`、解剖结构 `/anatomy?s=<id>`、速查块 `/reference?to=<id>`。搜索引擎通过 `/sitemap.xml` 收录这些页面，页面标题和摘要取自条目的 `name` 和 `summary`，所以 `summary` 的第一句最好能单独说清这一条是什么。

## 2. 改一条已有的知识

1. 打开仓库 → `content/` → 找到文件，例如 `content/diseases/gdv.yaml`。
2. 点右上角铅笔图标编辑。
3. 页面底部选 “Create a new branch … and start a pull request”，提交。
4. 等 PR 页面上的检查变绿，点 “Merge pull request”。

## 3. 新增一条知识

复制同类型的一个现有文件，改文件名和内容。**文件名必须等于 `id`**（如 `id: lepto` → `lepto.yaml`），`id` 只能用英文字母、数字、`-`、`_`，全站唯一。

| 类型 | 目录 | 说明 |
|---|---|---|
| 解剖结构 | `content/structures/` | 必须与 3D 模型里的结构一一对应，新增结构需要同时改模型代码，一般不新增 |
| 疾病 | `content/diseases/` | 新增后还要渲染一张示意图（第 7 节） |
| 临床指引 | `content/topics/` | 按业务场景写的指引，见下方字段。**目前一篇都没有**；有第一篇后，“临床指引”才会出现在网站导航里 |
| 速查块 | `content/reference/` | 速查页的 10 个块，每块的数据形状固定（第 4 节），改数据可以，新增块需要改页面和校验 |
| 来源 | `content/sources.yaml` | 新来源加在 `sources:` 列表里；`tiers:` 是分级说明 |
| 系统 | `content/systems.yaml` | 12 个系统的名称、拉丁名、颜色、说明与排序；与 3D 模型的系统一一对应，不要增删 |
| 英国基准数据 | `content/epi/vetcompass-dog-2016.yaml`、`vetcompass-cat-2019.yaml`、`compare.yaml` | VetCompass 精确/分组诊断与犬猫对比，首页与数据页 § I 用 |
| 数据页（全球数据） | `content/epi/global/` 和 `content/epi/global.yaml` | 一个研究一张卡片；跨国位次对照和口径说明在 `global.yaml`，见第 4 节末尾 |

## 4. 字段

四类知识条目（结构、疾病、指引、速查块）共有：`id`、`name`（标题）、`order`（列表排序，整数，建议按 10 递增方便插入）、`sources`（来源 id 列表）、`review`（审核信息，见第 6 节）。结构、疾病、指引还可以写 `aliases`（可选：俗名、缩写、英文，用于搜索）和 `keywords`（可选：搜索词，见下）。校验对每种类型只认下面列出的字段，多写一个字段会报“未知字段”。

**别名只写这一条的其他名字，不写症状。** 别名会被当作病名：搜索时完整输入别名会把这一条标为“完全匹配”（回车直接打开），病例助手里问题提到别名也会让这一条排到前面。所以 `aliases` 只放俗名、缩写、英文名（如 `猫瘟`、`细小`、`GDV`、`CKD`）；症状、化验结果、类别词、病因或治疗（如 `过敏`、`黄疸`、`抽搐`、`便秘`、`心肌病`、`先天性心脏病`）不要写成别名——它们通常已经在概述或症状里，照样能搜到。正文里确实没有、但大家常用来搜索的说法（如 `打呼噜`、`抽风`），写在 `keywords` 里：能搜到这一条，但不算名字。英文缩写只按整词匹配（`PS` 不会命中 `PSS`）。

**解剖结构**（`content/structures/*.yaml`）

| 字段 | 必填 | 内容 |
|---|---|---|
| `latin`、`en` | ✓ | 拉丁名（按 NAV）、英文名 |
| `system` | ✓ | 所属系统 id，必须与 3D 模型里这个部件的系统一致 |
| `only` | | 只存在于一个物种时写 `dog` 或 `cat`（如锁骨只有猫有）；不写表示犬猫都有 |
| `sex` | | 只存在于一个性别时写 `male` 或 `female`（如子宫、前列腺）；页面会自动切到对应模型 |
| `summary` | ✓ | 概述（位置、毗邻） |
| `dog`、`cat` | ✓ | 犬、猫各一段（物种差异、常见病） |
| `clinical` | ✓ | 临床要点（列表） |
| `diseases` | ✓ | 相关疾病 id 列表（可为空 `[]`；疾病侧写的 `structures` 会自动合并进来） |

**疾病**（`content/diseases/*.yaml`）

| 字段 | 必填 | 内容 |
|---|---|---|
| `en` | ✓ | 英文名 |
| `system` | ✓ | 所属系统 id（见 `content/systems.yaml`） |
| `species` | ✓ | `[dog]`、`[cat]` 或 `[dog, cat]` |
| `urgency` | ✓ | `emergency` 急症 / `urgent` 尽快处理 / `routine` 常规 |
| `structures` | ✓ | 受累结构 id 列表（链接到 3D） |
| `figure` | ✓ | 示意图：`{ structures: [结构 id…], species: dog 或 cat（可选） }` |
| `summary` `risk` `prognosis` | ✓ | 概述、易感因素、预后（一段文字） |
| `signs` `dx` `tx` `tips` | ✓ | 症状、诊断、治疗原则、实习要点（列表，一行一条） |
| `diff` | | 犬猫差异 |
| `epi` | | VetCompass 排名：`[{ sp: dog, rank: 3, pct: 7.07 }]` |

**临床指引**（`content/topics/*.yaml`）

| 字段 | 必填 | 内容 |
|---|---|---|
| `kind` | ✓ | 场景类型：`workflow` 接诊与分诊、`exam` 体格检查、`lab` 实验室检查解读、`imaging` 影像、`procedure` 操作规范、`anesthesia` 麻醉与镇痛、`inpatient` 住院护理与输液、`emergency` 急诊与重症、`drug` 药物（不含剂量）、`nutrition` 营养、`behavior` 行为、`prevention` 预防保健、`biosecurity` 院感与人畜共患病、`communication` 客户沟通、`regulation` 法规与病历 |
| `species` | ✓ | 同上 |
| `scenario` | ✓ | 场景标签，如 `[接诊, 急诊]` |
| `summary` | ✓ | 一段概述 |
| `sections` | ✓ | `- heading: 小标题` 下面写 `text:`（一段）或 `items:`（列表） |
| `related` | ✓ | 相关的疾病、结构、指引 id（可为空 `[]`） |

示例见 `tests/fixtures/topics/triage-sample.yaml`。

**速查块**（`content/reference/*.yaml`，10 个块缺一不可）

| 字段 | 必填 | 内容 |
|---|---|---|
| `short` | | 目录里的短名（不写用 `name`） |
| `latin` | ✓ | 拉丁标题 |
| `note`、`footnote` | | 块顶部的说明、底部的脚注；**只有这两处可以写引用、链接和加粗** |
| `data` | ✓ | 该块的数据，形状由块 id 决定（见下），里面只能写纯文字和数字 |

| 块 id | `data` 里必须有 |
|---|---|
| `vitals` | `vitals`: 列表，每项 `{ key, name, unit, dog: [下限, 上限], cat: [下限, 上限], axis: [轴下限, 轴上限], note?, src? }`；`table`: 每行 4 列 `[项目, 犬, 猫, 说明]` |
| `vaccines` | `dog`、`cat`: 各含 `core`、`conditionalCore`（列表）、`schedule`（列表，每项 `{ label, text }`）、`nonCore`、`notRecommended`；`notes`: 文字列表 |
| `bcs` | `bcs`: 每行 3 列 `[分数, 标签, 描述]`；`mcs`: 每行 2 列 |
| `pain` | `scales`: 列表，每项 `{ name, species, text, threshold }` |
| `dehydration` | `levels`: 每行 2 列 `[程度, 体检表现]` |
| `toxins` | `toxins`: 列表，每项 `{ name, sp, organ, signs, note }` |
| `access` | `venipuncture`: 列表，每项 `{ site, id（结构 id）, dog, cat }`；`injection`: 每行 3 列 `[操作, 部位与注意, 结构 id]` |
| `flags` | `flags`: 列表，每项 `{ title, text, id（疾病 id 或 null）}`；链接到的疾病应是急症，否则校验给警告 |
| `cpr` | `steps`: 文字列表 |
| `iris` | `creatinine`、`sdma`: 每行 3 列 `[分期, 犬, 猫]` |

**来源**（`content/sources.yaml` 的 `sources:` 列表）

| 字段 | 必填 | 内容 |
|---|---|---|
| `id` | ✓ | 只能用小写字母、数字、`_`（句内引用 `[@id]` 只认这些字符） |
| `tier` | ✓ | `A` 术语标准与指南共识 / `B` 教科书与手册 / `C` 流行病学与原创研究 / `D` 国内标准 / `E` 行业数据 |
| `title`、`who`、`year` | ✓ | 标题、作者或机构、年份（整数） |
| `journal`、`doi`、`url`、`note` | | 期刊与卷期、DOI、链接（必须 `http(s)://` 开头）、备注 |
| `verified` | | `true` 表示已对照原文核对了数字，网站显示“已核对原文” |

**系统**（`content/systems.yaml`）：每项 `id`、`name`、`en`、`latin`、`color`（`#RRGGBB`）、`desc`、`order`。

**英国基准数据**（`content/epi/vetcompass-*.yaml`）：`id`、`source`、`species`（`dog` 或 `cat`）、`year`、`n`、`clinics`（可选）、`withDisorder`、`sampleNote`（可选：数据页样本量卡片下的一行说明，可写引用；不写时显示“N 家诊所 · 随机抽样”）、`precise`（每行 `[中文, 原文, 患病率, 下限, 上限, 疾病 id 或 null]`，置信区间必须包住患病率）、`grouped`（每行 `[中文, 原文, 患病率]`）。`compare.yaml` 的 `rows` 每行 `[名称, 犬 %, 猫 %]`；`note` 是对比图下的一句结论，必须注明出处。

数据页上的数字、结论和来源都从这些文件读取，页面代码里不写数字；改数据时只改 YAML。

**数据页研究卡片**（`content/epi/global/*.yaml`，同一 `region` 的卡片合成一张，用标签页切换）

| 字段 | 必填 | 内容 |
|---|---|---|
| `region` | ✓ | 国家/地区，如 `日本`、`美国 · 北美` |
| `name`、`tab` | ✓ / | 卡片标题；`tab` 是标签页上的短名（可选） |
| `source` | ✓ | 来源 id |
| `period` | ✓ | **数据年份**（不是发表年份），如 `2025`、`2016–2021` |
| `population` | ✓ | `clinic` 诊所病历 / `insurance` 保险理赔 / `survey` 主人问卷 / `hospital` 连锁医院病历 |
| `n`、`metric` | ✓ | 样本量（没有就写“未披露”）；一句话说明指标怎么算 |
| `kind` | ✓ | `rate` 有比例（画条形图）/ `ranked` 只有排名 / `single` 单个数字 |
| `series` | rate、ranked | `- { sp: dog, label: 犬, rows: [...] }`。rate 每行 `[中文, 原文, 数值, 疾病id 或 null]`；ranked 按名次排列，每行 `[中文, 原文, 疾病id 或 null, 上期位次]`，上期位次可省略，新进榜写 `new` |
| `rows` | single | 每行 `[指标, dog 或 cat, 数值, 下限, 上限, 疾病id 或 null, 来源id]`；没有置信区间写 `null`，来源 id 可省略 |
| `decimals` `tables` `note` `anchor` | | 小数位数；附加表格 `{ title, head, rows }`；说明（可写引用）；`anchor: true` 放在英国部分 |

`content/epi/global.yaml` 里 `kpis` 是数据页顶部的数字卡片（英国两项抽样研究的样本量由数据集自动生成，`kpis` 写其余的），每项 `{ label: 标题, value: 数字, decimals: 小数位（可选）, unit: 单位（可选，如 万）, sub: 一行说明（可写引用） }`。`ranks` 是跨国位次对照表：每个单元格写 `[位次, 原文名称]`，原文没有位次写 `[null, 说明]`，不在该来源前 N 名里写 `null`。`notes` 是口径说明，每条一段，必须注明出处。**不同来源的数字不能放在同一条数值轴上比较**，新增数据时请写清人群和指标。

## 5. 写作规则

- **出处**：在句末写 `[@来源id]`，可带位置：`[@ettinger, 第 250 章]`。网站上显示为可点击的上标编号。**临床指引的每一段、每一条都必须有出处**，否则校验不通过。疾病和结构建议也逐句标注。
- **站内链接**：`[[gdv]]` 或 `[[uo|公猫尿道梗阻]]`，可链接到结构（打开 3D）、疾病、指引。
- **加粗**：`**急症**`。
- 除这三种标记外，文字按原样显示，不能写 HTML。
- **不写药物剂量**（知识库条目）。可以写药物类别、适应证、禁忌、物种差异。病例助手的 AI 回答可以给出剂量，但那是模型的知识，页面一律标为“剂量仅供参考”，不进入知识库。校验会拦下剂量写法：数字加 `mg/kg`、`μg/kg`、`U/kg`、`mg/m2` 等，给药间隔 `q12h`，以及 `sid`/`bid`/`tid`/`qid`。化验和生理数值（`mg/dL`、`mmol/L`、`U/L`、`mL/kg/h` 尿量或输液速度）不受影响。
- 中文冒号、括号随意；但 YAML 的“字段名: 值”之间必须是英文冒号加空格，缩进用空格（不要用 Tab）。一行里如果以 `[`、`{`、`*`、`&`、`!`、`|`、`>`、`%`、`@` 开头，或包含 “`: `”，整段用英文双引号括起来。

## 6. 审核

每条知识都有：

```yaml
review: { status: pending, by: null, date: null }
```

执业兽医审核后改为：

```yaml
review: { status: reviewed, by: 张医生, date: 2026-11-02 }
```

- 网站显示 “已审核 · 审核人 · 日期”。
- 审核那次提交之后文件又被修改（改了 `review` 以外的内容），校验会给出警告，网站显示 “审核后有修改”，提醒重新审核。重新审核时把 `review` 的日期改成新日期，警告就会消失。`review` 写成一行（如上）或分成 `status:`、`by:`、`date:` 多行都可以。
- “最后更新”日期不用填，自动取该文件最后一次提交的日期。

## 7. 新疾病的示意图

每种疾病在疾病库和详情页有一张受累结构示意图，由 3D 模型渲染（`public/img/dx/<id>.webp`）：

```bash
npm install
npm run db:local
npm run dev
```

浏览器打开 `http://localhost:5173/tools/render.html`，在控制台运行 `figures(['新疾病id'])`，图片会保存到 `public/img/dx/`，提交即可。没有图片时页面会留空，不影响其他内容。已经装好的 App 里没有新图片时，会改从网站读取。

## 8. 本地预览

```bash
npm install          # 第一次
npm run db:local     # 把 content/ 导入本地数据库（每次改完内容运行一次）
npm run dev          # 打开 http://localhost:5173
npm run check        # 只做校验
```

预览临床指引的样例：`node tools/build-data.mjs --extra tests/fixtures/topics && npx wrangler d1 execute vet-atlas-kb --local --file build/kb.sql`。

## 9. 发布

**自动**：合并到 `main` 后，GitHub Actions 依次运行校验、测试、导入数据库、构建、部署。

首次使用前需要一次性设置 Cloudflare API 令牌（由你本人操作）：

1. 打开 Cloudflare 控制台 → 右上角头像 → “My Profile” → “API Tokens” → “Create Token”。
2. 选择模板 “Edit Cloudflare Workers”。
3. 在权限里再加一行：“Account” → “D1” → “Edit”。
4. “Account Resources” 选你的账号；“Zone Resources” 选 “Specific zone” → `amoroneself.com`。
5. 创建后复制令牌（只显示一次）。
6. 打开 GitHub 仓库 → “Settings” → “Secrets and variables” → “Actions” → “New repository secret”，名称填 `CLOUDFLARE_API_TOKEN`，值粘贴令牌，保存。

没有配置令牌时，合并到 `main` 只做校验，发布步骤会跳过并在日志里说明。

**手动**（在已登录 wrangler 的电脑上）：`npm run deploy`。

### AI（病例助手）

- **密钥**由你本人设置，仓库里没有任何密钥。在项目文件夹运行下面的命令，出现 “Enter a secret value” 提示时粘贴 key 并回车：
  - 阿里云百炼（通义千问）：`npx wrangler secret put DASHSCOPE_API_KEY --name vet-atlas`
  - Google（Gemini）：`npx wrangler secret put GEMINI_API_KEY --name vet-atlas`
  - DeepSeek：`npx wrangler secret put DEEPSEEK_API_KEY --name vet-atlas`

  命令里的名字必须原样照抄，key 只在提示出现后粘贴，不要写进命令。设置后立即生效。只设了其中一个，就只显示那一家的模型。
- **换模型**：改 `wrangler.toml` 里的 `AI_MODELS`（模型清单只在这里，代码里没有第二份；删掉这一行等于关闭病例助手）。格式是 `模型id:显示名称`，用英文逗号分隔；第一个可用的就是默认模型。Google 的模型 id 前面加 `gemini/`，DeepSeek 的加 `deepseek/`。改完提交并发布。
- **能看照片的模型**：`wrangler.toml` 里的 `AI_VISION` 列出可以接收照片的模型 id（逗号分隔）。只有列在这里的模型才会收到照片；换模型后请用一张小图真实测试一次再加进去（2026-10-20 的测试结果写在该文件的注释里）。
- **其他变量**（一般不用改）：`DASHSCOPE_BASE_URL` / `GEMINI_BASE_URL` / `DEEPSEEK_BASE_URL` 覆盖服务商地址；`CHEER_MODEL` 是搜索彩蛋用的模型（默认 `qwen3.7-plus`，走阿里云密钥）；本地 `.dev.vars` 里 `AI_MOCK=1` 用模拟回答，`AI_MOCK_DELAY` 调模拟的打字间隔（毫秒）。
- **费用**：不设口令、不限次数，费用记在你的阿里云 / Google / DeepSeek 账户上（设置了哪家的密钥，就只会用到哪家）。搜索彩蛋（`/api/ai/cheer`）每次会向阿里云发 2–4 个请求，也计费。建议在三家的控制台都设置费用预警。

## 10. 校验报错速查

| 报错 | 处理 |
|---|---|
| `x.yaml:12  …` YAML 格式问题 | 看第 12 行：多半是 Tab 缩进、重复的字段名、少了空格的冒号，或需要加引号的文字 |
| `未知字段 sumary` | 字段名拼错，对照第 4 节 |
| `缺少字段 summary` | 必填字段没写 |
| `文件名应为 xxx.yaml` | 文件名和 `id` 不一致 |
| `引用了不存在的结构/疾病/来源 xxx` | id 写错，或对应条目还没建 |
| `句内引用了未知来源 xxx` | `[@xxx]` 里的来源不在 `content/sources.yaml` 中 |
| `第 2 节第 3 项缺少引用` | 临床指引的这一条没有 `[@来源]` |
| `已审核但缺少审核人或日期` | `review` 里 `by`、`date` 要填，日期格式 `YYYY-MM-DD` |
| `3D 模型中没有 xxx` | 新增了结构但 3D 模型里没有对应部件 |
| `字段 sources 应为 id 列表` | 列表字段只写了一个值，应写成 `sources: [ msd ]` |
| `字段 keywords 应为文字列表` | 搜索词写成列表：`keywords: [ 打呼噜, 抽风 ]` |
| `tx第 2 项：疑似药物剂量“0.2 mg/kg”` | 删掉剂量和给药频次，只写药物类别和原则（第 5 节） |
| `sources 第 3 项应为“字段: 值”结构` | `sources.yaml` 里这一项只写了文字，应为 `{ id: …, tier: …, title: … }` |
| `缺少速查块 flags` / `vitals 第 1 项缺少 dog` | 速查页需要全部 10 个块，且每块的数据字段固定；对照原文件改回 |
| `速查数据里不支持标记` | 速查块的 `data` 里只能写纯文字；引用和链接写在 `note` 或 `footnote` 里 |
| `字段 url 必须以 http:// 或 https:// 开头` | 来源链接写完整网址 |
| `字段 color 应为 #RRGGBB 颜色` | 系统颜色写成如 `#c0392b` |
| `扩展名应为 .yaml（.yml 文件不会被读取）` | 把文件改名为 `.yaml` |
| `id xxx 重复（另见 …）` | 结构、疾病、指引、速查块共用一个 id 空间，换一个 id |
| `figure.species 为 cat，但这个病只适用于 dog` | 示意图物种要在 `species` 里；或示意结构只存在于另一物种 |
| `precise 第 3 行（…）的置信区间 … 没有包住 …` | VetCompass 行的下限 ≤ 患病率 ≤ 上限，对照原文改 |
| `链接到不存在的疾病 xxx` | 研究卡片或位次对照里的疾病 id 写错 |
| `src/three: 3D 模型里的 xxx 没有知识条目` | 模型里有部件但 `content/structures/` 里没有文件（改了模型代码才会出现） |
| 警告 `来源 xxx 未被引用` | 没有任何条目或数据页引用它；删掉或补引用 |
| 警告 `红旗征 … 关联的 xxx 不是急症` | 红旗征链接的疾病 `urgency` 不是 `emergency`，确认是否应链接到更具体的急症 |
| 警告 `审核后有修改（… 审核后又有提交，请重新审核）` | 见第 6 节 |
| 警告 `N 条仅有条目级引用（没有句内引用）` | 建议逐句补 `[@来源]`，不阻断发布 |
