// A D1-shaped wrapper over Node's built-in SQLite, so API handlers can be tested without Cloudflare.
import { DatabaseSync } from 'node:sqlite';

export function makeD1(sql) {
  const db = new DatabaseSync(':memory:');
  db.exec(sql);
  const plain = (r) => (r ? { ...r } : null);
  return {
    exec: (q) => db.exec(q), // tests only: change data under a running handler
    prepare(q) {
      const st = db.prepare(q);
      let args = [];
      const stmt = {
        bind(...a) { args = a; return stmt; },
        async all() { return { results: st.all(...args).map(plain) }; },
        async first(col) { const r = plain(st.get(...args)); return col ? (r?.[col] ?? null) : r; },
      };
      return stmt;
    },
  };
}
