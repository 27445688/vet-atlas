// VetCompass 患病率数据：逐行对照原文表格核对（犬：BMC Vet Res 2021 表 1、表 2；猫：JFMS 2023 表 1、表 2）。
// [中文名, 英文原名, 患病率 %, 95% CI 下限, 上限, 关联疾病 id]
export const DOG_META = { n: 22333, clinics: 784, year: 2016, withDisorder: 14704, source: 'vc_dog' };
export const CAT_META = { n: 18249, clinics: null, year: 2019, withDisorder: 12042, source: 'vc_cat' };

export const DOG_PRECISE = [
  ['牙周病', 'Periodontal disease', 12.52, 12.09, 12.97, 'periodontal'],
  ['外耳炎', 'Otitis externa', 7.30, 6.97, 7.65, 'otitisExterna'],
  ['肥胖', 'Obesity', 7.07, 6.74, 7.42, 'obesity'],
  ['指甲过长', 'Overgrown nail(s)', 5.52, 5.23, 5.83, null],
  ['肛门囊阻塞', 'Anal sac impaction', 4.80, 4.52, 5.08, 'analSac'],
  ['腹泻', 'Diarrhoea', 3.81, 3.57, 4.07, 'acuteGE'],
  ['呕吐', 'Vomiting', 3.04, 2.82, 3.27, 'acuteGE'],
  ['跛行', 'Lameness', 2.65, 2.44, 2.87, null],
  ['骨关节炎', 'Osteoarthritis', 2.34, 2.14, 2.54, 'osteoarthritis'],
  ['攻击行为', 'Aggression', 2.24, 2.05, 2.45, null],
  ['结膜炎', 'Conjunctivitis', 2.24, 2.05, 2.44, null],
  ['心杂音', 'Heart murmur', 2.13, 1.94, 2.32, 'mmvd'],
  ['皮肤肿物', 'Skin mass', 2.07, 1.89, 2.27, null],
  ['跳蚤感染', 'Flea infestation', 2.05, 1.87, 2.25, 'fleaAllergy'],
  ['瘙痒', 'Pruritus', 1.63, 1.46, 1.80, null],
  ['过敏', 'Allergy', 1.57, 1.41, 1.74, 'atopicDermatitis'],
  ['不良行为', 'Undesirable behaviour', 1.50, 1.34, 1.66, null],
  ['脓皮病', 'Pyoderma', 1.46, 1.30, 1.62, null],
  ['脂肪瘤', 'Lipoma', 1.44, 1.29, 1.61, null],
  ['爪损伤', 'Claw injury', 1.38, 1.23, 1.55, null],
];

export const CAT_PRECISE = [
  ['牙周病', 'Periodontal disease', 15.2, 14.72, 15.76, 'periodontal'],
  ['肥胖', 'Obesity', 11.6, 11.12, 12.06, 'obesity'],
  ['牙齿疾病', 'Dental disease', 8.2, 7.84, 8.64, 'periodontal'],
  ['指甲过长', 'Overgrown nail(s)', 5.2, 4.91, 5.56, null],
  ['跳蚤感染', 'Flea infestation', 5.1, 4.76, 5.40, 'fleaAllergy'],
  ['心杂音', 'Heart murmur', 4.4, 4.15, 4.75, 'hcm'],
  ['体重下降', 'Weight loss', 3.8, 3.56, 4.12, null],
  ['呕吐', 'Vomiting', 3.2, 2.98, 3.49, 'acuteGE'],
  ['脓肿', 'Abscess', 3.1, 2.89, 3.40, null],
  ['腹泻', 'Diarrhoea', 2.9, 2.62, 3.11, 'acuteGE'],
  ['被毛问题', 'Haircoat disorder', 2.6, 2.39, 2.86, null],
  ['消瘦', 'Thin/underweight', 2.2, 1.97, 2.40, null],
  ['伤口', 'Wound', 2.1, 1.87, 2.29, null],
  ['甲状腺功能亢进', 'Hyperthyroidism', 1.9, 1.72, 2.13, 'hyperthyroidism'],
  ['慢性肾病', 'Chronic kidney disease', 1.8, 1.64, 2.03, 'ckd'],
  ['厌食', 'Anorexia', 1.7, 1.56, 1.94, null],
  ['结膜炎', 'Conjunctivitis', 1.6, 1.47, 1.85, null],
  ['未确诊', 'Disorder not diagnosed', 1.6, 1.39, 1.76, null],
  ['跳蚤叮咬过敏', 'Flea bite hypersensitivity', 1.5, 1.29, 1.64, 'fleaAllergy'],
  ['骨关节炎', 'Osteoarthritis', 1.4, 1.22, 1.56, 'osteoarthritis'],
];

export const DOG_GROUPED = [
  ['牙科疾病', 'Dental disorder', 14.10], ['皮肤疾病', 'Skin disorder', 12.58], ['肠病', 'Enteropathy', 10.43],
  ['肌肉骨骼疾病', 'Musculoskeletal disorder', 8.64], ['耳病', 'Ear disorder', 8.17], ['肥胖', 'Obesity', 7.07],
  ['爪/指甲问题', 'Claw/nail disorder', 7.06], ['眼科疾病', 'Ophthalmological disorder', 7.02], ['肛门囊疾病', 'Anal sac disorder', 5.59],
  ['肿物', 'Mass', 5.23], ['行为问题', 'Behaviour disorder', 5.10], ['肿瘤', 'Neoplasia', 5.10],
  ['寄生虫感染', 'Parasite infestation', 3.81], ['外伤', 'Traumatic injury', 3.68], ['上呼吸道疾病', 'Upper respiratory tract disorder', 3.53],
];
export const CAT_GROUPED = [
  ['牙科疾病', 'Dental disorder', 21.2], ['肥胖', 'Obesity', 11.6], ['皮肤疾病', 'Skin disorder', 9.6],
  ['肠病', 'Enteropathy', 8.5], ['寄生虫感染', 'Parasite infestation', 6.3], ['心脏病', 'Heart disease', 6.0],
  ['外伤', 'Traumatic injury', 5.8], ['爪/指甲问题', 'Claw/nail disorder', 5.8], ['消瘦', 'Thin/underweight', 5.6],
  ['眼科疾病', 'Ophthalmological disorder', 4.8], ['肌肉骨骼疾病', 'Musculoskeletal disorder', 4.1], ['泌尿系统疾病', 'Urinary system disorder', 3.3],
  ['脓肿', 'Abscess', 3.2], ['肾病', 'Kidney disease', 2.5], ['内分泌疾病', 'Endocrine system disorder', 2.5],
];

// 犬猫都出现在各自分组表中的类别（犬“心脏病”取自原文表 2 第 16 行：2.83%）
export const COMPARE = [
  ['牙科疾病', 14.10, 21.2], ['皮肤疾病', 12.58, 9.6], ['肠病', 10.43, 8.5], ['肌肉骨骼疾病', 8.64, 4.1],
  ['肥胖', 7.07, 11.6], ['爪/指甲问题', 7.06, 5.8], ['眼科疾病', 7.02, 4.8], ['寄生虫感染', 3.81, 6.3],
  ['外伤', 3.68, 5.8], ['心脏病', 2.83, 6.0],
];
