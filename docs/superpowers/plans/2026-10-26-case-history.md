# 病例历史 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every 病例助手 conversation in the iOS app is kept as a case, forever, with its photos; cases can be searched, pinned, renamed, filed into folders, deleted into a 30-day bin and restored.

**Architecture:** A pure model (`src/app/cases.js`) holds the library index and every rule (titles, previews, groups, search, folders, bin). A store (`src/app/case-store.js`) keeps that index and one file per case (plus photo files) through a small native plugin, and hands each conversation a per-case storage adapter, so an answer always lands in its own case. The overlay (病例助手) becomes a stack, so 病例历史 and its folder/bin pages can slide in over it; the same pages live in the 今天 tab.

**Tech Stack:** Vanilla JS (ES modules), Capacitor 8 (Swift plugin in the App target), node:test.

**Spec:** `docs/superpowers/specs/2026-10-26-case-history-design.md`

## Global Constraints

- App only. The website's 病例助手 behaves exactly as now (sessionStorage, one conversation).
- Cases kept forever; bin keeps 30 days (`TRASH_DAYS = 30`), purged at start and when history opens.
- Photos: the compressed JPEGs the model got (≤400 KB each, ≤10 per case), stored as files beside the case.
- Folder names 1–20 characters, unique; case names ≤40 characters (empty → the first question).
- Every move/delete/restore/pin/folder delete shows a ~4 s toast with 撤销; permanent delete and 清空 confirm and can't be undone.
- Files under Application Support/cases (backed up); every write atomic.
- Motion follows the app's rules: transform/opacity only, edge swipe back everywhere.

## Review Focus

- A crash between writing a case file and the index: the case must come back at the next start (rebuilt from its file).
- Switching cases or 新对话 while an answer streams: the answer finishes into its own case; reopening that case attaches to the live answer.
- Deleting the case that is open in 病例助手: 病例助手 becomes a new empty conversation; undo brings the case back to history.
- Restoring a case whose folder was deleted: it goes to 病例, and the bin row said “来自已删除的‘X’”.
- Row swipes vs. the left-edge back swipe and vertical scrolling: a swipe that starts at the edge is always the back swipe; a mostly vertical move always scrolls.

---

### Task 1: The case model (`src/app/cases.js`)

**Files:** Create `src/app/cases.js`; Test `tests/app-cases.test.mjs`

**Produces:**
- `TRASH_DAYS = 30`, `emptyLibrary() → { v: 1, cases: {}, folders: [] }`
- Meta: `{ id, title, name, text, preview, state: 'done'|'answering'|'stopped'|'error', model, photos, bytes, createdAt, updatedAt, folder, pinned, deletedAt, from }`; Folder: `{ id, name, createdAt, pinned }`
- `plainAnswer(text, nameOf) → string` (drops `[[id|name]]`→name, `[[id]]`→name or nothing, markdown marks, 【模型补充】, （剂量仅供参考）)
- `metaFrom(state, { id, now, labelOf, nameOf, prev, bytes }) → Meta`
- `timeLabel(t, now)`: 14:32 / 昨天 / 周二 / 10月20日 / 2025年10月20日
- `daysLeft(deletedAt, now)`, `dueLabel(...)` (还剩 N 天 / 今天到期)
- `caseTitle(meta)`, `caseList(lib, folderId|null)`, `groupCases(metas, now)` → `[{ key, label, items }]` with 置顶/今天/昨天/本周/更早
- `folderList(lib)` (pinned first, then newest first, with `count`), `trashList(lib)`, `counts(lib)`
- `searchCases(lib, q) → [{ meta, at, folder }]` (case-insensitive substring over title, name, text, model, folder name)
- `folderNameError(lib, name, exceptId) → ''|message`, `caseNameError(name)`
- Changes that mutate `lib` and return an undo function: `addFolder`, `renameFolder`, `renameCase`, `moveCases(ids, folderId|null)`, `deleteCases(ids, now)`, `restoreCases(ids)`, `pinCases(ids, on)`, `pinFolder(id, on)`, `deleteFolder(id, now)`
- `expired(lib, now) → ids`, `dropCases(lib, ids)`

- [ ] Tests first for: titles/previews from a real conversation state, time labels at each boundary, grouping, folder order, search hits in an answer only / in a folder name, delete → restore to a deleted folder goes to 病例 with `from.name` kept, folder delete + undo, pin survives delete/restore, name rules, expiry at exactly 30 days.
- [ ] Implement; `npm test` green; commit.

### Task 2: Files and the store

**Files:** Create `ios/App/App/CaseFilesPlugin.swift`, `src/app/case-files.js`, `src/app/case-store.js`, `tests/helpers/files.mjs`; Modify `ios/App/App/MainViewController.swift`, `src/ai/turn.js` (`persist`), `src/ai/conversation.js` (`read`); Test `tests/app-cases.test.mjs`, `tests/ai-conversation.test.mjs`

**Produces:**
- Native `CaseFiles`: `read({ path, base64 }) → { data|null }`, `write({ path, data, base64 })` (Data.write .atomic), `remove({ path })`, `list({ path }) → { names }`, root Application Support/cases.
- `files`: `{ read(path), write(path, text), readPhoto(path), writePhoto(path, b64), remove(path), list(dir) }` (promises).
- Layout: `index.json`; `c/<id>.json` = `{ turns, model, think, photos: [file] }`; `c/<id>/<n>.jpg`.
- Storage fast path (shared, website unaffected): `persist` calls `storage.putState(key, state)` when present; conversation `read` uses `storage.getState(key)` when present.
- `createCaseStore({ files, now, newId, labelOf, nameOf, legacy, prefs })`:
  `ready`, `lib`, `subscribe(fn)`, `currentId()`, `open(id|null) → Promise<adapter>` (adapter: `id`, `getState`, `putState`, `getItem`, `setItem`, `removeItem`; a draft becomes a case at its first save with a question), `change(fn) → undo` (saves the index, notifies), `drop(ids)`, `purge()`, `flush()`, `usage()`.
- Start: read index (or rebuild cases missing from it from `c/*.json`), migrate the old `va-ai` conversation into the first case, purge expired.

- [ ] Tests first (fake files): migration, draft → case on first question, photos written once and removed when dropped, index rebuilt after a lost index write, purge removes files, current case remembered, the conversation fast path.
- [ ] Implement; Swift plugin registered; commit.

### Task 3: Overlay stack

**Files:** Modify `src/app/tabs.js`, `src/app/router.js`, `src/app/styles/shell.css`; Test `tests/app-tabs.test.mjs`

- `/cases`, `/folder`, `/trash` belong to 今天; while 病例助手 is open they stack on it (`action: 'overlay-push'`), back pops them (`{ tab: 'overlay', action: 'pop' }`), opening `/ask…` again returns to 病例助手 (pops the stack, updates it in place).
- Router: overlay pages are a stack in the overlay layer with their own dim; the root slides up, pushed ones from the right; the edge swipe goes back inside the stack; dragging the bar down only at the root.

- [ ] Tests first for the model; implement; commit.

### Task 4: Row gestures and the toast

**Files:** Create `src/app/swipe-row.js`, `src/app/toast.js`; Test `tests/app-motion.test.mjs`

- `rowGesture(dx, dy) → 'h'|'v'|null` (8 px slop, horizontal only when |dx| > 1.2|dy|), `swipeEnd({ dist, width, v }) → bool` (open past half or flicked), `rubber(dx, max)`; touches starting within the router's edge (28 px) are never row swipes; long-press 480 ms, cancelled by 8 px movement.
- `showToast(text, { action, onAction, ms = 4000 })`, one at a time.

### Task 5: The pages

**Files:** Create `src/app/views/cases.js`, `src/app/styles/cases.css`; Modify `src/app/main.js` (routes); Test `tests/app-views.test.mjs`

- `/cases` (search, 文件夹, 病例 groups), `/folder/<id>` (⋯: 改名/置顶/删除), `/trash` (清空); 选择 mode with the glass action bar; sheets for 归档到/移到, new folder, rename (input), long-press menus; a case opens `/ask?case=<id>`.

### Task 6: Entries

**Files:** Modify `src/app/views/ask.js`, `src/app/views/today.js`, `src/app/views/settings.js`, `src/app/main.js`, `docs/ARCHITECTURE.md`; Test `tests/app-views.test.mjs`

- ask.js: one conversation per case; a streaming one is kept by case id and re-attached; 新对话 = a new draft; `?case=` switches; the clock button right of 新对话; deleting the open case → new draft.
- 今天 card “病例历史 · N 个病例 · N 个文件夹”; settings row “病例历史 · N 个病例 · 占用 X MB”.

### Task 7: Verify and release

- Simulator: create cases, search, swipe archive/delete/undo, folder create/rename/pin/delete, bin restore/purge, multi-select, open from 病例助手 and 今天, a streaming answer while switching, relaunch keeps everything.
- 1.0.11: `npm run check && npm test && npm run build && npm run app:ipa`, commit, push, release.
