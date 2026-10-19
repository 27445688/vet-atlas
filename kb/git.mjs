// "Last updated" dates and the data version both come from git, so nobody has to maintain them by hand.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

const today = () => new Date().toISOString().slice(0, 10);
const git = (root, args) => execFileSync('git', ['-c', 'core.quotepath=false', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

// files: paths relative to root. Uncommitted, modified or untracked files count as changed today.
export function gitDates(root, files) {
  const out = new Map(files.map((f) => [f, today()]));
  let log, status;
  try {
    log = git(root, ['log', '--format=%x00%cs', '--name-only', '--', ...files]);
    status = git(root, ['status', '--porcelain', '--untracked-files=all', '--', ...files]);
  } catch { return out; }
  const committed = new Map();
  for (const chunk of log.split('\0').slice(1)) {
    const [date, ...names] = chunk.trim().split('\n');
    for (const n of names) if (n && !committed.has(n)) committed.set(n, date); // log is newest first
  }
  const dirty = new Set(status.split('\n').filter(Boolean).map((l) => l.slice(3)));
  for (const f of files) if (committed.has(f) && !dirty.has(f)) out.set(f, committed.get(f));
  return out;
}

export function contentVersion(root) {
  try {
    const hash = git(root, ['rev-parse', '--short', 'HEAD']).trim();
    const dirty = git(root, ['status', '--porcelain', '--', 'content']).trim();
    return dirty ? `${hash}-dirty` : hash;
  } catch { return 'local'; }
}

// The `review` value of one version of a file, whatever its YAML style (one line or a block of
// status/by/date lines); null when the file or the field is missing or does not parse.
const reviewOf = (text) => {
  try { return JSON.stringify(parse(text)?.review ?? null); } catch { return null; }
};

// Files whose content changed after their review was recorded. The review is "recorded" by the newest
// change to the parsed `review` value; if a later change (a commit, or uncommitted edits) left that value
// alone, the reviewed text is no longer what the vet saw. Dates are not compared: a review is often
// committed a day or two after its review.date. Pass only the files whose review status is reviewed.
// Runs a fixed number of git processes however many files there are (status, log, one batch read).
export function reviewChanged(root, files, { onGit } = {}) {
  const out = new Set();
  if (!files.length) return out;
  const run = (args, input) => {
    onGit?.();
    // Text for status and log; raw bytes for blob contents (sizes are in bytes).
    return execFileSync('git', ['-c', 'core.quotepath=false', ...args], { cwd: root, input, ...(input === undefined ? { encoding: 'utf8' } : {}), stdio: ['pipe', 'pipe', 'ignore'], maxBuffer: 1 << 28 });
  };
  let status, log;
  try {
    status = run(['status', '--porcelain', '--untracked-files=all', '--', ...files]);
    log = run(['log', '--format=%x00%H', '--name-only', '--', ...files]);
  } catch { return out; } // not a git checkout: nothing to compare against
  const state = new Map(status.split('\n').filter(Boolean).map((l) => [l.slice(3), l.slice(0, 2)]));
  const commits = new Map(files.map((f) => [f, []])); // newest first
  for (const chunk of log.split('\0').slice(1)) {
    const [hash, ...names] = chunk.trim().split('\n');
    for (const n of names) commits.get(n)?.push(hash);
  }
  // Every version a comparison may need, read by one `git cat-file --batch`.
  const specs = files.flatMap((f) => (state.get(f) === '??' ? [] : state.has(f) ? [`HEAD:${f}`] : commits.get(f).map((h) => `${h}:${f}`)));
  let blobs;
  try { blobs = readBlobs(run, specs); } catch { return out; }
  const at = (rev, f) => reviewOf(blobs.get(`${rev}:${f}`));
  for (const f of files) {
    const st = state.get(f);
    if (st === '??') continue; // new file: written and reviewed together
    if (st) {
      let text = null;
      try { text = readFileSync(path.join(root, f), 'utf8'); } catch { /* deleted */ }
      if (text !== null && reviewOf(text) === at('HEAD', f)) out.add(f);
      continue;
    }
    const cs = commits.get(f);
    let i = 0;
    while (i + 1 < cs.length && at(cs[i], f) === at(cs[i + 1], f)) i++;
    if (i > 0) out.add(f); // commits newer than the one that recorded the review
  }
  return out;
}

// `rev:path` → file text, for the specs that exist (git cat-file --batch output: "<oid> blob <size>\n<bytes>\n").
function readBlobs(run, specs) {
  const out = new Map();
  if (!specs.length) return out;
  const buf = run(['cat-file', '--batch'], specs.join('\n') + '\n');
  let pos = 0;
  for (const spec of specs) {
    const nl = buf.indexOf(10, pos);
    const m = buf.subarray(pos, nl).toString().match(/^[0-9a-f]+ blob (\d+)$/);
    pos = nl + 1;
    if (!m) continue; // "<spec> missing"
    out.set(spec, buf.subarray(pos, pos + Number(m[1])).toString('utf8'));
    pos += Number(m[1]) + 1;
  }
  return out;
}
