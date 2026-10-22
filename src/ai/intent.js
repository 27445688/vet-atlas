// Does the search text read like a case or a question (→ preselect "问 AI") rather than a lookup
// ("GDV", "心脏")? Short names still go to search first; the AI row is always there either way.
import { speciesIn } from '../kb/species.js';

const ASK = /[？?]|吗|怎么|怎样|如何|为什么|区别|鉴别|什么|是否|能不能|要不要|该不该/;
const SIGN = /吐|泻|拉|尿|咳|喘|瘸|跛|痒|不吃|发烧|发热|抽|没精神|瘦|喝水|血|肿|疼|痛|叫|晕|倒|呼吸|岁|个月/;

export function looksLikeAsk(text) {
  const t = String(text ?? '').trim();
  if (!t) return false;
  if ([...t].length >= 12 || ASK.test(t)) return true;
  return speciesIn(t).length > 0 && SIGN.test(t);
}
