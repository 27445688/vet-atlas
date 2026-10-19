import { readFile } from 'node:fs/promises';

// A tiny reader for src/styles.css: every style rule with its selector, body and the at-rule it sits
// in (null at the top level; nested at-rules are joined with " && "). Enough for rule checks in tests.
export function cssRules(src) {
  const css = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  const walk = (media) => {
    while (i < css.length) {
      const open = css.indexOf('{', i), close = css.indexOf('}', i);
      if (close !== -1 && (open === -1 || close < open)) { i = close + 1; return; } // end of this group
      if (open === -1) return;
      const prelude = css.slice(i, open).trim().replace(/\s+/g, ' ');
      i = open + 1;
      if (prelude.startsWith('@')) { walk(media ? `${media} && ${prelude}` : prelude); continue; }
      const end = css.indexOf('}', i);
      out.push({ sel: prelude, sels: prelude.split(',').map((s) => s.trim()), body: css.slice(i, end), media });
      i = end + 1;
    }
  };
  walk(null);
  return out;
}

export const loadRules = async () => cssRules(await readFile('src/styles.css', 'utf8'));

// The value of a declaration in a rule body (last one wins), or undefined.
export const decl = (body, prop) => [...body.matchAll(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'g'))].at(-1)?.[1].trim();
