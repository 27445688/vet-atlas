// 12 个系统。color 只用于“系统身份”标识（圆点、图层），与解剖着色一致。
export const SYSTEMS = [
  { id: 'integument', name: '体被', en: 'Integument', latin: 'Integumentum commune', color: '#b9a48f', desc: '皮肤与被毛的外轮廓' },
  { id: 'skeletal', name: '骨骼', en: 'Skeletal', latin: 'Systema skeletale', color: '#cdbf9f', desc: '颅骨、脊柱、肋骨与四肢骨' },
  { id: 'muscular', name: '肌肉', en: 'Muscular', latin: 'Systema musculare', color: '#a4463b', desc: '咀嚼肌、轴上肌与四肢主要肌群' },
  { id: 'cardiovascular', name: '心血管', en: 'Cardiovascular', latin: 'Systema cardiovasculare', color: '#c0392b', desc: '心脏、全身动静脉与门静脉' },
  { id: 'respiratory', name: '呼吸', en: 'Respiratory', latin: 'Systema respiratorium', color: '#de8f98', desc: '鼻腔、喉、气管、肺与膈' },
  { id: 'digestive', name: '消化', en: 'Digestive', latin: 'Systema digestorium', color: '#c9805f', desc: '口腔、胃肠、肝胰与肛门囊' },
  { id: 'urinary', name: '泌尿', en: 'Urinary', latin: 'Systema urinarium', color: '#d8b84f', desc: '肾、输尿管、膀胱与尿道' },
  { id: 'reproductive', name: '生殖', en: 'Reproductive', latin: 'Systema genitale', color: '#d9779a', desc: '公母生殖器官与乳腺' },
  { id: 'nervous', name: '神经', en: 'Nervous', latin: 'Systema nervosum', color: '#e5b923', desc: '脑、脊髓与主要周围神经' },
  { id: 'endocrine', name: '内分泌', en: 'Endocrine', latin: 'Glandulae endocrinae', color: '#d58a3b', desc: '垂体、甲状腺与肾上腺' },
  { id: 'lymphatic', name: '淋巴与免疫', en: 'Lymphatic', latin: 'Systema lymphoideum', color: '#6f9a5f', desc: '脾、胸腺、淋巴结与胸导管' },
  { id: 'sensory', name: '感觉器官', en: 'Sense organs', latin: 'Organa sensuum', color: '#6d625c', desc: '眼、外耳道与中耳鼓泡' },
];
export const SYSTEM_BY_ID = Object.fromEntries(SYSTEMS.map((s) => [s.id, s]));
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
