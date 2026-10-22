// What the 临床速查 page (src/views/reference.js) and the home page read from each block's data.
// The content check (kb/validate.mjs) requires every block here with these keys, and a test checks
// that the page draws exactly these blocks, so the three never drift apart.
// list: items with these keys; arrays: keys that must be lists; rows: table rows with n cells; strs: text items.
const VACC = { obj: ['core', 'conditionalCore', 'schedule', 'nonCore', 'notRecommended'], arrays: ['conditionalCore', 'schedule'] };
export const REFERENCE_BLOCKS = {
  vitals: { vitals: { list: ['key', 'name', 'unit', 'dog', 'cat', 'axis'], arrays: ['dog', 'cat', 'axis'] }, table: { rows: 4 } },
  vaccines: { dog: VACC, cat: VACC, notes: { strs: true } },
  bcs: { bcs: { rows: 3 }, mcs: { rows: 2 } },
  pain: { scales: { list: ['name', 'species', 'text', 'threshold'] } },
  dehydration: { levels: { rows: 2 } },
  toxins: { toxins: { list: ['name', 'sp', 'organ', 'signs', 'note'] } },
  access: { venipuncture: { list: ['site', 'id', 'dog', 'cat'] }, injection: { rows: 3 } },
  flags: { flags: { list: ['title', 'text'] } },
  cpr: { steps: { strs: true } },
  iris: { creatinine: { rows: 3 }, sdma: { rows: 3 } },
};
