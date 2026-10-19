# 数据层升级 + 疾病库扩充 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 知识从 JS 代码迁到仓库里的 YAML 内容文件，校验后导入 Cloudflare D1，网站经 `/api/*` 读取；搜索支持模糊匹配；疾病库从 40 种扩充到约 100 种；合并到 main 自动上线。

**Architecture:** `content/*.yaml` 是唯一原始数据 → `kb/`（Node：读取、校验、生成 SQL）→ D1 `vet-atlas-kb` → `worker/`（只读 JSON 接口 + 缓存）→ 前端 `src/kb.js` 启动时取轻量索引、各页面按需取详情。文本标记解析 `src/kb/text.js` 由 Node 和浏览器共用。

**Tech Stack:** 原生 JS (ESM)、Vite 6、Cloudflare Workers + D1、`yaml`（仅开发依赖）、`node:test` + `node:sqlite`（Node ≥ 22.13）、GitHub Actions。

**Spec:** `docs/superpowers/specs/2026-10-19-data-layer-design.md`（含第 7 节“范围追加”）

## Global Constraints

- Node.js ≥ 22.13；GitHub Actions 用 Node 24。浏览器端不新增运行时依赖；开发依赖只新增 `yaml`。
- D1 数据库名 `vet-atlas-kb`，绑定名 `DB`；Worker 名 `vet-atlas`；域名只用 `vet.amoroneself.com`；`account_id = "5beed6ba2903bf263de2b5f35bcbfe39"` 写入 `wrangler.toml`。
- 仓库不含任何令牌；GitHub Secret 名 `CLOUDFLARE_API_TOKEN`，由用户创建。
- 文本标记只允许三种：`**粗体**`、`[@来源id]` / `[@来源id, 位置]`、`[[条目id]]` / `[[条目id|显示文字]]`。其余按纯文本转义。（`[[…]]` 是本计划对设计 4.2 的补充：速查注释里本来就有指向 3D 结构的链接，指引内容也需要。）
- 所有条目类型统一用 `name` 字段作标题（设计示例里 topic 的 `title` 统一改为 `name`），系统字段统一叫 `system`（旧数据里叫 `sys`）。
- 枚举：`species` ∈ dog|cat；`urgency` ∈ emergency|urgent|routine；`review.status` ∈ pending|reviewed；`tier` ∈ A|B|C|D；topic `kind` ∈ workflow|exam|lab|imaging|procedure|anesthesia|inpatient|emergency|drug|nutrition|behavior|prevention|biosecurity|communication|regulation。
- 不收录药物剂量。界面文案中文，遵守 `DESIGN.md`。
- 搜索：本阶段只用 LIKE（对规范化后的 `search_text` 逐词 AND 匹配），不建 FTS5。理由：条目约 300 条，LIKE 对 1 个字到任意长度一致可用；设计 4.5 的 FTS5 推迟到条目数 > 2000 时再评估。
- 每个任务结束时 `npm test` 与 `npm run check` 都必须通过（Task 3 之前 `check` 仍用旧脚本）。

## Review Focus

1. 接口不可用或很慢时首次打开网站 → 显示“数据暂时无法加载”和可用的重试按钮，绝不白屏（Task 8 验证步骤）。
2. 旧书签 / 外链指向不存在的 id（`#/disease/foo`、`#/anatomy?s=bar`、`#/topic/x`）→ 友好的“未找到”，不报错（Task 6 测试 404；Task 9 验证步骤）。
3. 搜索框输入 `%`、`_`、引号、反斜杠、全角字符、超长串、纯空格、大小写混合缩写（`Gdv`、`ＣＫＤ`）→ 不出 SQL 错误，通配符被转义，规范化后能命中（Task 6 测试）。
4. 用户在 GitHub 网页上改 YAML 的常见手误：Tab 缩进、重复键、字段名拼错（`sumary`）、文件名与 id 不一致、用了全角冒号 → `npm run check` 报出文件名和行号，而不是崩溃或静默通过（Task 2、Task 4 测试）。
5. 引用标记写错（`[@ msd]`、`[@msd`、`【@msd】`、未知来源 id）或链接到不存在的条目 → 校验报错，网站不会把半截标记原样显示（Task 1、Task 4 测试）。

---

## 文件结构

| 路径 | 职责 |
|---|---|
| `content/systems.yaml` | 12 个系统 |
| `content/sources.yaml` | `tiers` + `sources` 列表 |
| `content/structures/<id>.yaml` | 解剖结构（104） |
| `content/diseases/<id>.yaml` | 疾病（40 → ~100） |
| `content/topics/<id>.yaml` | 临床指引（本阶段为空目录 + `.gitkeep`） |
| `content/reference/<id>.yaml` | 速查 10 块：vitals, vaccines, bcs, pain, dehydration, toxins, access, flags, cpr, iris |
| `content/epi/<id>.yaml` | `vetcompass-dog-2016`, `vetcompass-cat-2019`, `compare` |
| `src/kb/text.js` | 文本标记解析 / 去标记 / 渲染（Node + 浏览器共用） |
| `src/kb/normalize.js` | 搜索规范化（Node + 浏览器共用） |
| `kb/load.mjs` | 读 YAML → `Content` |
| `kb/validate.mjs` | 校验规则 |
| `kb/git.mjs` | git 日期与数据版本 |
| `kb/build.mjs` + `kb/schema.sql` | 生成行与 SQL |
| `worker/index.js` | Worker 入口：`/api/*`、`/video/*`、其余静态资源 |
| `worker/api.js` | 接口处理（纯函数，D1 风格的 db 参数） |
| `worker/range.js` | 视频字节范围（从现 `worker.js` 迁出） |
| `src/kb.js` | 浏览器端：启动索引 + 接口请求缓存 |
| `src/views/topic.js`, `src/views/guides.js` | 临床指引详情 / 列表 |
| `tools/check.mjs` | 校验入口（改用 kb/） |
| `tools/build-data.mjs` | 生成 `build/kb.sql` |
| `tools/dev.mjs` | 同时启动 Vite 与 `wrangler dev` |
| `tools/migrate.mjs` | 一次性迁移（Task 11 删除） |
| `tests/*.test.mjs`, `tests/helpers/d1.mjs`, `tests/fixtures/` | 测试 |
| `.github/workflows/ci.yml` | 校验 + main 自动发布 |
| `CONTENT.md` | 维护者手册 |

### 数据形状（各任务共用）

```
Content = {
  systems:    [{ id, name, en, latin, color, desc, order }],
  tiers:      { A: { name, desc }, B, C, D },
  sources:    [{ id, tier, title, who, year, journal?, doi?, url?, note?, verified? }],
  structures: [{ id, name, latin, en, system, only?, sex?, order, aliases?, summary, dog, cat, clinical[], diseases[], sources[], review }],
  diseases:   [{ id, name, en, system, species[], urgency, order, aliases?, structures[], figure: { structures[], species? },
                 epi?[{ sp, rank, pct, label? }], summary, risk, signs[], dx[], tx[], prognosis, tips[], diff?, sources[], review }],
  topics:     [{ id, kind, name, en?, species[], scenario[], order, aliases?, summary, sections[{ heading, text?, items?[] }], related[], sources[], review }],
  reference:  [{ id, name, latin, order, note?, sources[], data }],
  epi:        { datasets: [{ id, source, species, year, n, clinics?, withDisorder, precise[[name,en,pct,lo,hi,diseaseId|null]], grouped[[name,en,pct]] }],
                compare: [[name, dogPct, catPct]] },
}
review = { status: 'pending'|'reviewed', by: string|null, date: 'YYYY-MM-DD'|null }
每个条目对象另带不可枚举属性 _file（相对仓库根的路径），只用于报错信息。
```

---

### Task 1: 文本标记与搜索规范化（共用模块）+ 测试框架

**Files:**
- Create: `src/kb/text.js`, `src/kb/normalize.js`, `tests/text.test.mjs`, `tests/normalize.test.mjs`
- Modify: `package.json`（`"test": "node --test tests/"`，devDependencies 加 `yaml`）

**Interfaces:**
- Produces:
  - `parseMarkers(text: string) → { cites: {id, loc|null}[], links: {id, label|null}[] }`
  - `findMarkupErrors(text: string) → string[]`（中文错误描述）
  - `stripMarkup(text: string, nameOf?: (id) => string|undefined) → string`
  - `renderText(text: string, ctx: { cite(id, loc) → number|null, link(id) → {href, name}|null }) → string`（安全 HTML）
  - `normalize(s: string) → string`：全角转半角、转小写、去掉空白和中英文标点
  - `terms(q: string) → string[]`：按空白拆词后各自 `normalize`，去空、去重，最多 5 个，每个最多 32 字符

- [ ] **Step 1: 写失败测试** `tests/text.test.mjs`

```js
test('parseMarkers 读取引用与链接', () => {
  const r = parseMarkers('二尖瓣听诊区[@msd]，见[[heart|心脏]]与[@ettinger, 第 250 章]。[[mmvd]]');
  assert.deepEqual(r.cites, [{ id: 'msd', loc: null }, { id: 'ettinger', loc: '第 250 章' }]);
  assert.deepEqual(r.links, [{ id: 'heart', label: '心脏' }, { id: 'mmvd', label: null }]);
});
test('findMarkupErrors 抓出写错的标记', () => {
  for (const bad of ['[@ msd]', '[@msd', '【@msd】', '<b>x</b>', '[[heart', '**未闭合']) assert.ok(findMarkupErrors(`a${bad}b`).length, bad);
  assert.deepEqual(findMarkupErrors('**粗体**[@msd][[heart|心脏]]'), []);
});
test('stripMarkup 去掉标记、链接变文字', () => {
  assert.equal(stripMarkup('**急症**[@msd]，见[[heart]]', (id) => ({ heart: '心脏' })[id]), '急症，见心脏');
});
test('renderText 转义并生成上标与链接', () => {
  const html = renderText('<i>x</i> **重**[@msd][[heart|心脏]]', { cite: () => 1, link: () => ({ href: '#/anatomy?s=heart', name: '心脏' }) });
  assert.equal(html, '&lt;i&gt;x&lt;/i&gt; <b>重</b><sup class="cite"><a href="#ref-1">1</a></sup><a class="u" href="#/anatomy?s=heart">心脏</a>');
});
test('renderText 遇到未知链接只输出文字', () => {
  assert.equal(renderText('[[nope|某处]]', { cite: () => null, link: () => null }), '某处');
});
```

`tests/normalize.test.mjs`：

```js
test('normalize 统一全半角、大小写、空格和标点', () => {
  assert.equal(normalize('ＣＫＤ'), 'ckd');
  assert.equal(normalize(' G D V '), 'gdv');
  assert.equal(normalize('胃扩张-扭转（GDV）'), '胃扩张扭转gdv');
});
test('terms 拆词、去重、限长', () => {
  assert.deepEqual(terms('猫  呕吐 猫'), ['猫', '呕吐']);
  assert.deepEqual(terms('   '), []);
  assert.equal(terms('a b c d e f g').length, 5);
  assert.equal(terms('x'.repeat(100))[0].length, 32);
});
```

- [ ] **Step 2:** `npm i -D yaml && npm test` → FAIL（模块不存在）
- [ ] **Step 3:** 实现两个模块。标记用一个正则一次扫描：`\*\*(.+?)\*\*|\[@([a-z0-9_]+)(?:,\s*([^\]]+))?\]|\[\[([A-Za-z0-9_-]+)(?:\|([^\]]+))?\]\]`；`findMarkupErrors` 先移除所有合法标记，再查剩余文本里的 `[@`、`[[`、`【@`、`**`、`<[a-zA-Z/]`。
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** Commit `feat(kb): 共用文本标记与搜索规范化`

---

### Task 2: 读取内容文件

**Files:**
- Create: `kb/load.mjs`, `tests/load.test.mjs`, `tests/fixtures/content-min/**`（每类各 1–2 个最小合法文件：2 个系统、2 个来源、2 个结构、1 个疾病、1 个指引、1 个速查块、1 个 epi 数据集 + compare）

**Interfaces:**
- Produces: `loadContent(dir: string) → Promise<Content>`；YAML 语法错误时抛 `ContentError`，`err.issues: {file, line, message}[]`（收集所有文件的问题后一次抛出）。
- 读取规则：`structures/ diseases/ topics/ reference/ epi/` 下每个 `.yaml` 一条（`epi/compare.yaml` 形如 `{ rows: [...] }`）；集合按 `order` 升序（epi 数据集按文件名）；`sources.yaml` 形如 `{ tiers, sources: [...] }`；`systems.yaml` 形如 `{ systems: [...] }`。YAML 用 `parseDocument(text, { uniqueKeys: true, prettyErrors: true })`，`doc.errors` 非空即记一条 issue（含 `linePos`）。

- [ ] **Step 1: 写失败测试**

```js
test('读取最小内容集', async () => {
  const c = await loadContent('tests/fixtures/content-min');
  assert.equal(c.structures.length, 2);
  assert.equal(c.diseases[0].figure.structures[0], 'heart');
  assert.equal(c.structures[0]._file, 'tests/fixtures/content-min/structures/heart.yaml');
  assert.ok(!Object.keys(c.structures[0]).includes('_file'));
});
test('YAML 错误带文件名和行号，且一次报全', async () => {
  const dir = await copyFixtureWith({ 'structures/heart.yaml': 'id: heart\nname: 心脏\nname: 重复\n', 'diseases/mmvd.yaml': 'id: mmvd\n\tname: x\n' });
  await assert.rejects(loadContent(dir), (e) => e.issues.length === 2 && e.issues.every((i) => i.file && i.line > 0));
});
```

（`copyFixtureWith(overrides)` 是测试内的小工具：把 content-min 复制到临时目录并覆盖指定文件。）

- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** 实现 `loadContent`
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** Commit `feat(kb): 读取 YAML 内容文件`

---

### Task 3: 迁移现有知识（黄金对照）

**Files:**
- Create: `tools/migrate.mjs`, `tests/migration.test.mjs`, `content/**`（生成）

**Interfaces:**
- Consumes: 旧模块 `src/data/*.js`、`src/images.js` 的 `DX_FIGURES`；`loadContent`。
- 迁移映射：`sys→system`；`order` = 原顺序 ×10（结构按 `STRUCTURES` 的键顺序，疾病按 `DISEASES` 顺序，来源按 `SOURCES` 键顺序，速查块按 TOC 顺序）；疾病 `figure.structures` = `DX_FIGURES[i].ids`，仅当 `sp !== species[0]` 时写 `figure.species`；结构的 `diseases` 写**合并后**的列表（旧代码在加载时把疾病→结构的反向链接补进去，迁移后直接落盘）；`review: {status: pending, by: null, date: null}`。
- 速查块：数据数组原样放进 `data`（`vitals: {vitals, table}`、`bcs: {bcs, mcs}`、`access: {venipuncture, injection}`、`flags: {flags}`、`vaccines`、`pain`、`dehydration`、`toxins`、`cpr`、`iris` 各按原形状），`name/latin/note/sources` 从 `src/views/reference.js` 各节手工抄写（`note` 里指向 3D 的 `<a>` 改写为 `[[id|文字]]`）。
- YAML 输出用 `stringify(obj, { lineWidth: 0 })`，文字一字不改。

- [ ] **Step 1: 写失败测试** `tests/migration.test.mjs`：读 `content/` 与旧模块逐条比对。

```js
test('结构：104 条逐字段一致', async () => {
  const c = await loadContent('content');
  assert.equal(c.structures.length, 104);
  for (const s of c.structures) {
    const o = STRUCTURES[s.id];
    for (const k of ['name', 'latin', 'en', 'summary', 'dog', 'cat', 'clinical', 'sources']) assert.deepEqual(s[k], o[k], `${s.id}.${k}`);
    assert.equal(s.system, o.sys); assert.deepEqual(s.diseases, o.diseases);
    assert.equal(s.only, o.only); assert.equal(s.sex, o.sex);
  }
});
test('疾病：40 条逐字段一致，顺序不变', /* 同上，含 epi、diff、figure 与 DX_FIGURES 对应 */);
test('来源 32 条与分级说明一致', /* … */);
test('速查各块 data 与旧导出 deepEqual', /* VITALS/VITAL_TABLE/…/IRIS */);
test('epi：精确诊断、分组、对照表与元信息一致', /* DOG_PRECISE… COMPARE, DOG_META.n=22333, CAT_META.n=18249 */);
```

- [ ] **Step 2:** `npm test` → FAIL（content/ 不存在）
- [ ] **Step 3:** 实现 `tools/migrate.mjs` 并运行 `node tools/migrate.mjs`
- [ ] **Step 4:** `npm test` → PASS；`ls content/structures | wc -l` → 104，`ls content/diseases | wc -l` → 40
- [ ] **Step 5:** Commit `feat(content): 现有知识迁移为 YAML（逐字段对照通过）`

---

### Task 4: 校验规则 + `npm run check`

**Files:**
- Create: `kb/validate.mjs`, `kb/git.mjs`, `tests/validate.test.mjs`, `tests/git.test.mjs`
- Modify: `tools/check.mjs`（改为：`loadContent('content')` → 3D 模型 id 收集（沿用现逻辑）→ `gitDates` → `validate` → 打印错误/警告汇总；有错误时退出码 1）

**Interfaces:**
- Produces:
  - `validate(c: Content, opts: { modelIds?: Map<string, string> /* id→system */, dates?: Map<string, string> }) → { errors: string[], warnings: string[] }`，每条形如 `"content/diseases/mmvd.yaml: 引用了不存在的结构 hearts"`
  - `gitDates(root: string, files: string[]) → Map<string, 'YYYY-MM-DD'>`（未提交或有改动的文件取今天）
  - `contentVersion(root: string) → string`（`git rev-parse --short HEAD`，`content/` 有未提交改动时加 `-dirty`，不在 git 仓库时为 `local`）

规则（错误）：设计 4.3 全部条目，外加：未知字段（按类型的白名单）；文件名 ≠ id；`figure.structures` 和 `related`、`[[id]]` 指向不存在的条目；`aliases` 必须是字符串数组；`order` 必须是整数；`species` 包含结构的 `only` 时要一致。
规则（警告）：审核后有修改（`dates[file] > review.date`）；无句内引用的条目数（只报一行汇总 + 前 10 个 id）；被引用 0 次的来源。

- [ ] **Step 1: 写失败测试**：以 `content-min` 为基线，每条规则一个“改坏一处 → 断言出现对应错误”的用例；另有一个“基线无错误”的用例。示例：

```js
test('字段名拼错被当作未知字段', () => {
  const c = base(); c.diseases[0].sumary = c.diseases[0].summary; delete c.diseases[0].summary;
  const { errors } = validate(c, {});
  assert.ok(errors.some((e) => e.includes('未知字段 sumary')));
  assert.ok(errors.some((e) => e.includes('缺少字段 summary')));
});
test('临床指引每一项都要有句内引用', () => {
  const c = base(); c.topics[0].sections[0].items.push('没有出处的一句话');
  assert.ok(validate(c, {}).errors.some((e) => e.includes('第 1 节第 2 项缺少引用')));
});
test('审核后修改给出警告', () => {
  const c = base(); Object.assign(c.diseases[0].review, { status: 'reviewed', by: '张医生', date: '2026-10-01' });
  const { warnings } = validate(c, { dates: new Map([[c.diseases[0]._file, '2026-10-19']]) });
  assert.ok(warnings.some((w) => w.includes('审核后有修改')));
});
```

`tests/git.test.mjs`：在临时目录 `git init` + 提交一个文件，断言 `gitDates` 返回提交日期、修改后返回今天、`contentVersion` 带 `-dirty`。

- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** 实现 `validate`、`git.mjs`，改写 `tools/check.mjs`
- [ ] **Step 4:** `npm test` → PASS；`npm run check` → 无错误，警告里列出“144 条仅有条目级引用”
- [ ] **Step 5:** Commit `feat(kb): 内容校验与 npm run check`

---

### Task 5: 生成数据库数据

**Files:**
- Create: `kb/schema.sql`, `kb/build.mjs`, `tools/build-data.mjs`, `tests/build.test.mjs`, `tests/helpers/d1.mjs`
- Modify: `package.json`（`"build:data": "node tools/build-data.mjs"`），`.gitignore`（加 `build/`）

**Interfaces:**
- Produces:
  - `buildRows(c: Content, { dates: Map, version: string, builtAt: string }) → Rows`（键为表名、值为行对象数组）
  - `toSQL(rows: Rows, schemaSql: string) → string`：先 `DROP TABLE IF EXISTS` 全部表，再执行 schema，再 `INSERT`；不含 `BEGIN/COMMIT`（D1 文件导入不允许）。字符串用单引号转义。
  - `tools/build-data.mjs [--content dir] [--out build/kb.sql]`
  - `tests/helpers/d1.mjs`: `makeD1(sql: string) → D1Like`，内部 `new DatabaseSync(':memory:')` 执行 SQL；`D1Like.prepare(q).bind(...a).all() → {results}`、`.first() → row|null`（与 D1 返回形状一致）。

`kb/schema.sql`：

```sql
CREATE TABLE entries (
  id TEXT PRIMARY KEY, type TEXT NOT NULL,           -- structure | disease | topic | reference
  name TEXT NOT NULL, en TEXT, latin TEXT, system TEXT,
  species TEXT,                                      -- JSON 数组
  only_sp TEXT, sex TEXT, kind TEXT, urgency TEXT, ord INTEGER NOT NULL,
  aliases TEXT,                                      -- JSON 数组
  summary TEXT, body TEXT NOT NULL,                  -- body: 该类型其余字段的 JSON
  search_text TEXT NOT NULL,                         -- normalize() 后的：名称|英文|拉丁|别名|正文去标记
  review_status TEXT NOT NULL, reviewed_by TEXT, reviewed_at TEXT,
  updated_at TEXT NOT NULL, changed_after_review INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX entries_type ON entries(type, ord);
CREATE TABLE links (a TEXT NOT NULL, b TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (a, b, kind));
CREATE TABLE systems (id TEXT PRIMARY KEY, name TEXT, en TEXT, latin TEXT, color TEXT, descr TEXT, ord INTEGER);
CREATE TABLE tiers (tier TEXT PRIMARY KEY, name TEXT, descr TEXT);
CREATE TABLE sources (id TEXT PRIMARY KEY, tier TEXT, title TEXT, who TEXT, year INTEGER, journal TEXT, doi TEXT, url TEXT, note TEXT, verified INTEGER, ord INTEGER, cited_by INTEGER);
CREATE TABLE citations (entry_id TEXT NOT NULL, source_id TEXT NOT NULL, pos INTEGER NOT NULL, inline INTEGER NOT NULL, PRIMARY KEY (entry_id, source_id));
CREATE TABLE epi_datasets (id TEXT PRIMARY KEY, source_id TEXT, species TEXT, year INTEGER, n INTEGER, clinics INTEGER, with_disorder INTEGER);
CREATE TABLE epi_rows (dataset_id TEXT, kind TEXT, rank INTEGER, name TEXT, en TEXT, pct REAL, lo REAL, hi REAL, disease_id TEXT);
CREATE TABLE epi_compare (ord INTEGER PRIMARY KEY, name TEXT, dog_pct REAL, cat_pct REAL);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
```

要点：`citations.pos` = 句内引用按首次出现顺序编号，之后补条目级来源；`links` 中结构–疾病一律存为 `(结构id, 疾病id, 'sd')`（两侧声明合并去重），指引关联存 `(指引id, 目标id, 'rel')`；`meta` 写 `version`、`builtAt`、`counts`（JSON）、`review`（JSON：reviewed/pending/changedAfterReview）。疾病 `search_text` 额外包含 `signs`、`risk`、`dx`（症状检索）。

- [ ] **Step 1: 写失败测试**

```js
test('content-min 生成的 SQL 可导入并查询', () => {
  const db = makeD1(toSQL(buildRows(minContent, opts), schema));
  assert.equal(db.prepare("SELECT count(*) n FROM entries WHERE type='structure'").first().n, 2);
  assert.equal(db.prepare("SELECT value FROM meta WHERE key='version'").first().value, 'abc1234');
});
test('结构–疾病链接双向合并去重', /* 结构写了 mmvd、疾病也写了 heart → links 只有一行 */);
test('引用编号：句内按出现顺序，条目级补在后', /* summary 先 [@b] 后 [@a]，sources [a, c] → pos: b=1, a=2, c=3；inline: b,a=1，c=0 */);
test('含单引号与换行的文字原样往返', /* "O'Neill"\n第二行 */);
test('真实 content/ 全量生成无异常且条目数正确', /* structure 104、disease 40、reference 10 */);
```

- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** 实现 schema、`buildRows`、`toSQL`、`tools/build-data.mjs`、`makeD1`
- [ ] **Step 4:** `npm test` → PASS；`npm run build:data` → 生成 `build/kb.sql`，打印各表行数
- [ ] **Step 5:** Commit `feat(kb): 生成 D1 导入数据`

---

### Task 6: 只读接口

**Files:**
- Create: `worker/api.js`, `tests/api.test.mjs`

**Interfaces:**
- Consumes: `D1Like`（Task 5）、`normalize`/`terms`（Task 1）
- Produces: `handleApi(url: URL, db: D1Like) → Promise<Response>`（JSON，`content-type: application/json; charset=utf-8`）

| 路由 | 返回 |
|---|---|
| `/api/meta` | `{ version, builtAt, counts, review }` |
| `/api/index` | `{ meta, systems, entries: [{ id, type, name, en, latin, system, species, only, sex, kind, urgency, order, review: { status } }], links: [[a, b, kind]] }`，entries 按 type、ord 排序 |
| `/api/list/:type` | type ∈ disease/topic/structure，否则 404。`{ items }`；疾病卡片字段：`id, name, en, summary, species, system, urgency, aliases, signs, epi, figure, review, updated` |
| `/api/entry/:id` | `{ entry, sources, related }`：`entry` = 索引字段 + body 展开 + `review{status,by,date}` + `updated` + `changedAfterReview`；`sources` 按 `citations.pos` 排序的完整来源；`related` = 链接到的条目 `{id, type, name, system}`。不存在 → 404 `{ error: 'not_found' }` |
| `/api/sources` | `{ tiers, sources: [...含 citedBy] }`，按 tier、ord |
| `/api/epi` | `{ dog: { meta, precise, grouped }, cat: {…}, compare }`，数组形状与旧 `epi.js` 完全相同（视图少改动） |
| `/api/reference` | `{ blocks: [{ id, name, latin, note, sources: [...来源对象], data }] }` 按 ord |
| `/api/search?q=` | `{ q, groups: [{ type, items: [{ id, type, name, sub, snippet }] }] }`；`terms(q)` 为空 → `groups: []`；每个词一条 `search_text LIKE ? ESCAPE '\'`（转义 `\ % _`），AND；排序：名称/别名命中 > 英文/拉丁 > 正文，再按 ord；每组最多 20 条；`snippet` 为正文中第一个命中词前后各 24 字 |
| 其他 `/api/*` | 404 |

- [ ] **Step 1: 写失败测试**（基于 `content-min` + 两个额外疾病，内存 D1）

```js
test('index 只含轻量字段', async () => { const j = await get('/api/index'); assert.ok(!('summary' in j.entries[0])); });
test('entry 404', async () => { assert.equal((await raw('/api/entry/nope')).status, 404); });
test('1 个字、2 个字、多词与缩写都能搜到', async () => {
  assert.ok(hit(await get('/api/search?q=猫'), 'hcm'));
  assert.ok(hit(await get('/api/search?q=心脏'), 'heart'));
  assert.ok(hit(await get('/api/search?q=猫 呼吸'), 'hcm'));
  assert.ok(hit(await get('/api/search?q=ＧＤＶ'), 'gdv'));      // 别名 GDV
  assert.ok(hit(await get('/api/search?q=干呕'), 'gdv'));        // 症状
});
test('特殊字符不报错且不当作通配符', async () => {
  for (const q of ['%', '_', "'", '"', '\\', 'x'.repeat(500), '   ']) assert.equal((await raw('/api/search?q=' + encodeURIComponent(q))).status, 200, q);
  assert.equal((await get('/api/search?q=%')).groups.length, 0);
});
test('epi 形状与旧模块一致', async () => { const j = await get('/api/epi'); assert.deepEqual(j.dog.precise[0], ['牙周病', 'Periodontal disease', 12.52, 12.09, 12.97, 'periodontal']); });
```

- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** 实现 `handleApi`
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** Commit `feat(api): 只读知识库接口与模糊搜索`

---

### Task 7: Worker 接线 + 创建 D1 + 本地开发

**Files:**
- Create: `worker/index.js`, `worker/range.js`, `tests/range.test.mjs`, `tools/dev.mjs`
- Delete: `worker.js`
- Modify: `wrangler.toml`, `vite.config.js`（`server.proxy['/api'] = 'http://127.0.0.1:8787'`），`package.json`

**Interfaces:**
- `serveRange(request: Request, assets: Fetcher) → Promise<Response>`（现 `worker.js` 逻辑原样迁入）
- `worker/index.js`：`/api/*` → `handleApi(url, env.DB)`，GET 响应写入 `caches.default`，`Cache-Control: public, max-age=60`，`ETag: "<version>"`（从 `/api/meta` 同一次查询拿不到时用响应体哈希即可）；接口异常返回 500 JSON `{ error: 'server_error' }`；`/video/*` → `serveRange`；其余 → `env.ASSETS.fetch(request)`
- `wrangler.toml`：`main = "worker/index.js"`、`account_id`、`[[d1_databases]] binding="DB" database_name="vet-atlas-kb" database_id="<create 返回值>"`、`run_worker_first = ["/api/*", "/video/*"]`
- `package.json` scripts：`"dev": "node tools/dev.mjs"`、`"db:local": "npm run build:data && wrangler d1 execute vet-atlas-kb --local --file build/kb.sql"`、`"db:remote": "npm run build:data && wrangler d1 execute vet-atlas-kb --remote --file build/kb.sql --yes"`、`"deploy": "npm run check && npm test && npm run db:remote && vite build && wrangler deploy"`
- `tools/dev.mjs`：确保 `dist/` 存在，`wrangler dev --port 8787` 与 `vite` 并行启动，任一退出则全部退出。

- [ ] **Step 1:** 写 `tests/range.test.mjs`（把之前手工验证过的四种情况固化：`bytes=0-1`→206、`bytes=-500`→206 尾部、越界→416、无 Range→200 带 `Accept-Ranges`）→ `npm test` FAIL
- [ ] **Step 2:** 迁出 `serveRange`，`npm test` → PASS
- [ ] **Step 3:** `npx wrangler d1 create vet-atlas-kb`，把返回的 `database_id` 写入 `wrangler.toml`
- [ ] **Step 4:** `npm run db:local && npx wrangler dev --port 8787`，另开终端 `curl -s localhost:8787/api/meta` → 返回 `counts.structure = 104`；`curl -s "localhost:8787/api/search?q=%E5%BF%83%E8%84%8F"` → 命中 heart
- [ ] **Step 5:** Commit `feat(worker): 接入 D1 与接口路由`

---

### Task 8: 前端数据客户端与路由

**Files:**
- Create: `src/kb.js`
- Modify: `src/main.js`, `src/util.js`, `src/viewerHost.js`, `src/images.js`, `src/views/footer.js`, `src/styles.css`

**Interfaces:**
- Produces（`src/kb.js`）：
  - `boot() → Promise<void>`：取 `/api/index`；失败抛 `ApiError`
  - `kb.get(id)`、`kb.all(type)`（按 order）、`kb.systems`、`kb.system(id)`、`kb.linked(id) → string[]`、`kb.meta`
  - `api.entry(id)`、`api.list(type)`、`api.sources()`、`api.epi()`、`api.reference()`（各自缓存 Promise，失败时清除缓存以便重试）；`api.search(q)`（不缓存，调用方防抖 150 ms）
  - `class ApiError extends Error { status }`
- 路由约定（`main.js`）：视图可导出 `load(r) → Promise<data>`；`render(el, r, data)`；`title(r, data)`。首次进入先 `await boot()`。`load` 超过 150 ms 显示加载态；`ApiError.status === 404` → 未找到页；其他错误 → 错误页（“数据暂时无法加载” + “重试”按钮，点击重新执行 `route()`）。
- `util.js`：`anatomyHref/diseaseChip/sysChip` 改读 `kb`；`sourceList(sources: Source[])` 改收来源对象；`reviewBadge(review, { updated, changedAfterReview })` 显示“待审核 / 已审核 · 人 · 日期 / 审核后有修改”。
- 全局搜索：`openSearch` 改为调用 `api.search`；空查询时列出 `kb.all('reference')` 与前 8 个疾病；结果按组显示 `snippet`。
- 页脚：`kb.meta.version`、`builtAt`、审核统计替代 `REVIEW`。
- `images.js`：`dxFigure(d)` 改读 `d.figure`（Task 5 已在 list/entry 里给出），删除 `FIG`/`SPECIES_OVERRIDE`。

- [ ] **Step 1:** 实现上述改动（视图在 Task 9 改，本任务先让 `home` 以外的页面暂时仍从旧模块读也可，只要能运行）
- [ ] **Step 2:** `npm run dev`，浏览器打开首页 → 正常；搜索“心脏”“GDV”“猫 呕吐” → 有结果
- [ ] **Step 3: Review Focus 1 验证**：停掉 wrangler 进程后刷新 → 显示错误提示与重试按钮；重启 wrangler 后点重试 → 页面恢复
- [ ] **Step 4:** Commit `feat(web): 前端数据客户端、异步路由与服务端搜索`

---

### Task 9: 各页面改从接口读取 + 引用上标 + 审核信息

**Files:**
- Modify: `src/views/{home,anatomy,diseases,disease,data,reference,sources}.js`, `src/styles.css`

**Interfaces:**
- `home.load = () => Promise.all([api.epi(), api.reference()])`；`diseases.load = () => api.list('disease')`；`disease.load = (r) => Promise.all([api.entry(r.arg), api.epi()])`；`data.load = () => Promise.all([api.epi(), api.reference()])`；`reference.load = () => api.reference()`；`sources.load = () => api.sources()`；`anatomy` 不导出 load（用 `kb` 索引），选中结构时 `await api.entry(id)` 填充面板，期间面板显示骨架。
- 所有正文字段经 `renderText`，`cite` 用 entry 的 `sources` 顺序编号（`#ref-n` 锚点落在来源列表 `<li id="ref-n">`）；`link` 解析到 3D/疾病/指引地址。
- 疾病库筛选的关键词框：对 `name, en, aliases, summary, signs` 用 `normalize` + `terms` 做 AND 匹配（与服务端一致）。
- 速查页：节标题、拉丁名、说明、来源列表全部来自 `blocks`，各节专用渲染函数保留。
- 来源页：`citedBy` 用接口值。

- [ ] **Step 1:** 逐页改写
- [ ] **Step 2: 浏览器逐页验证**（桌面 1440 宽 + 手机 375 宽）：首页、3D（选中心脏、切换猫、`?s=clavicle` 自动切猫）、疾病库（筛选 + 关键词“呕吐”）、疾病详情（引用上标点击跳到来源）、数据页图表、速查页目录跳转、来源页
- [ ] **Step 3: Review Focus 2 验证**：`#/disease/foo`、`#/anatomy?s=bar` → 未找到提示 / 回退到无选中状态，控制台无错误
- [ ] **Step 4:** Commit `feat(web): 页面改读 D1 接口，显示句内引用与审核信息`

---

### Task 10: 临床指引页面

**Files:**
- Create: `src/views/topic.js`, `src/views/guides.js`, `tests/fixtures/topics/triage-sample.yaml`
- Modify: `src/main.js`（路由 `/topic`、`/guides`；`kb.all('topic').length > 0` 时导航显示“临床指引”）、`src/styles.css`、`tools/build-data.mjs`（`--extra <dir>` 合并额外内容目录，仅用于本地预览）

- [ ] **Step 1:** 实现两个页面（列表按 `kind` 分组；详情按 sections 渲染，带引用、关联条目、审核信息）
- [ ] **Step 2:** `node tools/build-data.mjs --extra tests/fixtures/topics && wrangler d1 execute vet-atlas-kb --local --file build/kb.sql`，浏览器验证 `#/guides`、`#/topic/triage-sample` 与导航入口；再不带 `--extra` 重新导入 → 导航入口消失
- [ ] **Step 3:** Commit `feat(web): 临床指引列表与详情页`

---

### Task 11: 移除旧数据模块，工具改用接口

**Files:**
- Delete: `src/data/`, `tools/migrate.mjs`, `tests/migration.test.mjs`
- Modify: `tools/render.js`（删掉 Fraunces 导入；系统列表、结构名称、疾病示意图配置改为 `fetch('/api/index')` 与 `fetch('/api/list/disease')`），`tools/video.js`（结构名称改读 `/api/index`）

- [ ] **Step 1:** 删除并修改
- [ ] **Step 2:** `grep -rn "src/data\|/data/" src tools` → 无结果；`npm test`、`npm run check`、`npm run build` → 全部通过
- [ ] **Step 3:** `npm run dev` 打开 `/tools/render.html` → 能渲染一张疾病示意图
- [ ] **Step 4:** Commit `refactor: 移除旧数据模块`

---

### Task 12: GitHub Actions 自动发布 + 维护文档

**Files:**
- Create: `.github/workflows/ci.yml`, `CONTENT.md`
- Modify: `README.md`, `DESIGN.md`（加“引用上标、审核徽标、加载/错误态”样式规则）

`ci.yml`：

```yaml
on: { push: {}, pull_request: {} }
concurrency: { group: deploy-${{ github.ref }}, cancel-in-progress: false }
jobs:
  verify:   # checkout(fetch-depth: 0) → setup-node 24 + npm cache → npm ci → npm run check → npm test → npm run build
  deploy:
    needs: verify
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    env: { CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }} }
    # 第一步：令牌为空 → echo "未配置 CLOUDFLARE_API_TOKEN，跳过发布" 并以成功结束
    # 否则：npm ci → npm run db:remote → npx vite build → npx wrangler deploy
```

`CONTENT.md`：新增/修改一条知识的步骤（GitHub 网页编辑 → 开 PR → 看校验 → 合并即上线）、每类 YAML 字段表、三种标记写法、审核流程、新疾病的示意图怎么渲染、令牌创建步骤（“编辑 Cloudflare Workers”模板 + 账户 D1 编辑；账户限定、区域限定 amoroneself.com；存为仓库 Secret `CLOUDFLARE_API_TOKEN`）。

- [ ] **Step 1:** 写文件，推送分支
- [ ] **Step 2:** `gh run watch` → verify 任务通过；deploy 任务在分支上不运行
- [ ] **Step 3:** Commit `ci: 校验与 main 自动发布；维护文档`

---

### Task 13–16: 疾病库扩充（每批 15 种）

**Files（每批）:** Create `content/diseases/<id>.yaml` ×15；Modify `content/sources.yaml`（新增来源）；Create `public/img/dx/<id>.webp`（用 `tools/render.html` 渲染）

**写作要求（每条）：** 全部必填字段；`aliases` 写常用别称、英文缩写、俗名（如“细小”“GDV”“猫瘟”）；`signs` 用主人和前台能说出口的描述（便于症状搜索）；每个段落或列表项末尾带 `[@来源]`；只用下表来源与已有来源，**不得编造来源**；不写药物剂量；`review.status: pending`。结构 id 只能用现有 104 个。

**新增来源（Task 13 一次加入 `sources.yaml`）：** `acvim_lepto`（Sykes JE 等，2023 ACVIM 钩端螺旋体共识，JVIM 37）、`ahs_hw`（美国心丝虫学会犬心丝虫指南 2024）、`aafp_retro`（Little S 等，2020 AAFP 猫逆转录病毒指南，JFMS 22:5–30）、`wavd_derm`（Moriello KA 等，皮肤真菌病共识，Vet Dermatol 2017;28:266）、`wavd_demodex`（Mueller RS 等，蠕形螨病共识，Vet Dermatol 2020;31:4）、`iscaid_pyoderma`（Hillier A 等，Vet Dermatol 2014;25:163）、`iscaid_uti`（Weese JS 等，Vet J 2019;247:8–25）、`iscaid_resp`（Lappin MR 等，JVIM 2017;31:279–294）、`esccap_worms`（ESCCAP GL1 犬猫蠕虫控制，第 6 版 2021）、`acvim_imha_dx`（Garden OA 等，JVIM 2019;33:313–334）、`acvim_imha_tx`（Swann JW 等，JVIM 2019;33:1141–1172）、`acvim_hepatitis`（Webster CRL 等，JVIM 2019;33:1173–1200）、`iris_aki`（IRIS AKI 分级 2016）、`aaha_onc`（Biller B 等，2016 AAHA 肿瘤指南，JAAHA 52:181–204）、`abcd_fiss`（Hartmann K 等，ABCD 注射部位肉瘤指南，JFMS 2015;17:606–613）、`esvc_dcm`（Dukes-McEwan J 等，犬 DCM 诊断建议，J Vet Cardiol 2003;5(2):7–19）、`gelatt`（Gelatt KN 主编，Veterinary Ophthalmology 第 6 版，2021）、`prc_adl`（《中华人民共和国动物防疫法》2021 年修订，D 级）。

| 批次 | id · 名称 · 物种 · 系统 · 紧急度 · 结构 |
|---|---|
| **13 感染与寄生虫** | kennelCough 犬传染性呼吸道疾病（犬窝咳）· dog · respiratory · routine · trachea larynx lungs ／ rabies 狂犬病 · dog cat · nervous · emergency · cerebrum brainstem ／ leptospirosis 钩端螺旋体病 · dog · urinary · urgent · kidneys liver ／ heartworm 心丝虫病 · dog cat · cardiovascular · urgent · pulmonaryArteries heart ／ felv 猫白血病病毒感染 · cat · lymphatic · routine · lymphNodes spleen ／ fiv 猫免疫缺陷病毒感染 · cat · lymphatic · routine · lymphNodes teeth ／ toxoplasmosis 弓形虫病 · cat dog · respiratory · urgent · lungs eye cerebrum ／ dermatophytosis 皮肤真菌病 · cat dog · integument · routine · skin ／ demodicosis 蠕形螨病 · dog · integument · routine · skin ／ sarcoptic 疥螨病 · dog · integument · routine · skin earCanal ／ earMites 耳螨 · cat dog · sensory · routine · earCanal ／ giardiasis 贾第鞭毛虫病 · dog cat · digestive · routine · smallIntestine ／ roundworms 肠道线虫感染（蛔虫、钩虫）· dog cat · digestive · routine · smallIntestine ／ tickBorne 犬蜱传病（埃立克体、无形体）· dog · lymphatic · urgent · spleen lymphNodes ／ babesiosis 犬巴贝斯虫病 · dog · lymphatic · urgent · spleen |
| **14 皮肤、眼耳、口腔** | pyoderma 浅表脓皮病 · dog · integument · routine · skin ／ malassezia 马拉色菌皮炎 · dog · integument · routine · skin earCanal ／ foodAllergy 食物不良反应 · dog cat · integument · routine · skin smallIntestine ／ eosinophilicGranuloma 猫嗜酸性肉芽肿复合征 · cat · integument · routine · skin tongue ／ mastCellTumor 肥大细胞瘤 · dog cat · integument · urgent · skin spleen ／ fiss 猫注射部位肉瘤 · cat · integument · urgent · skin epaxial ／ auralHematoma 耳血肿 · dog cat · sensory · routine · earCanal ／ otitisMedia 中耳炎与内耳炎 · dog cat · sensory · urgent · tympanicBulla facialNerve ／ kcs 干眼症 · dog · sensory · routine · eye ／ glaucoma 青光眼 · dog cat · sensory · emergency · eye opticNerve ／ cataract 白内障 · dog · sensory · routine · eye ／ cherryEye 第三眼睑腺脱出 · dog · sensory · routine · eye ／ uveitis 葡萄膜炎 · dog cat · sensory · urgent · eye ／ toothResorption 猫牙吸收 · cat · digestive · routine · teeth ／ fcgs 猫慢性龈口炎 · cat · digestive · routine · teeth tongue |
| **15 消化、泌尿、生殖** | chronicEnteropathy 慢性肠病 · dog cat · digestive · routine · smallIntestine colon ／ ahds 急性出血性腹泻综合征 · dog · digestive · emergency · smallIntestine colon ／ megacolon 猫巨结肠与顽固性便秘 · cat · digestive · urgent · colon ／ megaesophagus 巨食道症 · dog · digestive · urgent · esophagus lungs ／ esophagealFB 食道异物 · dog · digestive · emergency · esophagus ／ gbMucocele 胆囊黏液囊肿 · dog · digestive · urgent · gallbladder liver ／ chronicHepatitis 犬慢性肝炎 · dog · digestive · routine · liver ／ portosystemicShunt 门体分流 · dog cat · cardiovascular · urgent · portalVein liver ／ exocrinePI 胰腺外分泌功能不全 · dog · digestive · routine · pancreas smallIntestine ／ aki 急性肾损伤 · dog cat · urinary · emergency · kidneys ／ uti 细菌性膀胱炎 · dog cat · urinary · routine · bladder urethra ／ usmi 绝育母犬尿失禁 · dog · urinary · routine · urethra bladder ／ tcc 膀胱移行细胞癌 · dog · urinary · urgent · bladder urethra prostate ／ dystocia 难产 · dog cat · reproductive · emergency · uterus ／ eclampsia 产后低钙血症 · dog · reproductive · emergency · mammary |
| **16 心肺、神经、骨骼、血液、急诊** | dcm 犬扩张型心肌病 · dog · cardiovascular · urgent · heart ／ pda 动脉导管未闭 · dog · cardiovascular · urgent · ductus aorta pulmonaryArteries ／ ate 猫动脉血栓栓塞 · cat · cardiovascular · emergency · aorta femoralVessels ／ pericardialEffusion 心包积液 · dog · cardiovascular · emergency · heart ／ felineAsthma 猫哮喘 · cat · respiratory · urgent · lungs trachea ／ pleuralEffusion 胸腔积液 · dog cat · respiratory · emergency · lungs diaphragm ／ pneumothorax 气胸 · dog cat · respiratory · emergency · lungs ribs ／ larParalysis 喉麻痹 · dog · respiratory · urgent · larynx recurrentLaryngeal ／ vestibular 特发性前庭综合征 · dog cat · nervous · urgent · brainstem tympanicBulla ／ fce 纤维软骨栓塞 · dog · nervous · emergency · spinalCord ／ osteosarcoma 骨肉瘤 · dog · skeletal · urgent · radiusUlna femur ／ elbowDysplasia 肘关节发育不良 · dog · skeletal · routine · humerus radiusUlna ／ imha 免疫介导性溶血性贫血 · dog cat · lymphatic · emergency · spleen ／ itp 免疫介导性血小板减少症 · dog · lymphatic · emergency · spleen ／ rodenticide 抗凝血灭鼠药中毒 · dog cat · cardiovascular · emergency · lungs ／ heatstroke 中暑 · dog · cardiovascular · emergency · heart softPalate ／ lilyToxicity 猫百合中毒 · cat · urinary · emergency · kidneys ／ paracetamol 猫对乙酰氨基酚中毒 · cat · digestive · emergency · liver |

（第 16 批 18 种。合计新增 63 种，总数 103。）

每批步骤：
- [ ] **Step 1:** 写 15（或 18）个 YAML；同时把相关结构的 `diseases` 补上（或依靠双向合并，二选一保持一致：只在疾病侧写 `structures`）
- [ ] **Step 2:** `npm run check` → 无错误；`npm test` → PASS
- [ ] **Step 3:** `npm run db:local`，`tools/render.html` 渲染本批示意图到 `public/img/dx/`，抽查 3 张
- [ ] **Step 4:** 浏览器抽查 3 条详情页 + 疾病库筛选；搜索每条的一个别名能命中
- [ ] **Step 5:** Commit `content(diseases): 第 N 批 <主题> 15 种`

---

### Task 17: 首次上线与收尾

- [ ] **Step 1:** `npm run deploy`（本机，wrangler 已登录）→ 依次通过校验、测试、导入远程 D1、构建、部署
- [ ] **Step 2:** 线上验证：`/api/meta` 的 `counts.disease ≥ 100`；`/api/search?q=细小`、`?q=GDV`、`?q=猫 呕吐` 有结果；首页、3D、疾病库、详情、数据、速查、来源各页正常；`/video/hero.mp4` 仍返回 206；`amoroneself.com` 不受影响
- [ ] **Step 3:** 推送分支，开 PR，按 superpowers:finishing-a-development-branch 收尾

---

## 追加：AI 问答（设计第 8 节）

> **已被取代，未实施**：Task 18–21（口令、每日上限、Claude、`#/ai` 页面、D1 的 `ai_usage` 表）由 AI 搜索设计（`docs/superpowers/specs/2026-10-19-ai-search-design.md`）和计划（`docs/superpowers/plans/2026-10-19-ai-search.md`）取代。下面保留原文仅作记录。

### Task 18: 检索与提示词
**Files:** Create `worker/ai/retrieve.js`, `worker/ai/prompt.js`, `tests/ai-retrieve.test.mjs`
- `grams(text) → string[]`：中文连续两字、英文/数字单词（小写，≥2 字符）。
- `retrieve(db, question, { limit = 6 }) → [{ id, type, name, text }]`：读 entries（id, type, name, aliases, search_text, summary, body），按“问题词在名称/别名中命中 ×5、在 search_text 命中 ×1”打分取前 limit；`text` 为该条目可读正文（`texts()` + `stripMarkup`，每条截断 1500 字）。
- `SYSTEM_PROMPT`（常量）与 `buildUserTurn(question, refs) → string`（“<knowledge>…</knowledge>”块 + 问题）。
- 测试：“猫张口呼吸怎么办”命中 hcm；“GDV”命中 gdv；无关问题返回空数组；正文不含 `[@`。

### Task 19: 服务端接口、口令、限额、两家模型
**Files:** Create `worker/ai/models.js`, `worker/ai/anthropic.js`, `worker/ai/dashscope.js`, `worker/ai/handler.js`, `tests/ai-handler.test.mjs`；Modify `worker/index.js`, `tests/helpers/d1.mjs`（加 `run()`），`package.json`（依赖 `@anthropic-ai/sdk`）
- `GET /api/ai/config → { enabled, models: [{ id, label, provider }], default }`（只列已配置密钥的服务商；未设 `AI_PASSCODE` 时 `enabled:false`）。
- `POST /api/ai/chat`，头 `x-ai-passcode`，体 `{ model, messages: [{ role, content }] }` → `text/event-stream`：`meta`（model、refs）、`delta`（text）、`done`（stop）、`error`（message）。口令错 401；模型不在清单 400；超限 429。
- `streamClaude({ apiKey, fetch?, model, system, messages, onText }) → { stop }`；`streamQwen({ apiKey, baseUrl, fetch?, model, system, messages, onText }) → { stop }`。
- 测试（假 fetch）：口令错误 401；未知模型 400；超每日上限 429；Claude 与千问的流都转成同样的 SSE 事件；Claude 的 `refusal` 转成 error 事件；口令和密钥不出现在任何响应里。

### Task 20: 前端 AI 问答页
**Files:** Create `src/views/ai.js`；Modify `src/main.js`（路由与导航）、`src/styles.css`、`worker/ai/handler.js`（`AI_MOCK=1` 时返回模拟流，仅本地）
- 口令输入 → 保存到 localStorage；模型下拉（默认 `default`）；对话气泡；流式显示；`[[id|名称]]` 渲染为站内链接，“【模型补充】”段落用不同底色并注明“未经本站核对”；每条回答下列出参考条目；免责声明；清空对话。
- 浏览器验证（`AI_MOCK=1`）：口令错误提示、流式显示、链接可点、切换模型、手机宽度。

### Task 21: 上线
- `npm run deploy`；你设置三个机密后，线上用真实问题各测一次 Claude 与千问；确认响应中无密钥。
