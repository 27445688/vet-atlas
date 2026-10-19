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
export function reviewChanged(root, files) {
  const out = new Set();
  for (const f of files) {
    try {
      const dirty = git(root, ['status', '--porcelain', '--', f]).trim();
      if (dirty.startsWith('??')) continue; // new file: written and reviewed together
      const at = (rev) => { try { return reviewOf(git(root, ['show', `${rev}:./${f}`])); } catch { return null; } };
      if (dirty) { if (reviewOf(readFileSync(path.join(root, f), 'utf8')) === at('HEAD')) out.add(f); continue; }
      const commits = git(root, ['log', '--format=%H', '--', f]).trim().split('\n').filter(Boolean); // newest first
      const reviews = [];
      const rv = (k) => (k in reviews ? reviews[k] : (reviews[k] = at(commits[k])));
      let i = 0;
      while (i + 1 < commits.length && rv(i) === rv(i + 1)) i++;
      if (i > 0) out.add(f); // commits newer than the one that recorded the review
    } catch { /* not a git checkout: nothing to compare against */ }
  }
  return out;
}
