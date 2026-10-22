// Shape checks shared by the content pipeline (kb/) and the field list (fields.js).
export const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isStr = (v) => typeof v === 'string' && v.trim() !== '';
