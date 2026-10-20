// Drug-dose patterns. The knowledge base gives no doses (kb/validate.mjs rejects them); 病例助手
// answers may, and the page marks every such line as 仅供参考 (src/ai/render.js).
// Caught: a number with a drug amount per kg or per m² (0.2 mg/kg, 300 mg/m2, 0.5 U/kg), a dosing
// interval (q12h) and sid/bid/tid/qid. Lab and physiology units (mg/dL, mmol/L, U/L, g/L, mL/kg,
// mL/kg/h) do not match.
export const DOSE = [
  /\d\s*(?:mg|μg|µg|mcg|ug|iu|u|meq|mmol|毫克|微克|国际单位|单位)\s*\/\s*(?:kg|m2|m²|千克|公斤)/i,
  /(?<![a-z])q\s?\d{1,2}\s?h(?![a-z])/i,
  /(?<![a-z])(?:sid|bid|tid|qid)(?![a-z])/i,
];
export const doseIn = (text) => DOSE.map((re) => String(text ?? '').match(re)?.[0]).find(Boolean);
export const hasDose = (text) => !!doseIn(text);
