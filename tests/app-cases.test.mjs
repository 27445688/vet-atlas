// 病例历史 in the iOS app: the model (titles, previews, groups, search, folders, the bin).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRASH_DAYS, emptyLibrary, plainAnswer, metaFrom, timeLabel, dueLabel, caseTitle, caseList, groupCases, folderList, trashList, counts,
  searchCases, fromLabel, folderNameError, caseNameError, addFolder, renameFolder, renameCase, moveCases, deleteCases, restoreCases,
  pinCases, pinFolder, deleteFolder, restoreFolders, binItems, expired, dropCases, dropFolders,
} from '../src/app/cases.js';

const DAY = 86400e3;
const at = (d, h = 12, m = 0) => new Date(2026, 9, d, h, m).getTime(); // October 2026, local time
const NOW = at(26, 15, 0); // a Monday
const label = (id) => ({ 'anthropic/claude-opus-5-5': 'Claude Opus 5.5', 'qwen-plus': '通义千问 Plus' })[id];
const turn = (q, answer, extra = {}) => ({ q, refs: [], answer, status: 'done', model: 'anthropic/claude-opus-5-5', photos: 0, ...extra });
const state = (...turns) => ({ turns, model: 'anthropic/claude-opus-5-5', think: false, photos: [] });

// A library with cases made the way the store makes them.
function libWith(...specs) {
  const lib = emptyLibrary();
  for (const [id, q, a, t, extra = {}] of specs) lib.cases[id] = { ...metaFrom(state(turn(q, a)), { id, now: t, labelOf: label }), ...extra };
  return lib;
}

test('plainAnswer 去掉格式、条目引用和标记，只留文字', () => {
  const text = '## 先排除\n- **尿道梗阻**[[uo|尿道梗阻]]，见[[uo]]\n1. 补液（剂量仅供参考）\n> 引用\n【模型补充】：`代码`与[链接](https://x.y)';
  assert.equal(plainAnswer(text, (id) => (id === 'uo' ? '尿道梗阻' : undefined)), '先排除 尿道梗阻尿道梗阻，见尿道梗阻 补液 引用 代码与链接');
  assert.equal(plainAnswer('见[[nope]]。'), '见。');
});

test('metaFrom：主标题是第一问，预览是最近回答的开头，第三行是那次回答所用模型的名字', () => {
  const s = { ...state(turn('  3 岁公猫\n频繁蹲盆  ', '## 可能\n**尿道梗阻**'), turn('补充：膀胱很大', '先**导尿**减压')), photos: ['data:image/jpeg;base64,AA', 'data:image/jpeg;base64,BB'] };
  const m = metaFrom(s, { id: 'c1', now: NOW, labelOf: label });
  assert.equal(m.title, '3 岁公猫 频繁蹲盆');
  assert.equal(m.preview, '先导尿减压');
  assert.equal(m.model, 'Claude Opus 5.5');
  assert.equal(m.photos, 2);
  assert.equal(m.state, 'done');
  assert.ok(m.text.includes('补充：膀胱很大') && m.text.includes('尿道梗阻'));
  assert.deepEqual([m.createdAt, m.updatedAt, m.folder, m.pinned, m.deletedAt, m.name], [NOW, NOW, null, false, null, '']);
});

test('metaFrom：回答中 / 中断 / 出错各有状态；模型下架后仍显示保存时的名字；内容没变不更新时间', () => {
  assert.equal(metaFrom(state(turn('q', '', { status: 'streaming' })), { id: 'a', now: NOW, labelOf: label }).state, 'answering');
  assert.equal(metaFrom(state(turn('q', '', { status: 'stopped' })), { id: 'a', now: NOW, labelOf: label }).state, 'stopped');
  assert.equal(metaFrom(state(turn('q', '', { status: 'error' })), { id: 'a', now: NOW, labelOf: label }).state, 'error');
  const prev = metaFrom(state(turn('q', '答')), { id: 'a', now: at(20), labelOf: label });
  const again = metaFrom(state(turn('q', '答')), { id: 'a', now: NOW, labelOf: () => undefined, prev: { ...prev, folder: 'f1', pinned: true, name: '小橘' } });
  assert.equal(again.model, 'Claude Opus 5.5');
  assert.deepEqual([again.updatedAt, again.createdAt, again.folder, again.pinned, again.name], [at(20), at(20), 'f1', true, '小橘']);
  assert.equal(metaFrom(state(turn('q', '答'), turn('q2', '答2')), { id: 'a', now: NOW, labelOf: label, prev }).updatedAt, NOW);
});

test('时间：今天 14:32，昨天，一周内周几，更早月日，跨年带年份', () => {
  assert.equal(timeLabel(at(26, 14, 32), NOW), '14:32');
  assert.equal(timeLabel(at(26, 9, 5), NOW), '09:05');
  assert.equal(timeLabel(at(25, 23, 59), NOW), '昨天');
  assert.equal(timeLabel(at(20, 8), NOW), '周二');
  assert.equal(timeLabel(at(19, 8), NOW), '10月19日');
  assert.equal(timeLabel(new Date(2025, 11, 31).getTime(), NOW), '2025年12月31日');
});

test('病例分组：置顶在上，其余每天一组、标题是那天的年月日，新的在上；跨年也一样', () => {
  const lib = libWith(['a', 'A', '', at(26, 9)], ['b', 'B', '', at(26, 11)], ['c', 'C', '', at(25)], ['d', 'D', '', at(21)], ['e', 'E', '', at(2)], ['p', 'P', '', at(1), { pinned: true }]);
  lib.cases.y = { ...lib.cases.e, id: 'y', updatedAt: new Date(2025, 11, 31, 20).getTime() };
  const groups = groupCases(caseList(lib, null));
  assert.deepEqual(groups.map((g) => [g.label, g.items.map((m) => m.id).join('')]), [['置顶', 'p'], ['2026年10月26日', 'ba'], ['2026年10月25日', 'c'], ['2026年10月21日', 'd'], ['2026年10月2日', 'e'], ['2025年12月31日', 'y']]);
});

test('文件夹：置顶的在前，其余新建的在上；数量只算没删除的病例；名字 1–20 个字且不重名', () => {
  const lib = libWith(['a', 'A', '', NOW], ['b', 'B', '', NOW]);
  const f1 = addFolder(lib, ' 猫泌尿 ', { id: 'f1', now: at(1) });
  addFolder(lib, '犬心脏', { id: 'f2', now: at(2) });
  addFolder(lib, '急诊', { id: 'f3', now: at(3) });
  assert.equal(f1.name, '猫泌尿');
  pinFolder(lib, 'f1', true);
  moveCases(lib, ['a', 'b'], 'f1');
  deleteCases(lib, ['b'], NOW);
  assert.deepEqual(folderList(lib).map((f) => [f.id, f.count]), [['f1', 1], ['f3', 0], ['f2', 0]]);
  assert.equal(folderNameError(lib, '  '), '请输入文件夹名称');
  assert.equal(folderNameError(lib, '一二三四五六七八九十一二三四五六七八九十一'), '文件夹名称最多 20 个字');
  assert.equal(folderNameError(lib, '猫泌尿'), '已经有叫“猫泌尿”的文件夹了');
  assert.equal(folderNameError(lib, '猫泌尿', 'f1'), '');
  assert.equal(caseNameError('一'.repeat(41)), '名称最多 40 个字');
  assert.equal(caseNameError(''), '');
});

test('改名：病例用新名字，清空回到第一问；文件夹改名可撤销', () => {
  const lib = libWith(['a', '第一问', '', NOW]);
  renameCase(lib, 'a', ' 小橘 ');
  assert.equal(caseTitle(lib.cases.a), '小橘');
  renameCase(lib, 'a', '');
  assert.equal(caseTitle(lib.cases.a), '第一问');
  addFolder(lib, '旧名', { id: 'f', now: NOW });
  const undo = renameFolder(lib, 'f', '新名');
  assert.equal(lib.folders[0].name, '新名');
  undo();
  assert.equal(lib.folders[0].name, '旧名');
});

test('单独删除的病例在最近删除里是一个病例；恢复回原文件夹，文件夹已删就回“病例”，来源写“来自已删除的”', () => {
  const lib = libWith(['a', 'A', '', NOW], ['b', 'B', '', NOW], ['c', 'C', '', NOW]);
  addFolder(lib, '猫泌尿', { id: 'f', now: NOW });
  moveCases(lib, ['a', 'b'], 'f');
  deleteCases(lib, ['a'], NOW);
  deleteCases(lib, ['c'], NOW + 1);
  assert.deepEqual(trashList(lib).map((m) => m.id), ['c', 'a']);
  assert.equal(fromLabel(lib, lib.cases.a), '来自‘猫泌尿’');
  assert.equal(fromLabel(lib, lib.cases.c), '来自‘病例’');
  deleteFolder(lib, 'f', NOW + 2);
  assert.equal(fromLabel(lib, lib.cases.a), '来自已删除的‘猫泌尿’');
  restoreCases(lib, ['a']);
  assert.deepEqual([lib.cases.a.folder, lib.cases.a.deletedAt], [null, null]);
});

test('删除文件夹：整个文件夹（连同里面的病例）进最近删除，算一项；恢复时连同病例一起回来；撤销也一样', () => {
  const lib = libWith(['a', 'A', '', NOW], ['b', 'B', '', NOW], ['c', 'C', '', NOW]);
  addFolder(lib, '猫泌尿', { id: 'f', now: NOW });
  moveCases(lib, ['a', 'b'], 'f');
  deleteCases(lib, ['c'], NOW + 1);
  const undo = deleteFolder(lib, 'f', NOW + 2);
  assert.deepEqual(folderList(lib), []);
  assert.deepEqual(binItems(lib).map((x) => [x.kind, x.kind === 'folder' ? x.folder.id : x.meta.id]), [['folder', 'f'], ['case', 'c']]);
  assert.deepEqual(binItems(lib)[0].cases.map((m) => m.id).sort(), ['a', 'b']);
  assert.deepEqual(trashList(lib).map((m) => m.id), ['c']);
  assert.deepEqual(counts(lib), { cases: 0, folders: 0, trash: 2 });
  assert.deepEqual(searchCases(lib, 'a'), []);
  undo();
  assert.deepEqual(folderList(lib).map((f) => [f.name, f.count]), [['猫泌尿', 2]]);
  deleteFolder(lib, 'f', NOW + 3);
  const back = restoreFolders(lib, ['f']);
  assert.deepEqual(caseList(lib, 'f').map((m) => m.id).sort(), ['a', 'b']);
  assert.deepEqual(counts(lib), { cases: 2, folders: 1, trash: 1 });
  back();
  assert.deepEqual(counts(lib), { cases: 0, folders: 0, trash: 2 });
});

test('恢复文件夹时已经有同名的文件夹：恢复的那个名字后面加“2”；删除的文件夹不占名字', () => {
  const lib = emptyLibrary();
  addFolder(lib, '急诊', { id: 'f1', now: NOW });
  deleteFolder(lib, 'f1', NOW);
  assert.equal(folderNameError(lib, '急诊'), '');
  addFolder(lib, '急诊', { id: 'f2', now: NOW });
  restoreFolders(lib, ['f1']);
  assert.deepEqual(folderList(lib).map((f) => f.name).sort(), ['急诊', '急诊 2']);
});

test('置顶在删除再恢复后保留；每个改动的撤销只还原它改的字段', () => {
  const lib = libWith(['a', 'A', '', NOW], ['b', 'B', '', NOW]);
  pinCases(lib, ['a'], true);
  const undo = deleteCases(lib, ['a', 'b'], NOW);
  lib.cases.a.preview = '答完了'; // an answer finished meanwhile
  undo();
  assert.deepEqual([lib.cases.a.deletedAt, lib.cases.a.pinned, lib.cases.a.preview], [null, true, '答完了']);
  deleteCases(lib, ['a'], NOW);
  restoreCases(lib, ['a']);
  assert.equal(lib.cases.a.pinned, true);
});

test('搜索：不分大小写，找第一问、全部问答、模型名、文件夹名；只找没删除的；预览给命中处附近一段', () => {
  const long = `${'甲'.repeat(60)}建议查 SDMA 和尿比重${'乙'.repeat(60)}`;
  const lib = libWith(['a', '老年猫多饮多尿', long, at(20)], ['b', '犬呕吐', '先排除异物', at(25)], ['c', '猫呕吐', '毛球', at(24)]);
  addFolder(lib, '肾病', { id: 'f', now: NOW });
  moveCases(lib, ['a'], 'f');
  deleteCases(lib, ['c'], NOW);
  const hit = searchCases(lib, 'sdma');
  assert.deepEqual(hit.map((h) => h.meta.id), ['a']);
  assert.equal(hit[0].folder, '肾病');
  assert.ok(hit[0].at.startsWith('…') && hit[0].at.includes('SDMA') && hit[0].at.length < 70);
  assert.deepEqual(searchCases(lib, '呕吐').map((h) => h.meta.id), ['b']);
  assert.deepEqual(searchCases(lib, 'opus').map((h) => h.meta.id), ['b', 'a']);
  assert.deepEqual(searchCases(lib, '肾病').map((h) => h.meta.id), ['a']);
  assert.deepEqual(searchCases(lib, '  '), []);
});

test('最近删除：还剩 N 天，不到一天“今天到期”；满 30 天的可以彻底删除', () => {
  assert.equal(TRASH_DAYS, 30);
  assert.equal(dueLabel(NOW, NOW), '还剩 30 天');
  assert.equal(dueLabel(NOW - 1.5 * DAY, NOW), '还剩 29 天');
  assert.equal(dueLabel(NOW - 29.5 * DAY, NOW), '今天到期');
  const lib = libWith(['a', 'A', '', NOW], ['b', 'B', '', NOW], ['c', 'C', '', NOW]);
  deleteCases(lib, ['a'], NOW - 30 * DAY);
  deleteCases(lib, ['b'], NOW - 30 * DAY + 1);
  assert.deepEqual(expired(lib, NOW), { cases: ['a'], folders: [] });
  dropCases(lib, ['a']);
  assert.deepEqual(Object.keys(lib.cases).sort(), ['b', 'c']);
  // a folder 30 days in the bin goes with the cases deleted in it
  addFolder(lib, '旧', { id: 'f', now: NOW });
  moveCases(lib, ['c'], 'f');
  deleteFolder(lib, 'f', NOW - 30 * DAY);
  assert.deepEqual(expired(lib, NOW), { cases: ['c'], folders: ['f'] });
  dropCases(lib, ['c']); dropFolders(lib, ['f']);
  assert.deepEqual([Object.keys(lib.cases), lib.folders], [['b'], []]);
});

// ───────── the store: files on the phone ─────────
import { createCaseStore } from '../src/app/case-store.js';
import { createConversation } from '../src/ai/conversation.js';
import { CHAT_KEY } from '../src/ai/session.js';
import { memoryFiles, memoryPrefs } from './helpers/files.mjs';

const P1 = 'data:image/jpeg;base64,AAAA', P2 = 'data:image/jpeg;base64,BBBB';
let seq = 0;
const storeOf = ({ files = memoryFiles(), prefs = memoryPrefs(), now = () => NOW } = {}) =>
  createCaseStore({ files, prefs, now, newId: () => `id${++seq}`, delay: 0 });

test('升级后第一次启动：手机上原来那段对话（连同照片）变成第一个病例，也是当前对话', async () => {
  const old = JSON.stringify({ ...state(turn('老猫多饮', '查 SDMA')), photos: [P1] });
  const files = memoryFiles(), prefs = memoryPrefs({ [CHAT_KEY]: old });
  const s = storeOf({ files, prefs });
  await s.ready;
  const id = s.currentId();
  assert.equal(s.lib.cases[id].title, '老猫多饮');
  assert.equal(s.lib.cases[id].photos, 1);
  assert.equal(prefs.getItem(CHAT_KEY), null);
  const again = storeOf({ files, prefs });
  await again.ready;
  assert.equal(again.currentId(), id);
  const a = await again.open(id);
  assert.deepEqual([a.getState(CHAT_KEY).turns[0].q, a.getState(CHAT_KEY).photos], ['老猫多饮', [P1]]);
});

test('新对话是草稿：发出第一个问题才成为病例；照片只写一次，删掉的照片文件也删掉', async () => {
  const files = memoryFiles(), s = storeOf({ files });
  await s.ready;
  const a = await s.open(null);
  a.putState(CHAT_KEY, state());
  await s.flush();
  assert.equal(Object.keys(s.lib.cases).length, 0);
  const st = { ...state(turn('犬呕吐', '')), photos: [P1, P2] };
  a.putState(CHAT_KEY, st);
  a.putState(CHAT_KEY, st);
  await s.flush();
  assert.equal(s.lib.cases[a.id].title, '犬呕吐');
  assert.equal(s.currentId(), a.id);
  assert.equal(files.ops.filter(([op]) => op === 'writePhoto').length, 2);
  st.photos = [P2];
  a.putState(CHAT_KEY, st);
  await s.flush();
  assert.deepEqual([...files.m.keys()].filter((p) => p.endsWith('.jpg')), [`c/${a.id}/2.jpg`]);
  assert.ok(files.m.has('index.json'));
});

test('写完病例文件、还没写目录就退出：下次启动从病例文件找回它；目录里有、文件已没有的去掉', async () => {
  const body = JSON.stringify({ v: 1, savedAt: at(20), turns: [turn('猫呼吸急促', '先吸氧')], model: 'qwen-plus', think: false, photos: [] });
  const index = JSON.stringify({ ...emptyLibrary(), cases: { gone: metaFrom(state(turn('x', 'y')), { id: 'gone', now: NOW }) } });
  const files = memoryFiles({ 'index.json': index, 'c/lost.json': body });
  const s = storeOf({ files });
  await s.ready;
  assert.deepEqual(Object.keys(s.lib.cases), ['lost']);
  assert.equal(s.lib.cases.lost.updatedAt, at(20));
});

test('最近删除满 30 天的病例在启动时连同照片文件彻底删除；永久删除也删文件', async () => {
  const files = memoryFiles(), s = storeOf({ files, now: () => NOW - 31 * DAY });
  await s.ready;
  const a = await s.open(null);
  a.putState(CHAT_KEY, { ...state(turn('旧病例', '答')), photos: [P1] });
  const b = await s.open(null);
  b.putState(CHAT_KEY, state(turn('另一个', '答')));
  await s.flush();
  s.change((lib) => deleteCases(lib, [a.id], NOW - 31 * DAY));
  await s.flush();
  const later = storeOf({ files });
  await later.ready;
  assert.deepEqual(Object.keys(later.lib.cases), [b.id]);
  assert.deepEqual([...files.m.keys()].filter((p) => p.startsWith(`c/${a.id}`)), []);
  later.change((lib) => { addFolder(lib, '旧', { id: 'f', now: NOW }); moveCases(lib, [b.id], 'f'); return deleteFolder(lib, 'f', NOW); });
  await later.drop([b.id], ['f']);
  assert.deepEqual([...files.m.keys()].filter((p) => p.startsWith('c/')), []);
  assert.deepEqual([Object.keys(later.lib.cases), later.lib.folders], [[], []]);
});

test('改动会通知订阅者并写目录；撤销也一样；当前病例进了最近删除就不再是当前', async () => {
  const s = storeOf();
  await s.ready;
  const a = await s.open(null);
  a.putState(CHAT_KEY, state(turn('q', 'a')));
  await s.flush();
  let n = 0;
  s.subscribe(() => n++);
  const undo = s.change((lib) => deleteCases(lib, [a.id], NOW));
  assert.equal(s.currentId(), null);
  undo();
  assert.equal(n, 2);
  assert.equal(s.lib.cases[a.id].deletedAt, null);
});

test('病例助手用每个病例自己的存储：读写走 getState / putState，不再整份 JSON 进出', async () => {
  const s = storeOf();
  await s.ready;
  const a = await s.open(null);
  const calls = [];
  const spy = { ...a, setItem() { calls.push('setItem'); }, putState: (k, v) => { calls.push('putState'); a.putState(k, v); } };
  const c = createConversation({ config: { enabled: true, default: 'qwen', models: [{ id: 'qwen', label: 'Qwen', provider: 'dashscope' }] }, storage: () => spy, askFn: async (req, on) => { on('delta', { t: '先补液' }); on('done', {}); } });
  await c.submit('犬脱水');
  await s.flush();
  assert.ok(calls.includes('putState') && !calls.includes('setItem'));
  assert.equal(s.lib.cases[a.id].preview, '先补液');
});

// ───────── the pages, as HTML from the library ─────────
import { casesHTML, highlight } from '../src/app/views/cases.js';

const rows = (html) => [...html.matchAll(/data-case="([^"]+)"/g)].map((m) => m[1]);
function sampleLib() {
  const lib = libWith(['a', '猫尿闭', '先**导尿**', at(26, 14, 32)], ['b', '犬呕吐', '排除异物', at(25)], ['c', '老猫多饮', '查 SDMA', at(10)]);
  lib.cases.a.photos = 2;
  addFolder(lib, '肾病', { id: 'f', now: at(1) });
  moveCases(lib, ['c'], 'f');
  pinCases(lib, ['b'], true);
  return lib;
}

test('病例历史页：文件夹（名字、数量）在上，最近删除不在列表里（在顶栏）；病例按置顶 / 今天…分组，每行三行字，左滑是归档和删除', () => {
  const html = casesHTML(sampleLib(), { kind: 'all', now: NOW });
  assert.ok(html.indexOf('文件夹') < html.indexOf('>病例<'));
  assert.ok(!html.includes('最近删除'));
  assert.match(html, /data-folder="f".*<b>肾病<\/b>.*class="count">1</s);
  assert.deepEqual(rows(html), ['b', 'a']);
  assert.ok(html.indexOf('置顶') < html.indexOf('2026年10月26日'));
  assert.match(html, /<b>犬呕吐<\/b><span class="case-time">昨天<\/span>/, '置顶的写相对时间（混着好几天）');
  assert.match(html, /<b>猫尿闭<\/b><span class="case-time">14:32<\/span>.*<span class="case-pre">先导尿<\/span>.*Claude Opus 5\.5 · 2 张照片/s);
  assert.match(html, /data-swipe="archive">归档<.*data-swipe="delete">删除</s);
});

test('病例历史页没有病例时说一句；都归档了换一句', () => {
  assert.ok(casesHTML(emptyLibrary(), { kind: 'all', now: NOW }).includes('还没有病例'));
  const lib = sampleLib();
  moveCases(lib, ['a', 'b'], 'f');
  assert.ok(casesHTML(lib, { kind: 'all', now: NOW }).includes('没有未归档的病例'));
});

test('搜索结果：“找到 N 个病例”，命中的字高亮，已归档的带文件夹名；没有结果时说明', () => {
  const html = casesHTML(sampleLib(), { kind: 'all', q: 'sdma', now: NOW });
  assert.ok(html.includes('找到 1 个病例'));
  assert.ok(html.includes('<mark>SDMA</mark>'));
  assert.match(html, /class="tag">.*肾病/);
  assert.ok(!html.includes('最近删除'));
  assert.ok(casesHTML(sampleLib(), { kind: 'all', q: '<x>', now: NOW }).includes('没有找到包含“&lt;x&gt;”的病例'));
  assert.equal(highlight('A<b>a', 'a'), '<mark>A</mark>&lt;b&gt;<mark>a</mark>');
});

test('文件夹页只列它的病例，左滑是移出和删除；最近删除写还剩几天和来源，左滑是恢复和永久删除；选中的行带标记', () => {
  const lib = sampleLib();
  const folder = casesHTML(lib, { kind: 'folder', folder: 'f', now: NOW });
  assert.deepEqual(rows(folder), ['c']);
  assert.match(folder, /data-swipe="out">移出<.*data-swipe="delete">删除</s);
  assert.ok(casesHTML(lib, { kind: 'folder', folder: 'none', now: NOW }).includes('这个文件夹还是空的'));
  deleteCases(lib, ['c'], NOW - 3 * DAY);
  const trash = casesHTML(lib, { kind: 'trash', now: NOW, picked: new Set(['c']) });
  assert.match(trash, /还剩 27 天.*来自‘肾病’/s);
  assert.match(trash, /data-swipe="restore">恢复<.*data-swipe="purge">永久删除</s);
  assert.ok(trash.includes('class="swipe picked" data-case="c"'));
  assert.ok(casesHTML(emptyLibrary(), { kind: 'trash', now: NOW }).includes('最近删除是空的'));
});

test('病例历史只从病例助手右上角进：今天没有病例历史卡片；设置里病例历史一行只写数量和占用，不是入口', async () => {
  globalThis.window ??= globalThis;
  const { todayHTML } = await import('../src/app/views/today.js');
  const html = todayHTML({ chat: '猫尿闭', recent: [], flags: [], meta: {} });
  assert.ok(html.includes('继续上次的病例') && !html.includes('/cases') && !html.includes('病例历史'));
  const { readFile } = await import('node:fs/promises');
  assert.ok(!(await readFile('src/app/views/settings.js', 'utf8')).includes('href="/cases"'));
  const { sizeLabel } = await import('../src/app/views/settings.js');
  assert.deepEqual([sizeLabel(20e3), sizeLabel(3.46 * 1048576)], ['不到 0.1 MB', '3.5 MB']);
});

test('升级时还不知道模型的名字（只存了 id）：拿到模型列表后补上名字并写回目录', async () => {
  const old = JSON.stringify(state(turn('犬咳嗽', '先拍片', { model: 'deepseek/deepseek-flash' })));
  const files = memoryFiles(), s = storeOf({ files, prefs: memoryPrefs({ [CHAT_KEY]: old }) });
  await s.ready;
  const id = s.currentId();
  assert.equal(s.lib.cases[id].model, 'deepseek/deepseek-flash');
  let n = 0;
  s.subscribe(() => n++);
  s.useLabels([{ id: 'deepseek/deepseek-flash', label: 'DeepSeek V4.1 Flash' }]);
  assert.equal(s.lib.cases[id].model, 'DeepSeek V4.1 Flash');
  assert.equal(n, 1);
  await s.flush();
  assert.equal(JSON.parse(files.m.get('index.json')).cases[id].model, 'DeepSeek V4.1 Flash');
});

test('顶栏里的圆形图标按钮（病例历史的时钟、文件夹的 ⋯）图标居中：玻璃按钮默认是左对齐的 inline-flex', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/cases.css', 'utf8');
  assert.match(css, /\.page-bar \.bar-act\.round \{[^}]*display: grid;[^}]*place-items: center;/);
});

test('文件夹和置顶的标题右边有向下的小箭头，可以折叠；折叠后不列内容，置顶的标题旁显示数量', () => {
  const lib = sampleLib();
  const open = casesHTML(lib, { kind: 'all', now: NOW });
  assert.match(open, /data-toggle="folders" aria-expanded="true">.*文件夹.*class="ic fold-ic"/s);
  assert.match(open, /data-toggle="pinned" aria-expanded="true">置顶/);
  const shut = casesHTML(lib, { kind: 'all', now: NOW, collapsed: { folders: true, pinned: true } });
  assert.ok(shut.includes('data-toggle="folders" aria-expanded="false"') && !shut.includes('data-folder="f"'));
  assert.match(shut, /data-toggle="pinned" aria-expanded="false">置顶<span class="fold-n">1<\/span>/);
  assert.deepEqual(rows(shut), ['a']);
  assert.ok(shut.includes('+') || shut.includes('新建'));
});

test('最近删除页：删除的文件夹是一行（名字、N 个病例、还剩几天），左滑恢复和永久删除；点开列出里面的病例；可以选', () => {
  const lib = sampleLib();
  moveCases(lib, ['a'], 'f');
  deleteFolder(lib, 'f', NOW - DAY);
  deleteCases(lib, ['b'], NOW);
  const html = casesHTML(lib, { kind: 'trash', now: NOW });
  assert.deepEqual(rows(html), ['b']);
  assert.match(html, /data-folder="f"><div class="swipe-acts"><button[^>]*data-swipe="restore">恢复<.*data-swipe="purge">永久删除<.*<b>肾病<\/b>.*还剩 29 天.*2 个病例/s);
  assert.ok(!html.includes('猫尿闭'), '收起时不列文件夹里的病例');
  const opened = casesHTML(lib, { kind: 'trash', now: NOW, expanded: new Set(['f']), picked: new Set(['folder:f']) });
  assert.ok(opened.includes('猫尿闭') && opened.includes('老猫多饮'));
  assert.ok(opened.includes('class="swipe picked" data-folder="f"'));
});

test('左滑行的按钮只露出行让开的那一块（裁切跟着行的右边走，同一段时间、同一条曲线），收起时全部裁掉：右滑收回时不再闪一下', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/cases.css', 'utf8'), js = await readFile('src/app/swipe-row.js', 'utf8');
  assert.match(css, /\.swipe-acts \{[^}]*clip-path: inset\(0 0 0 100%\);[^}]*transition: clip-path 0\.34s var\(--ease-page\);/);
  assert.ok(!/\.swipe-acts \{[^}]*visibility/.test(css), '不再靠延迟隐藏');
  assert.match(css, /\.swipe-face \{[^}]*transition: transform 0\.34s var\(--ease-page\);/);
  assert.match(js, /acts\.style\.clipPath = x \? `inset\(0 0 0 \$\{Math\.max\(0, width \+ x\)\}px\)` : ''/);
  // a row being dragged doesn't turn grey under the finger
  assert.match(css, /\.swipe:is\(\.opened, \.swiping\) \.swipe-face\.row:active \{ background: var\(--surface\); \}/);
});
