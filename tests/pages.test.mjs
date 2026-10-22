import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { WORKER_FIRST } from './helpers/vars.mjs';
import { PAGES, parsePath, isPage, entryOf, entryPath, canonicalPath, pageTitle } from '../src/pages.js';
import { pageMeta, servePage, sitemap, withMeta } from '../worker/pages.js';
import worker from '../worker/index.js';

const schema = await readFile('kb/schema.sql', 'utf8');
const INDEX_HTML = await readFile('index.html', 'utf8');
const opts = { dates: new Map(), version: 'v', builtAt: '2026-10-22T00:00:00Z' };
const minDb = makeD1(toSQL(buildRows(await loadContent('tests/fixtures/content-min'), opts), schema));
const realDb = makeD1(toSQL(buildRows(await loadContent('content'), opts), schema));
const ASSETS = { fetch: async (req) => (new URL(req.url).pathname === '/' ? new Response(INDEX_HTML, { headers: { 'content-type': 'text/html' } }) : new Response('asset', { status: 200 })) };
const at = (p) => new URL(`https://vet.test${p}`);
const r = (p) => { const u = at(p); return parsePath(u.pathname, u.search); };

test('地址：路径分成页面、条目 id 和参数；index.html 就是首页', () => {
  assert.deepEqual({ ...r('/disease/gdv?to=ref-1'), params: undefined }, { path: '/disease', arg: 'gdv', params: undefined });
  assert.equal(r('/disease/gdv?to=ref-1').params.get('to'), 'ref-1');
  assert.equal(r('/').path, '/');
  assert.equal(r('/index.html').path, '/');
  assert.ok(isPage('/anatomy') && isPage('/disease/gdv') && isPage('/'));
  assert.ok(!isPage('/img/og.jpg') && !isPage('/api/index') && !isPage('/assets/main.js') && !isPage('/__proto__'));
});

test('canonical 地址只保留能定位内容的部分：疾病和指引按 id，结构按 ?s=，其余页面不带参数', () => {
  assert.equal(canonicalPath(r('/disease/gdv?to=ref-2')), '/disease/gdv');
  assert.equal(canonicalPath(r('/anatomy?sp=cat&sex=female&s=heart')), '/anatomy?s=heart');
  assert.equal(canonicalPath(r('/anatomy?sp=cat')), '/anatomy');
  assert.equal(canonicalPath(r('/reference?to=flags')), '/reference');
  assert.deepEqual(entryOf(r('/topic/triage')), { type: 'topic', id: 'triage' });
  assert.equal(entryOf(r('/disease')), null);
  assert.equal(entryPath('structure', 'heart'), '/anatomy?s=heart');
  assert.equal(entryPath('reference', 'vitals'), null, '速查块没有自己的页面');
  assert.equal(pageTitle(''), '宠医图谱 · 犬猫 3D 解剖与临床知识库');
  assert.equal(pageTitle('疾病库'), '疾病库 · 宠医图谱');
});

test('页面清单只有一份：路由表（main.js）和 Worker 接管的路径（wrangler.toml）都与 src/pages.js 一致', async () => {
  const main = await readFile('src/main.js', 'utf8');
  const routes = [...main.slice(main.indexOf('const ROUTES')).split('};')[0].matchAll(/'(\/[a-z]*)': \(\) => import/g)].map((m) => m[1]);
  assert.deepEqual(routes.sort(), Object.keys(PAGES).sort());
  for (const [path, page] of Object.entries(PAGES)) {
    const pattern = page.entry && !page.entry.param ? `${path}/*` : path;
    assert.ok(WORKER_FIRST.includes(pattern), `run_worker_first 缺少 ${pattern}`);
  }
  assert.ok(WORKER_FIRST.includes('/sitemap.xml'));
});

test('疾病页：标题、描述（去掉标记）和 canonical 来自条目；不存在的疾病是 404', async () => {
  const m = await pageMeta(at('/disease/gdv?to=ref-1'), realDb);
  assert.equal(m.title, '胃扩张-扭转 · 宠医图谱');
  assert.ok(m.description.startsWith('胃内充满气体') && !/\[\[|\[@/.test(m.description), m.description);
  assert.ok(m.description.length <= 150);
  assert.equal(m.canonical, 'https://vet.test/disease/gdv');
  assert.equal(m.status, 200);
  const missing = await pageMeta(at('/disease/nope'), realDb);
  assert.equal(missing.status, 404); assert.equal(missing.title, '页面不存在 · 宠医图谱');
  assert.equal((await pageMeta(at('/disease'), realDb)).status, 404);
  assert.equal((await pageMeta(at('/disease/heart'), realDb)).status, 404, '结构不是疾病');
});

test('canonical 一律用 https（本地开发除外）', async () => {
  assert.equal((await pageMeta(new URL('http://vet.amoroneself.com/disease/gdv'), realDb)).canonical, 'https://vet.amoroneself.com/disease/gdv');
  assert.equal((await pageMeta(new URL('http://localhost:8787/diseases'), realDb)).canonical, 'http://localhost:8787/diseases');
});

test('3D 页：?s= 是结构时用结构名做标题；不认识的 ?s= 和页面一样忽略', async () => {
  const m = await pageMeta(at('/anatomy?sp=dog&s=heart'), realDb);
  assert.equal(m.title, '心脏 · 3D 解剖 · 宠医图谱');
  assert.equal(m.canonical, 'https://vet.test/anatomy?s=heart');
  const bad = await pageMeta(at('/anatomy?s=gdv'), realDb);
  assert.equal(bad.status, 200); assert.equal(bad.title, '3D 解剖 · 宠医图谱'); assert.equal(bad.canonical, 'https://vet.test/anatomy');
  const list = await pageMeta(at('/diseases'), realDb);
  assert.equal(list.title, '疾病库 · 宠医图谱'); assert.equal(list.description, PAGES['/diseases'].description);
});

test('页面 HTML：<title>、描述、Open Graph、canonical 都换成这一页的；404 加 noindex；内容被转义', () => {
  const html = withMeta(INDEX_HTML, { title: 'A<b> · 宠医图谱', description: '说"明"', canonical: 'https://vet.test/disease/x', status: 404 });
  assert.ok(html.includes('<title>A&lt;b&gt; · 宠医图谱</title>'));
  assert.match(html, /<meta name="description" content="说&quot;明&quot;"/);
  assert.match(html, /<meta property="og:title" content="A&lt;b&gt; · 宠医图谱"/);
  assert.match(html, /<meta property="og:url" content="https:\/\/vet.test\/disease\/x"/);
  assert.ok(html.includes('<meta name="robots" content="noindex" />') && !html.includes('rel="canonical"'), '404 不给 canonical');
  assert.equal((html.match(/<title>/g) || []).length, 1);
  const ok = withMeta(INDEX_HTML, { title: 't', description: 'd', canonical: 'https://vet.test/x', status: 200 });
  assert.ok(!ok.includes('noindex') && ok.includes('<link rel="canonical" href="https://vet.test/x" />'));
});

test('servePage：返回 index.html 换过 <head> 的版本，不长时间缓存，禁止被嵌入；知识库出错时照常打开', async () => {
  const res = await servePage(new Request('https://vet.test/disease/gdv'), { ASSETS, DB: realDb });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.equal(res.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  const html = await res.text();
  assert.ok(html.includes('<title>胃扩张-扭转 · 宠医图谱</title>') && html.includes('/src/main.js'));
  assert.equal((await servePage(new Request('https://vet.test/disease/nope'), { ASSETS, DB: realDb })).status, 404);
  const broken = { prepare() { throw new Error('d1 down'); } };
  const orig = console.error; console.error = () => {};
  try {
    const down = await servePage(new Request('https://vet.test/disease/gdv'), { ASSETS, DB: broken });
    assert.equal(down.status, 200);
    assert.ok((await down.text()).includes('<title>疾病库 · 宠医图谱</title>'));
  } finally { console.error = orig; }
  const head = await servePage(new Request('https://vet.test/data', { method: 'HEAD' }), { ASSETS, DB: realDb });
  assert.equal(head.status, 200); assert.equal(await head.text(), '');
});

test('sitemap：列出各页面和每个有自己页面的条目（带最后更新日期）；没有指引时不列指引页', async () => {
  const xml = await (await sitemap(new Request('https://vet.test/sitemap.xml'), { DB: realDb })).text();
  assert.ok(xml.startsWith('<?xml'));
  assert.ok(xml.includes('<url><loc>https://vet.test/disease/gdv</loc><lastmod>2026-10-22</lastmod></url>'));
  assert.ok(xml.includes('<loc>https://vet.test/anatomy?s=heart</loc>'));
  assert.ok(xml.includes('<loc>https://vet.test/</loc>') && xml.includes('<loc>https://vet.test/data</loc>'));
  assert.ok(!xml.includes('/guides<') && !xml.includes('<loc>https://vet.test/disease</loc>'));
  assert.ok(!xml.includes('reference?'), '速查块不单独列出');
  const withTopic = await (await sitemap(new Request('https://vet.test/sitemap.xml'), { DB: minDb })).text();
  assert.ok(withTopic.includes('<loc>https://vet.test/guides</loc>') && withTopic.includes('<loc>https://vet.test/topic/triage</loc>'));
});

test('Worker：页面路径走带标题的 HTML，sitemap 走生成器，其他文件交给静态资源；都带安全头', async () => {
  const env = { ASSETS, DB: realDb };
  const page = await worker.fetch(new Request('https://vet.test/anatomy?s=heart'), env, {});
  assert.ok((await page.text()).includes('<title>心脏 · 3D 解剖 · 宠医图谱</title>'));
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  const sm = await worker.fetch(new Request('https://vet.test/sitemap.xml'), env, {});
  assert.match(sm.headers.get('content-type'), /xml/);
  const img = await worker.fetch(new Request('https://vet.test/img/og.jpg'), env, {});
  assert.equal(await img.text(), 'asset');
  const post = await worker.fetch(new Request('https://vet.test/diseases', { method: 'POST' }), env, {});
  assert.equal(await post.text(), 'asset', '只有 GET/HEAD 换 <head>');
});
