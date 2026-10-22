// Chinese names of the knowledge base's enumerations. One table for the pages, the Worker (search
// groups, AI context) and the content check, which accepts exactly these keys.
export const SPECIES_LABEL = { dog: '犬', cat: '猫' };
export const SEX_LABEL = { male: '公', female: '母' };
export const TYPE_LABEL = { disease: '疾病', structure: '解剖结构', topic: '临床指引', reference: '临床速查' };
export const TYPE_SHORT = { disease: '疾病', structure: '3D 结构', topic: '指引', reference: '速查' };
export const URGENCY_LABEL = { emergency: '急症', urgent: '尽快处理', routine: '常规' };
// 临床指引: the work situations a guide belongs to (the `kind` field).
export const TOPIC_KIND = {
  workflow: '接诊与分诊', exam: '体格检查', lab: '实验室检查解读', imaging: '影像', procedure: '操作规范', anesthesia: '麻醉与镇痛',
  inpatient: '住院护理与输液', emergency: '急诊与重症', drug: '药物（不含剂量）', nutrition: '营养', behavior: '行为', prevention: '预防保健',
  biosecurity: '院感与人畜共患病', communication: '客户沟通', regulation: '法规与病历',
};
