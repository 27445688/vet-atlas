# 犬猫初级诊疗常见病：全球最新流行病学数据调研

> 调研日期：2026-10-19
> 用途：为「数据」板块改版提供来源、核对后的数字和页面结构建议
> 范围：只做调研，没有改动代码、`content/` 或其他任何文件
> 现状：数据板块只有英国 VetCompass 两项研究（犬 2016 年样本，猫 2019 年样本），见 `content/epi/*.yaml` 与 `src/views/data.js`

---

## 1. 范围、方法与核对标准

**要回答的问题**：犬猫在初级诊疗中最常见的疾病或就诊原因是什么？各国最新、可核对的数据有哪些？

**纳入标准**
- 优先 2021 年之后发表、样本量大、方法写清楚的来源；
- 必须能找到原文（论文全文、官方 PDF、官方发布页或其原图）；
- 二手转述（媒体、比价网站、自媒体）只用来找线索，不作为数字来源。

**核对等级**（本文所有表格只收 ✅ 和 ◐ 两级）
| 标记 | 含义 |
|---|---|
| ✅ 已核对 | 读到了原文，数字逐项对上，并写明表号、页码或图名 |
| ◐ 部分核对 | 只读到摘要或官方新闻稿；数字对得上，但方法或分母不全 |
| ✗ 未能核实 | 原文付费、打不开或只有二手转述。不进表格，统一列在第 7 节 |

**几个技术细节**
- Anicom 白皮书的 PDF 用 macOS PDFKit 提取文字后核对。正文图 2-1-1 和 2-1-6 提取出来的数值顺序和标签对不上（例如犬的“眼/耳/齿”三项顺序错位），所以**一律以参考资料 p.78 的表格为准**，再对照图上的条长确认。
- Nationwide（2026）、PetSure（前 5 图）和第一アイペット 的排名只以图片发布，都是直接打开原图逐行转录的。
- NAPHIA 和 Agria 的 PDF 也用 PDFKit 提取文字，并对照页码核对。

---

## 2. 先回答：“英国 2016 年数据过时”吗？

**事实**
- 到 2026 年 10 月，VetCompass **还没有发表比 2016 年样本更新的“全病种”犬患病率排名**。猫的 2019 年样本（O'Neill 等 2023，JFMS）仍是最新的全病种猫研究。
- 我在 PubMed 检索了 2023–2026 年所有含 “VetCompass” 的论文（约 70 篇）。新研究都是**单病种**（急性腹泻、剪指甲、猫糖尿病、利什曼病、眼睑疾病、胰岛素瘤等）或**单品种**（巨型犬、约克夏、比格、布偶猫等），多数使用 2019 年数据。
- 2019 年的单病种研究给出了覆盖面更大的分母：2019 年在 VetCompass 诊所就诊的犬有 **2,250,417** 只，猫有 **1,255,130** 只，来自 1,224 家诊所（见 4.1.2）。

**判断**：VetCompass 的方法（从全部在诊动物中随机抽样、人工核实病历、给出 95% 置信区间）在所有来源里仍然最严谨，适合继续作为页面的**方法学锚点**。真正的不足是两点：犬的数据已是十年前的，而且只有一个国家。解决办法是**补充**其他国家较新的数据（多数是保险理赔），并把口径差异写清楚，而不是用它们替换英国数据。

---

## 3. 来源总表

| # | 来源 | 国家/地区 | 数据年份 | 人群 | 样本量 | 指标 | 许可 / 引用条件 | 核对 |
|---|---|---|---|---|---|---|---|---|
| 1 | VetCompass 犬（现有，`vc_dog`） | 英国 | 2016 | 诊所病历随机样本 | 22,333 只 / 784 家诊所 | 1 年期患病率 + 95% CI | CC BY 4.0 | ✅（站内已核对） |
| 2 | VetCompass 猫（现有，`vc_cat`） | 英国 | 2019 | 诊所病历随机样本 | 18,249 只 | 1 年期患病率 + 95% CI | CC BY-NC 4.0 | ✅（站内已核对） |
| 3 | VetCompass 2019 单病种（3 篇） | 英国 | 2019 | 诊所病历（全部在诊动物，抽样核实） | 犬 2,250,417；猫 1,255,130 | 发病风险 / 患病率 + 95% CI | CC BY 4.0 | ✅ |
| 4 | Nationwide 年度理赔排行（2026-03 发布） | 美国 | 2025 | 保险理赔 | >330 万条理赔，>100 万只投保犬猫 | 排名（无比例） | 新闻稿，无开放许可 | ✅ |
| 5 | NAPHIA 行业报告 2026 | 美国 + 加拿大 | 2025 | 保险理赔（会员公司汇总） | 北美投保宠物 760 万只（行业总量） | 排名（排名依据未说明） | © NAPHIA | ✅（方法 ◐） |
| 6 | Trupanion 累计理赔（2024-11 发布） | 北美等 | 2000–2024 累计 | 保险理赔 | >1,110 万张发票 | 按理赔次数排名，只有前 5 | 新闻稿 | ✅（累计口径） |
| 7 | Banfield 牙科报告（2024-02 发布） | 美国 | 2023 | 连锁医院病历 | >300 万只，1,000+ 家医院 | 诊断比例 | 新闻稿 | ✅（定义缺失） |
| 8 | Dog Aging Project（Forsyth 等 2023） | 美国 | 2019-12 至 2020-12 | 主人问卷 | 27,541 只犬 | 主人报告的终生患病率 | CC BY 4.0 | ✅ |
| 9 | PetSure Pet Health Monitor 2026 | 澳大利亚 | 2025 | 保险理赔 | 未披露 | 排名 + 平均费用 | 网页，无开放许可 | ✅（排名依据未说明） |
| 10 | Agria Breed Profiles v5 | 瑞典 | 2016–2021 | 保险理赔 | 约 67.8 万只犬，158 万保险年 | 前 5 就诊原因；每万保险年发病数 | 演示文稿；Agria 对公开发布仍有保留 | ✅ |
| 11 | Hadar 等 2023（Agria 猫） | 瑞典 | 2011–2016 | 保险理赔 | >160 万猫年 | 各疾病大类发病率 | CC BY-NC | ◐（仅摘要） |
| 12 | Anicom《家庭どうぶつ白書 2025》 | 日本 | 2023 年度起保的一年期合同 | 保险理赔 | 犬 741,919；猫 258,436 | 疾病大类“请求割合”（年龄标准化） | 注明出处；官方希望发布前送审 | ✅ |
| 13 | 第一アイペット 伤病排行（2026-06 发布） | 日本 | 2025 | 保险理赔（抽样） | 未披露 | 排名 | 新闻稿 | ✅（排名依据未说明） |
| 14 | Zhang 等 2026（Vet J，中国 FLUTD） | 中国 | 2023-09 至 2025-02 | 保险理赔 | 见 4.6 | 单病种发病风险 | CC BY（据 Europe PMC 元数据） | ◐（仅摘要） |
| 15 | 派读《中国宠物行业白皮书》等 | 中国 | 2023–2025 | 医院系统 / 问卷 | 不明 | 病例量占比 | 付费报告 | ✗ |

---

## 4. 各来源核对后的数据

### 4.1 英国 · VetCompass（皇家兽医学院）

#### 4.1.1 现有两项研究（不重复列出）
数值见 `content/epi/vetcompass-dog-2016.yaml` 和 `vetcompass-cat-2019.yaml`，站内已对照原文核对。为方便第 5 节对照，这里只摘录分组诊断前 5 位：

| 位次 | 犬 2016（n=22,333） | 患病率 | 猫 2019（n=18,249） | 患病率 |
|---|---|---|---|---|
| 1 | 牙科疾病 Dental disorder | 14.10% | 牙科疾病 Dental disorder | 21.2% |
| 2 | 皮肤疾病 Skin disorder | 12.58% | 肥胖 Obesity | 11.6% |
| 3 | 肠病 Enteropathy | 10.43% | 皮肤疾病 Skin disorder | 9.6% |
| 4 | 肌肉骨骼疾病 Musculoskeletal | 8.64% | 肠病 Enteropathy | 8.5% |
| 5 | 耳病 Ear disorder | 8.17% | 寄生虫感染 Parasite infestation | 6.3% |

#### 4.1.2 2019 年数据的单病种更新 ✅

| 指标 | 物种 | 分母（2019 年在诊动物） | 估计值 | 95% CI | 核对位置 |
|---|---|---|---|---|---|
| 急性腹泻，1 年发病风险 | 犬 | 2,250,417 | **8.18%**（约每 12 只犬有 1 只） | 7.83–8.55 | O'Neill 等 2025，PLoS ONE，Results “Incidence risk” 与 Abstract |
| 剪指甲（全年至少一次），年患病比例 | 犬 | 2,250,417（1,224 家诊所） | **5.64%** | 5.43–5.86 | Ahmed 等 2025，JSAP，Results “Annual proportional nail clipping” |
| 糖尿病，1 年期患病率 | 猫 | 1,255,130（1,224 家诊所） | **0.39%** | 0.37–0.42 | Waite 等 2025，JVIM，§3.1 |
| 糖尿病，1 年发病风险 | 猫 | 1,255,130 | **0.14%** | 0.13–0.16 | 同上，§3.1 |

核对时发现的原文问题：
- 剪指甲一文的摘要写分母为 2,250,741，正文写 2,250,417。按正文算术（260,024 ÷ 2,250,417 = 11.56%）应以 2,250,417 为准，摘要那个数是数字颠倒。
- 猫糖尿病一文标题写 1,225,130 只，正文和表 1 合计为 1,255,130 只，标题是数字颠倒。
- 剪指甲的 5.64% 是“全年至少剪过一次指甲”的比例，**不是**“指甲过长”这一诊断的患病率。2016 年研究里“指甲过长”是 5.52%，两者不能当成趋势对比。
- 急性腹泻的 8.18% 明显高于 2016 年“腹泻”的 3.81%。作者认为**主要是编码方法不同**造成的，并非发病真的翻倍。这是同一项目内部也不可比的典型例子（见第 5 节）。

---

### 4.2 美国 / 北美

#### 4.2.1 Nationwide 宠物保险 · 2025 年理赔 ✅
- 原文：2026-03-05 新闻稿，第 15 年发布。排名只以两张图片公布（`1920_canineconditions-consumer-2026.png`、`1920_felineconditions-consumer-2026.png`）。
- 数据基础：分析了 2025 年超过 330 万条犬猫理赔，来自超过 100 万只投保宠物。费用是 2025-01-01 至 12-31 期间保户报告费用的第 80 百分位。
- 原文**不公布每个病的理赔数或比例**，只有排名和费用。
- 下表“2024 位次”取自 2025-03-19 的上一期新闻稿。那一期用的是专业病名（如 Gastroenteritis、Otitis externa），2026 年改成了大众用语，两期是同一批病。
- 那一期**没有写明理赔年份和理赔条数**，只说分析了 100 多万只投保宠物。文中与 2023 年比较，据此推断为 2024 年数据。

**犬**

| 位次 | 原文（2026 图片） | 中文 | 2024 位次（原名） |
|---|---|---|---|
| 1 | Skin Allergies | 皮肤过敏 | 1（Skin allergies） |
| 2 | Intestinal upset/diarrhea | 肠胃不适/腹泻 | 2（Gastroenteritis） |
| 3 | Ear infection | 耳道感染（外耳炎） | 3（Otitis externa） |
| 4 | Arthritis | 关节炎 | 4（Osteoarthritis） |
| 5 | Trauma | 外伤 | 5 |
| 6 | Dental disease | 牙病 | 6 |
| 7 | Urinary tract infection | 泌尿道感染 | 7 |
| 8 | Heart disease | 心脏病 | 8（Valvular heart disease） |
| 9 | Liver disease | 肝病 | 9 |
| 10 | NEW: Seizures | 癫痫发作（首次进入前 10） | 未进前 10（2024 年第 10 位为 Kidney failure） |

新闻稿正文：皮肤过敏连续第 15 年排第一，前 9 名没有变化；癫痫发作首次进入前 10，与肾病、前十字韧带断裂非常接近；前 10 中 6 个是慢性病。

**猫**（图片未标序号，按图中顺序；正文确认第 1 名和前 6 名与上年相同）

| 位次 | 原文（2026 图片） | 中文 | 2024 位次（原名） |
|---|---|---|---|
| 1 | Intestinal upset/diarrhea | 肠胃不适/腹泻 | 1（Gastroenteritis） |
| 2 | Urinary tract infection | 泌尿道感染 | 2（Urinary tract disease） |
| 3 | Kidney failure | 肾衰竭 | 3 |
| 4 | Dental disease | 牙病 | 4 |
| 5 | Arthritis | 关节炎 | 5（Osteoarthritis） |
| 6 | Overactive thyroid | 甲状腺功能亢进 | 6（Hyperthyroid disease） |
| 7 | Diabetes | 糖尿病 | 8 |
| 8 | Respiratory infection | 呼吸道感染 | 9 |
| 9 | Inflammatory bowel disease | 炎症性肠病 | 7 |
| 10 | Skin Allergies | 皮肤过敏 | 10 |

原文 URL：
- https://news.nationwide.com/chronic-conditions-dominate-this-years-list-of-most-common-and-expensive-pet-health-problems/
- 上一期：https://news.nationwide.com/chronic-vs-acute-the-most-frequent-diagnoses-and-their-costs/

#### 4.2.2 NAPHIA 北美宠物健康保险协会 · 2025 年 ✅（方法 ◐）
- 原文：*State of the Industry Report 2026 — Highlights*，2026-06-21。
- 第 9 页：报告反映 2025 日历年，估计覆盖美国和加拿大约 99% 的宠物健康险保费，由 Willis Towers Watson 汇编。
- 第 4 页：北美投保宠物 760 万只。第 5 页：美国投保率 4.27%（犬 5.99%，猫 2.29%）。
- 第 28 页 “Most Common Medical Conditions, Cats & Dogs (2025) – North America”。脚注 2 说明**只用会员公司提供的数据**。**排名依据（按理赔数、金额还是动物数）未说明**。

| 位次 | 犬（原文） | 中文 | 猫（原文） | 中文 |
|---|---|---|---|---|
| 1 | GI | 消化道 | GI | 消化道 |
| 2 | Otitis / Ear Infection | 外耳炎/耳道感染 | Dental Disease | 牙病 |
| 3 | Skin Conditions (Infections, Mass, Dermatitis) | 皮肤病（感染、肿物、皮炎） | Urinary Tract Infection | 泌尿道感染 |
| 4 | Anxiety / Behavioral condition / Neuro Issues | 焦虑/行为/神经问题 | Anxiety / Behavioral condition / Neuro Issues | 焦虑/行为/神经问题 |
| 5 | Allergies | 过敏 | Respiratory | 呼吸道 |
| 6 | Growth / Mass | 肿物 | Kidney | 肾病 |
| 7 | Eye and Vision Disorders | 眼与视力 | Otitis / Ear Infection | 外耳炎/耳道感染 |
| 8 | Diarrhea | 腹泻 | Endocrinology (Hyperthyroidism) | 内分泌（甲亢） |
| 9 | Urinary Tract Infection | 泌尿道感染 | Vomiting | 呕吐 |
| 10 | Musculoskeletal | 肌肉骨骼 | Arthritis / Osteoarthritis | 关节炎 |
| 11 | Exam / Wellness | 体检/健康管理（非疾病） | Diabetes | 糖尿病 |
| 12 | Vomiting | 呕吐 | Eye and Vision Disorders | 眼与视力 |

注意：犬的列表同时出现 “GI”“Diarrhea”“Vomiting” 三个层级不同的条目，还混入了非疾病的 “Exam / Wellness”，说明这是各公司分类合并后的结果。宜作为“行业汇总参考”，不宜作为主图。

URL：https://naphia.org/wp-content/uploads/2026/06/NAPHIA_SOI2026_Report_HIGHLIGHTS_26-06-24.pdf

#### 4.2.3 Trupanion · 2000–2024 累计 ✅（累计口径）
- 原文：2024-11-21 新闻稿，标题为 “Lexi” Pushes Trupanion Past $3 Billion。按 2000 年以来**累计理赔次数**排名，依据是超过 1,110 万张兽医发票。
- 犬：① Allergy and allergy-related issues（过敏及相关）② Diarrhea（腹泻）③ Limping（跛行）④ Vomiting（呕吐）⑤ Mass Lesion（肿物）
- 猫：① Renal failure（肾衰竭）② Vomiting ③ Diarrhea ④ Diabetes ⑤ Hyperthyroidism
- 这是二十多年的累计数据，不能代表“最新”，也没有给出理赔次数。**不建议上主图**，可作为补充说明。
- URL：https://vet.trupanion.com/articles/trupanion-over-3-billion-in-paid-claims

#### 4.2.4 Banfield 连锁医院 · 牙科（2023 年病历）✅（定义缺失）
- 原文：2024-02-15 新闻稿 *State of Pet Dental Health*。分析了 Banfield 1,000 多家医院就诊的 300 多万只宠物。
- 原文写道：2023 年在 Banfield 就诊的犬中 **73%**、猫中 **64%** 被诊断出 dental-related issues（牙科相关问题）。
- 地区：中西部最高（犬 76.7%，猫 70.2%），东北部最低（犬 64.7%，猫 55.5%）。
- 新闻稿**没有给出“牙科相关问题”的定义**，也没有方法部分；我没有找到完整的 State of Pet Health 报告（见第 7 节）。
- URL：https://www.banfield.com/about-banfield/newsroom/press-releases/2024/state-of-pet-dental-health

#### 4.2.5 Dog Aging Project · 主人报告的终生患病率 ✅
- Forsyth KK 等，Front Vet Sci 2023;10:1140417。数据来自 Health and Life Experience Survey，2019-12-26 至 2020-12-31 入组的 27,541 只犬（混种 13,923，纯种 13,618）。
- 指标是主人报告“这只犬曾经患过”的终生患病率。主人选“其他”后填写的自由文本被排除。论文没有全体犬合并的列。
- 表 2（混种犬列，按混种患病率排序）：

| 位次 | 原文 | 中文 | 混种犬 % | 纯种犬 % |
|---|---|---|---|---|
| 1 | Dental calculus | 牙结石 | 15.00 | 14.77 |
| 2 | Extracted teeth | 拔过牙 | 13.48 | 5.95 |
| 3 | Dog bite | 被犬咬伤 | 11.94 | 9.58 |
| 4 | Fractured teeth | 牙折 | 7.16 | 5.95 |
| 5 | Seasonal allergies | 季节性过敏 | 7.14 | 6.49 |
| 6 | *Giardia* | 贾第虫 | 6.84 | 7.39 |
| 7 | Osteoarthritis | 骨关节炎 | 6.52 | 6.38 |
| 8 | Ear infection | 耳道感染 | 6.18 | 8.36 |
| 9 | Torn or broken toenail | 指甲撕裂/断裂 | 5.66 | 4.83 |
| 10 | Chocolate ingestion | 误食巧克力 | 5.36 | 4.01 |

- 表 6：主人未报告任何疾病的比例，纯种 22.26%（95% CI 21.57–22.96），混种 20.74%（20.08–21.42），p = 0.002。
- 表 2 中“拔过牙”和“牙折”的纯种犬数都是 n = 810（5.95%），可能是原文笔误，引用时注意。
- URL：https://www.frontiersin.org/journals/veterinary-science/articles/10.3389/fvets.2023.1140417/full

---

### 4.3 北欧 · Agria（瑞典）

#### 4.3.1 Agria Breed Profiles 第 5 版（犬，2016–2021）✅
- 原文：Agria 在 International Dog Health Workshop 2024（赫尔辛基，2024-06-13 至 15）上的报告幻灯片，托管于 DogWellNet。
- 第 6 页：只含在瑞典由 Agria 承保的犬，略多于 67.8 万只个体。第 18 页：全部数据超过 158 万保险年（Year-at-Risk）。
- 第 20 页：全品种总发病率为每万保险年 1,641 只至少有一次理赔就诊。第 21 页：投保犬年龄中位数 5.8 岁。
- 第 12 页 “The 5 most common reasons why our dogs go to the vet (2016-2021)”：

| 位次 | 原文 | 中文 |
|---|---|---|
| 1 | Vomiting and diarrhoea | 呕吐和腹泻 |
| 2 | Locomotor pain symptoms | 运动系统疼痛症状 |
| 3 | Teeth | 牙齿 |
| 4 | Skin tumours | 皮肤肿瘤 |
| 5 | Ear infections | 耳部感染 |

- 第 19 页说明的口径限制：只计入费用超过免赔额且已赔付的就诊；行为问题和预防措施不在保障范围内，所以不会出现在统计里。第 16 页提到部分品种的牙齿和气道问题有除外条款。
- **许可提示**：第 33 页写明 Agria 内部仍在讨论是否适合公开这些统计，“not ready for publication on Dogwellnet.com”。建议只引用前 5 名的文字列表并注明出处；如要做更细的图表，先联系 Agria。
- URL：https://dogwellnet.com/applications/core/interface/file/attachment.php?id=7528&key=e58d627da44ab26cbfab453ca72ebd5f

#### 4.3.2 猫：Hadar 等 2023 ◐（仅摘要；数据较旧）
- Vet Rec 2023;192(12):e2778。Agria 投保猫 2011–2016，超过 160 万猫年（78.5% 为家猫混种），24 个疾病大类。
- 摘要：纯种猫最常见的发病大类是消化、全身、外伤、下泌尿道、皮肤和雌性生殖。摘要里没有给出数值，所以不进表格。
- Agria 另有《Agria Breed Profiles för katt 2017–2022》（2025-03-03 发布），但只有分品种的数据，没有全体猫的汇总排名。

**北欧小结**：没有找到数据年份在 2021 年之后的全病种公开排名。最新的是犬 2016–2021 年的前 5 名。

---

### 4.4 澳大利亚

#### 4.4.1 PetSure · 2025 年理赔 ✅（排名依据未说明）
- 原文：PetSure 知识库两篇文章（2026-06-24 发布），属 Pet Health Monitor 2026。脚注：“Based on 2025 PetSure claims data as at March 2026”。
- 费用指每份保单 12 个月内的理赔金额。**排名依据（按理赔次数还是动物数）和样本量都没有披露**。
- PetSure 为 20 多个合作品牌承保和管理保单。
- PHM 2026 的完整 PDF 超过 10 MB，没能读取（见第 7 节）。

| 位次 | 犬（原文） | 中文 | 猫（原文） | 中文 |
|---|---|---|---|---|
| 1 | Skin allergy and Dermatitis | 皮肤过敏与皮炎 | Gastrointestinal Conditions – vomiting and diarrhoea | 胃肠病（呕吐、腹泻） |
| 2 | Gastrointestinal Conditions – vomiting and diarrhoea | 胃肠病（呕吐、腹泻） | Urinary tract disorder | 泌尿道疾病 |
| 3 | Ear Infection | 耳道感染 | Dental Conditions | 牙病 |
| 4 | Dental Conditions | 牙病 | Skin allergies and dermatitis | 皮肤过敏与皮炎 |
| 5 | Mass Lesions (lumps and bumps) | 肿物 | Fight or bite wounds | 打斗/咬伤 |
| 6 | Musculoskeletal condition – lameness | 肌肉骨骼（跛行） | Behavioural abnormality and therapy | 行为异常与治疗 |
| 7 | Osteoarthritis | 骨关节炎 | Respiratory conditions – coughing sneezing and cat flu | 呼吸道（咳嗽、喷嚏、猫流感） |
| 8 | Wounds from traumatic injuries and fights/bites | 外伤与打斗/咬伤 | Circulatory/heart conditions | 循环/心脏病 |
| 9 | Anal sac disorder | 肛门囊疾病 | Ear Infections | 耳道感染 |
| 10 | Common eye conditions – corneal ulcers, conjunctivitis and dry eyes | 常见眼病（角膜溃疡、结膜炎、干眼） | Osteoarthritis | 骨关节炎 |

分年龄段前 3（同一页面的年龄段表）：

| 年龄段 | 犬 | 猫 |
|---|---|---|
| 1 岁以下 | 消化问题 → 皮肤病 → 耳病 | 消化问题 → 呼吸道与传染病 → 眼病 |
| 1–8 岁 | 皮肤病 → 消化问题 → 耳病 | 消化问题 → 泌尿问题 → 牙病 |
| 8 岁以上 | 皮肤病 → 消化问题 → 关节炎 | 消化问题 → 泌尿问题（含肾病） → 牙病 |

原文质量提示：猫页面的 8 岁以上表格里残留了一行编辑批注 “6 (in case the business does not want to list dental)”。说明这份网页经过商业编辑，引用时只取前 10 总表即可。

URL：
- https://petsure.com.au/knowledge-hub/top-health-conditions-2025-dogs/
- https://petsure.com.au/knowledge-hub/common-cat-health-conditions-2025/
- 总入口：https://petsure.com.au/pet-health-monitor/

#### 4.4.2 VetCompass Australia：没有全病种研究
PubMed 2023–2026 年的 VetCompass Australia 论文都是单品种或单病种，例如：
- 巴哥犬角膜病（Animals 2025，2017 年数据）；
- 骑士查理王小猎犬髌骨脱位（Vet Med Sci 2026）；
- 犬糖尿病安乐死（JSAP 2026，2008–2017 年）；
- 牛头獒寿命（Animals 2024）。

**没有可替代英国研究的全病种患病率排名。**

---

### 4.5 日本

#### 4.5.1 Anicom《家庭どうぶつ白書 2025》✅
- **定义**（第 2 部 p.11 注释）：请求割合 = 获得保险金支付的动物数 ÷ 投保动物数。保单期为 1 年，一年内只要有一次赔付就记为 1。
- **年龄标准化**：投保动物偏年轻，所以先把每个年龄的头数统一标准化为 10,000 头再计算；犬猫取 **0–12 岁**的平均值，四舍五入到 0.1%。
- **队列**：2023-04-01 至 2024-03-31 期间开始的一年期合同，计入期满或因死亡解约的合同。
  - 起保区间写在第 2 部 p.11 图 2-0-1 的注释里。白皮书页面公告，2026-07-03 之前的 PDF 把这个区间误印为“2022-04-01 至 2023-03-31”，已更正。我下载到的分章 PDF 仍是旧注释，日期以公告为准。
  - 请求割合各图的注释只写了头数，没有重复写区间。但异宠的头数在图 2-0-1 和请求割合图中完全一致（如蜜袋鼯 4,651 只），犬猫的请求割合对象则是同一队列中 0–12 岁、性别明确的部分（犬 815,779 → 741,919）。据此判断两者是同一队列。
- **样本量**：犬 741,919 只（公 392,476，母 349,443）；猫 258,436 只（公 137,462，母 120,974）。
- **分类**：按解剖器官分大类。“腫瘍”是从各大类中抽出的肿瘤病名合计，仅作参考，不参与排名。
  - 全身性疾病包括中毒、犬瘟热、FIV/FIP 等传染病、外伤、咬伤、交通事故、中暑、原因不明的精神不振等；
  - 皮肤疾病包括外寄生虫、特应性皮炎、甲周炎和指甲外伤、皮肤肿瘤；
  - 泌尿系统包括慢性肾病、膀胱炎、尿石症；
  - 消化系统包括胃肠炎、消化道异物/误食、原因不明的呕吐腹泻。

**疾病大类请求割合**（参考资料 p.78 表“疾患（大分類単位）別請求割合（どうぶつ種別）”的“全体 0～12歳平均”行，与正文图 2-1-1、2-1-6 一致）

| 大类（原文） | 中文 | 犬 % | 犬位次 | 猫 % | 猫位次 |
|---|---|---|---|---|---|
| 消化器疾患 | 消化系统 | **25.6** | 1 | **14.5** | 1 |
| 皮膚疾患 | 皮肤 | **24.8** | 2 | 8.0 | 3 |
| 耳の疾患 | 耳 | **15.4** | 3 | 2.7 | 7 |
| 全身性の疾患 | 全身性（含中毒、传染病、外伤） | 11.9 | 4 | 7.5 | 4 |
| 筋骨格疾患 | 肌肉骨骼 | 10.5 | 5 | 2.0 | 10 |
| 眼の疾患 | 眼 | 9.9 | 6 | 6.1 | 5 |
| 肝・胆・膵疾患 | 肝胆胰 | 6.1 | 7 | 1.6 | 11 |
| 泌尿器疾患 | 泌尿系统（含肾） | 6.0 | 8 | **11.4** | 2 |
| 歯・口腔疾患 | 牙齿口腔 | 5.7 | 9 | 2.3 | 9 |
| 呼吸器疾患 | 呼吸系统 | 5.0 | 10 | 5.0 | 6 |
| 循環器疾患 | 循环系统 | 4.6 | 11 | 2.5 | 8 |
| 神経疾患 | 神经系统 | 3.4 | 12 | 0.7 | 13–14 |
| 内分泌疾患 | 内分泌 | 2.3 | 13 | 0.9 | 12 |
| 生殖器疾患 | 生殖系统 | 1.7 | 14 | 0.3 | 15 |
| 血液・免疫疾患 | 血液免疫 | 1.2 | 15 | 0.7 | 13–14 |
| 参考. 腫瘍 | （参考）肿瘤 | 6.3 | — | 2.0 | — |

**年龄变化**（同一资料 p.78 犬、p.79 猫的分年龄“全体”行，单位 %）。适合画成年龄曲线：

| 大类 | 犬 0 岁 | 犬 12 岁 | 猫 0 岁 | 猫 12 岁 |
|---|---|---|---|---|
| 消化系统 | 42.9 | 28.1 | 31.8 | 14.5 |
| 皮肤 | 19.0 | 26.8 | 11.4 | 7.8 |
| 循环系统 | 0.4 | 16.1 | 1.8 | 4.0 |
| 肝胆胰 | 2.1 | 15.4 | 1.4 | 3.1 |
| 泌尿系统 | 3.4 | 11.7 | 7.0 | 15.1 |
| 内分泌 | 0.1 | 7.4 | 0.0 | 3.5 |
| 牙齿口腔 | 1.8 | 9.6 | 1.6 | 3.3 |
| （参考）肿瘤 | 1.2 | 13.9 | 0.5 | 5.1 |

URL：
- 白皮书入口：https://www.anicom-page.com/hakusho/
- 第 2 部第 1 章：https://www.anicom-page.com/hakusho/book/pdf/book_202512_2_1.pdf
- 参考资料：https://www.anicom-page.com/hakusho/book/pdf/book_202512_4.pdf

**许可**：官方“データをご利用いただくにあたり”页（https://www.anicom-page.com/hakusho/information/）欢迎用于研究和宣传，提出两点请求：
1. 注明出处，例如『アニコム家庭どうぶつ白書2025』より；
2. 希望在发布前把原稿发给制作团队确认，约需 3 个工作日。联系方式：hakusho@ani-com.com，03-5348-3911。

是否联系对方由用户决定。

#### 4.5.2 第一アイペット损保 · 2025 年伤病排行 ✅（排名依据未说明）
- 原文：2026-06-16 PR TIMES 新闻稿。调查期为 2025-01-01 至 12-31（按支付日），方法是“基于本公司保险金请求数据的抽样调查”。
- 总榜（门诊、住院、手术合计）以图片公布，已逐行转录：

| 位次 | 犬（原文） | 中文 | 猫（原文） | 中文 |
|---|---|---|---|---|
| 1 | 皮膚炎 | 皮炎 | 下痢 | 腹泻 |
| 2 | 異物誤飲 | 误食异物 | 腎臓病 | 肾病 |
| 3 | 腫瘍 | 肿瘤 | 腫瘍 | 肿瘤 |
| 4 | 下痢 | 腹泻 | 異物誤飲 | 误食异物 |
| 5 | 外耳炎 | 外耳炎 | 心臓病 | 心脏病 |
| 6 | 心臓病 | 心脏病 | 膀胱炎 | 膀胱炎 |
| 7 | 歯周病 | 牙周病 | 歯周病 | 牙周病 |
| 8 | かゆみ | 瘙痒 | 皮膚炎 | 皮炎 |
| 9 | 胃腸炎 | 胃肠炎 | 嘔吐 | 呕吐 |
| 10 | 膝蓋骨脱臼 | 髌骨脱位 | 尿石症 | 尿石症 |

- 手术榜：犬猫第 1 都是肿瘤，第 2 都是牙周病。
- 分年龄：犬 0–6 岁第 1 是误食异物，7 岁以上是肿瘤；猫 0 岁是腹泻，1–6 岁是误食异物，7 岁以上是肾病。
- URL：https://prtimes.jp/main/html/rd/p/000000233.000046213.html

**日本两份数据的区别**：Anicom 有分母、有百分比，但只有器官大类；アイペット 是具体伤病，但只有排名。两者可以放在同一张“日本”卡片的两个标签页里，但不能合成一张图。

---

### 4.6 中国

**结论：目前没有可核对的、全国性的、全病种犬猫就诊数据。**

**唯一核对过的大样本数字 ◐**：Zhang K, Laven R, Wang C, Li B, Li M, Yang DA. Retrospective survival analysis of feline lower urinary tract disease in China using insurance data. *Vet J* 2026;317:106673. doi:10.1016/j.tvjl.2026.106673
- 数据来自全国宠物保险，作者含蚂蚁集团人员，时间为 2023-09-24 至 2025-02-25；
- 识别出 8,744 条 FLUTD 理赔，其中 7,121 例为新发；
- **发病风险 5.4%**（CI 5.3–5.5），发病率每千猫年 37.9（95% CI 37.1–38.8）；
- 公猫的风险是母猫的 3 倍以上。
- 以上数字只对照了 PubMed 摘要。ScienceDirect 全文页无法访问（自动化访问被拦截），所以队列规模等细节没有核实。
- PubMed：https://pubmed.ncbi.nlm.nih.gov/42000031/

**行业白皮书**（派读宠物行业大数据平台出品，中国畜牧业协会宠物产业分会、中国兽医协会等指导）：
- 《2025年中国宠物医疗白皮书》售价 249 元，只能在官网或小程序在线阅读，没有 PDF；
- 公开渠道只有发布会摘要和媒体转载，没有样本说明和分母定义；
- 所以全部列入第 7 节“未能核实”，不进表格。

---

## 5. 可比性说明：为什么不能把这些数字放在一起比

### 5.1 五个关键维度

| 维度 | 诊所病历随机样本（VetCompass） | 保险理赔（Nationwide / NAPHIA / PetSure / Agria / Anicom / アイペット） | 主人问卷（DAP） | 连锁/医院病历（Banfield、国内白皮书） |
|---|---|---|---|---|
| 分母 | 当年在参与诊所有记录的全部动物 | Anicom、Agria 是投保动物（或保险年）；其余只给排名，**不给分母** | 参与调查的犬 | 当年到院动物或病例，口径常不清楚 |
| 指标 | 1 年期患病率（以动物计） | 请求割合 / 每万保险年发病 / 按次数或金额排名 | **终生**曾患 | 诊断比例或“病例量占比” |
| 能看到什么 | 兽医记录的所有诊断，包括肥胖、剪指甲、预防性问题 | 只有可赔付且超过免赔额的；一般**不含**预防、行为问题（Agria 明确写出）、既往症、等待期内的病，部分保单限制牙科 | 主人知道并记得的 | 只限该连锁的客户 |
| 人群偏倚 | 去诊所的动物 | 投保动物：偏年轻、主人收入偏高；美国投保率只有犬 5.99%、猫 2.29% | 自愿参加的美国主人 | 连锁客户 |
| 编码 | 兽医记录→研究者人工核实 | 各公司自定的理赔分类，粒度差别很大 | 勾选清单 | 医院系统 |

### 5.2 具体例子（都来自上面核对过的数字）
1. **牙病相差 5–30 倍**：
   - Banfield：2023 年犬 73%、猫 64% 诊断出“牙科相关问题”（任何口腔发现都算，未给定义）；
   - VetCompass：犬牙周病 12.52%，猫 15.2%（病历中记录的诊断）；
   - DAP：混种犬牙结石 15.00%（终生，主人报告）；
   - Anicom：牙齿口腔请求割合犬 5.7%、猫 2.3%（理赔）；
   - NAPHIA 犬列表里干脆没有牙病。

   同一个病，因为定义、人群和保险范围不同，数字可以差一个数量级。
2. **同一项目内也不可比**：VetCompass 2016 年犬“腹泻”患病率 3.81%，2019 年“急性腹泻”发病风险 8.18%。作者认为差异主要来自编码方法。
3. **保险看不到的问题**：肥胖在 VetCompass 犬分组中排第 6、猫分组中排第 2，指甲问题犬排第 7，但在所有保险榜单中都没有出现，因为不在保障范围内。
4. **年龄结构**：猫内分泌病在 Nationwide 排第 6（甲亢）和第 7（糖尿病），在 Anicom 只有 0.9%。Anicom 是 0–12 岁标准化，日本投保猫又偏年轻，12 岁时内分泌也只升到 3.5%。没有年龄调整，就不能比较国家差异。
5. **分类粒度**：Anicom 把“误食异物”归入消化系统，アイペット 把它单列（犬第 2、猫第 4）。NAPHIA 把“GI”和“Diarrhea”“Vomiting”并列。PetSure 把猫的肾病并入“泌尿问题”，Nationwide 则单列“Kidney failure”。
6. **时间窗不同**：VetCompass 是日历年；Anicom 是 2023 年度起保的合同年；Nationwide 和 PetSure 是 2025 日历年理赔；Agria 是 2016–2021 年合并；DAP 是终生；Trupanion 是 2000 年以来累计。

### 5.3 哪些能放在同一张图里

| 可以 | 只能比位次 | 不可以（不能共用数值轴） |
|---|---|---|
| 同一来源、同一指标的犬与猫（Anicom；VetCompass 需注明 2016 和 2019 年份不同，现有对比图已经这样做） | 不同国家、不同保险公司的排名（第 6 节矩阵） | VetCompass 患病率、Anicom 请求割合、Agria 每万保险年、DAP 终生患病率、Banfield 诊断比例、国内病例占比之间的任意两种 |
| 同一来源的不同年龄段（Anicom 年龄曲线；PetSure 年龄段排名） | | Trupanion 累计数据和任何年度数据 |
| 同一来源的不同年份（Nationwide 2024→2025 位次变化） | | |
| DAP 混种与纯种犬 | | |

---

## 6. 跨国位次对照（只比位次，不比数值）

说明：
- 单元格里是该来源中的位次，括号里是原文名称；
- “—”表示**不在该来源公布的前 N 名里**，不代表罕见；
- Agria 只公布前 5，DAP 取混种犬表的前 10（加 1 个第 12 位）；
- VetCompass 用分组诊断位次；Anicom 用 15 个大类的位次。

### 6.1 犬

| 类别 | 英国 VetCompass 2016 | 美国 Nationwide 2025 | 北美 NAPHIA 2025 | 澳 PetSure 2025 | 瑞典 Agria 2016–21 | 日本 Anicom 2025 | 日本 アイペット 2025 | 美国 DAP 2019–20 |
|---|---|---|---|---|---|---|---|---|
| 皮肤/过敏 | 2（Skin disorder） | **1**（Skin Allergies） | 3（Skin conditions）；5（Allergies） | **1**（Skin allergy & dermatitis） | — | 2（皮膚 24.8%） | **1**（皮膚炎）；8（かゆみ） | 5（Seasonal allergies） |
| 耳 | 5（Ear disorder） | 3（Ear infection） | 2（Otitis） | 3（Ear infection） | 5（Ear infections） | 3（耳 15.4%） | 5（外耳炎） | 8（Ear infection） |
| 消化道 | 3（Enteropathy） | 2（Intestinal upset/diarrhea） | **1**（GI）；8 Diarrhea；12 Vomiting | 2（GI） | **1**（Vomiting and diarrhoea） | **1**（消化器 25.6%，含误食异物） | 2（異物誤飲）；4（下痢）；9（胃腸炎） | 6（*Giardia*）；10（Chocolate ingestion） |
| 牙齿/口腔 | **1**（Dental disorder） | 6（Dental disease） | — | 4（Dental） | 3（Teeth） | 9（歯・口腔 5.7%） | 7（歯周病） | **1**（Dental calculus）；2；4 |
| 肌肉骨骼/关节 | 4（Musculoskeletal） | 4（Arthritis） | 10（Musculoskeletal） | 6（Lameness）；7（OA） | 2（Locomotor pain） | 5（筋骨格 10.5%） | 10（膝蓋骨脱臼） | 7（Osteoarthritis） |
| 肿物/肿瘤 | 10（Mass）；11–12（Neoplasia） | — | 6（Growth/Mass） | 5（Mass lesions） | 4（Skin tumours） | （参考）腫瘍 6.3% | 3（腫瘍） | — |
| 外伤/咬伤 | 14（Traumatic injury） | 5（Trauma） | — | 8（Wounds） | — | 计入全身性（第 4，11.9%） | — | 3（Dog bite） |
| 眼 | 8（Ophthalmological） | — | 7（Eye） | 10（Eye） | — | 6（眼 9.9%） | — | — |
| 泌尿 | — | 7（UTI） | 9（UTI） | — | — | 8（泌尿器 6.0%） | — | — |
| 心脏 | —（Heart disease 2.83%，未进前 15） | 8（Heart disease） | — | — | — | 11（循環器 4.6%） | 6（心臓病） | 12（Heart murmur 4.65%） |
| 肝胆胰 | — | 9（Liver disease） | — | — | — | 7（肝胆膵 6.1%） | — | — |
| 神经/行为 | 11–12（Behaviour） | 10（Seizures） | 4（Anxiety/Behavioral/Neuro） | — | — | 12（神経 3.4%） | — | — |
| 肛门囊 | 9（Anal sac） | — | — | 9（Anal sac） | — | — | — | — |
| 肥胖 | 6（Obesity） | — | — | — | — | — | — | — |
| 爪/指甲 | 7（Claw/nail） | — | — | — | — | 计入皮肤 | — | 9（Torn/broken toenail） |

**跨来源一致的结论（犬）**
- 皮肤（过敏）、耳、消化道三类，在**所有 5 份年度保险数据**和英国诊所数据中都进入前 5 或接近前 5。
- 牙病在诊所数据和问卷中排第一，在保险数据中明显靠后或缺席，这和保险保障范围有关。
- 肥胖和指甲问题只在诊所数据中出现。

### 6.2 猫

| 类别 | 英国 VetCompass 2019 | 美国 Nationwide 2025 | 北美 NAPHIA 2025 | 澳 PetSure 2025 | 日本 Anicom 2025 | 日本 アイペット 2025 |
|---|---|---|---|---|---|---|
| 消化道 | 4（Enteropathy） | **1**（Intestinal upset/diarrhea）；9（IBD） | **1**（GI）；9（Vomiting） | **1**（GI） | **1**（消化器 14.5%） | **1**（下痢）；4（異物誤飲）；9（嘔吐） |
| 下泌尿道 | 12（Urinary system） | 2（UTI） | 3（UTI） | 2（Urinary tract disorder，含肾） | 2（泌尿器 11.4%，含肾） | 6（膀胱炎）；10（尿石症） |
| 肾 | 14（Kidney） | 3（Kidney failure） | 6（Kidney） | 并入泌尿 | 并入泌尿 | 2（腎臓病） |
| 牙齿/口腔 | **1**（Dental） | 4（Dental） | 2（Dental） | 3（Dental） | 9（歯・口腔 2.3%） | 7（歯周病） |
| 皮肤/过敏 | 3（Skin） | 10（Skin Allergies） | — | 4（Skin allergies/dermatitis） | 3（皮膚 8.0%） | 8（皮膚炎） |
| 外伤/咬伤/脓肿 | 7（Trauma）；13（Abscess） | — | — | 5（Fight or bite wounds） | 计入全身性（第 4，7.5%） | — |
| 内分泌 | 15（Endocrine） | 6（Overactive thyroid）；7（Diabetes） | 8（Hyperthyroidism）；11（Diabetes） | — | 12（内分泌 0.9%） | — |
| 关节 | 11（Musculoskeletal） | 5（Arthritis） | 10（Arthritis/OA） | 10（OA） | 10（筋骨格 2.0%） | — |
| 呼吸道 | — | 8（Respiratory infection） | 5（Respiratory） | 7（Respiratory，含猫流感） | 6（呼吸器 5.0%） | — |
| 心脏 | 6（Heart disease） | — | — | 8（Circulatory/heart） | 8（循環器 2.5%） | 5（心臓病） |
| 行为/神经 | — | — | 4（Anxiety/Behavioral/Neuro） | 6（Behavioural） | 13–14（神経 0.7%） | — |
| 耳 | — | — | 7（Otitis） | 9（Ear） | 7（耳 2.7%） | — |
| 眼 | 10（Ophthalmological） | — | 12（Eye） | — | 5（眼 6.1%） | — |
| 肥胖/消瘦 | 2（Obesity）；9（Thin/underweight） | — | — | — | — | — |
| 寄生虫 | 5（Parasite infestation） | — | — | — | 外寄生虫计入皮肤 | — |
| 肿瘤 | — | — | — | — | （参考）腫瘍 2.0% | 3（腫瘍） |

**跨来源一致的结论（猫）**
- 消化道在全部 5 份保险数据中排第 1。
- 泌尿系统（含肾）排第 2–3。
- 牙病在英国诊所数据中排第 1，在美国、澳大利亚保险数据中排第 2–4。
- 甲亢和糖尿病只在美国榜单靠前。
- 国内白皮书称下泌尿道综合征居首，但没能核实（见第 7 节）。

---

## 7. 未能核实（不进表格）

| 内容 | 出处线索 | 为什么没收 |
|---|---|---|
| 犬就诊原因：胃肠炎 6.9%、细菌性皮肤病 5.9%、呼吸道感染 5.1%；猫：下泌尿道综合征 10.2%、胃肠炎 7.8%、上呼吸道感染 6.7%（《2026年中国宠物行业白皮书》） | 央视网 2026-01-05 转载发布会摘要：https://business.cctv.com/2026/01/05/ARTIdmv2AWmVeRVodaZYLOvQ260105.shtml | 报告全文付费；“病例量占比”的分母、医院样本数和数据期间都没有公开 |
| 《2025年中国宠物医疗白皮书》：576 万次到院、106 万犬、169 万猫（2023-09 至 2024-08），犬前三为胃肠炎、细菌性皮肤病、呼吸道感染 | 第三方解读（维宠导航网等） | 二手转述；原报告只能付费在线阅读：https://petdata.cn/reportshop_7273839733555200.html |
| 《2023-2024年中国宠物医疗白皮书》：犬就诊原因第一为胃肠炎，约 7.3% | 派读官方解读：https://petdata.cn/infodetail_6815033854411776.html | 是出品方自己的摘要，但没有样本量和分母 |
| 《2023年中国猫科诊疗白皮书》：1800 多家医院，下泌尿道综合征 10.6% | 第三方转述 | 原文未获取 |
| 2022 年白皮书约 3 万病例，犬前三为消化、皮肤、呼吸 | 第三方转述 | 原文未获取 |
| Zhang 2026（Vet J）队列规模（“176,293 条记录、162,755 只猫、31 个省”） | 检索摘要片段 | 全文页无法访问，没能核对 |
| Banfield 完整的 State of Pet Health 报告（2024 年之后） | — | 只找到新闻稿，没找到报告本体 |
| PetSure PHM 2026 完整 PDF（样本量、排名方法） | https://petsure.com.au/wp-content/uploads/2024/07/PHM-2026_Digital.pdf | 文件超过 10 MB，没能读取，只核对了网页版 |
| NAPHIA、PetSure、アイペット 的排名依据（次数、金额还是动物数） | — | 原文没有说明 |
| Agria 猫 2017–2022 的全体猫排名 | Agria 官网分品种页面 | 只有分品种数据 |
| SAVSNET（英国利物浦大学）按主要就诊原因的就诊占比（2023–2025） | — | 没找到近年的公开报告 |
| Trupanion 各病的理赔次数 | — | 原文只给排名和金额 |

---

## 8. 建议的数据页结构

### 8.1 页面骨架（自上而下）

1. **页头**：标题改为“犬猫常见病 · 全球数据”。导语用三句话说清：
   - 不同国家、不同人群、不同口径，只能各自解读；
   - 英国 VetCompass 是唯一有随机抽样和置信区间的全病种研究，犬的最新数据仍是 2016 年样本；
   - 保险数据更新、覆盖更多国家，但看不到肥胖、预防和部分牙科问题。
2. **KPI 条**：保留英国样本量。可加：
   - “VetCompass 2019 年覆盖 2,250,417 只犬、1,255,130 只猫”；
   - “本页收录 7 个国家/地区、11 个来源”（数以最终接入为准）。
3. **§ I 方法学锚点 · 英国 VetCompass**：保留现有精确/分组诊断图（带 CI）。新增一张小卡“2019 年单病种更新”，放 4.1.2 的四个数字（带 CI 的点估计）。卡片注明“犬全病种最新仍为 2016 年样本”。
4. **§ II 各国来源卡片**（核心改动，按国家分卡片）。所有卡片头部统一显示：
   - 国家/地区和来源名；
   - **数据年份**（不是发表年份）；
   - 人群类型徽标：`诊所病历` / `保险理赔` / `主人问卷` / `医院病例`；
   - 样本量（没有就写“未披露”）；
   - 一句话指标定义；
   - “已核对”标记和许可。

   各卡片：
   - **日本**（两个标签页）：
     - Anicom：犬猫 15 个大类请求割合横向条形图。同源同指标，犬猫可以并排或同图双色。可选第二张：年龄曲线（消化、皮肤、耳、循环、泌尿、肿瘤 6 条线，犬猫切换）。
     - アイペット：前 10 位次列表。
   - **美国**（三个标签页）：
     - Nationwide 前 10 位次列表，附“2024→2025”位次变化箭头；
     - DAP 混种与纯种终生患病率并列条形图；
     - Banfield 牙科 KPI（73% / 64%），配“为什么和英国的 12.5% 差这么多”的说明。这张卡本身就是很好的口径教学材料。
   - **北美行业汇总**：NAPHIA 前 12，放在美国卡片的折叠区，注明排名方法未披露。Trupanion 只写一句“累计 2000–2024 前 5”，或者不展示。
   - **澳大利亚**：PetSure 前 10，加年龄段前 3（<1 岁 / 1–8 岁 / 8+ 岁）。
   - **瑞典**：Agria 前 5 文字卡，标注数据为 2016–2021 年，并注明 Agria 对公开发布有保留。
   - **中国**：现状卡：
     - 写明“暂无可核对的全国性全病种数据”；
     - 展示唯一核对过的数字：保险数据中猫 FLUTD 发病风险 5.4%（Zhang 2026）；
     - 白皮书数字建议**只写文字说明并加“未核对”灰标，不画图**，或者先不展示。
5. **§ III 跨国位次对照**：把第 6 节的矩阵做成热力表。
   - 行是系统类别，列是来源；
   - 单元格颜色按位次深浅：1–3 深，4–6 中，7–10 浅，未列入留白；
   - 悬停显示原文病名；
   - 犬猫用现有 `seg` 按钮切换；
   - 表头固定写“只比较位次，不比较数值；空白≠罕见”。
6. **§ IV 口径说明**（可折叠）：用 5.2 的牙病和腹泻两个例子，加 5.3 的“哪些能同图”表。
7. **§ V 生命体征**：保持不变。
8. **数据来源**：列出所有新增来源（见第 9 节）。

### 8.2 给 `content/epi/` 的数据形状建议（供主会话参考）
现有 `precise` / `grouped` 行格式是 `[中文名, 英文原名, 患病率%, CI下限, 上限, 关联疾病id]`，只适合有 CI 的患病率。建议新增三种：

```yaml
# 有分母、有百分比、没有 CI（Anicom、DAP）
kind: rate
metric: claim_rate        # 或 lifetime_prevalence
metricDef: 获得保险金支付的动物数 ÷ 投保动物数，0–12 岁年龄标准化
rows:
  - [ 消化系统, 消化器疾患, 25.6, acuteGE ]

# 只有排名（Nationwide、NAPHIA、PetSure、アイペット、Agria）
kind: ranked
metric: claim_rank
rankBasis: 未说明         # 原文写明时填写，例如 按理赔次数
rows:
  - [ 1, 皮肤过敏, Skin Allergies, atopicDermatitis, 1 ]   # 最后一列：上年位次，可省略

# 单个指标（VetCompass 2019 更新、Banfield）
kind: single
rows:
  - [ 急性腹泻 1 年发病风险, dog, 8.18, 7.83, 8.55, acuteGE ]
```

每个数据集的头部建议包含：`id, source, country, species, period, population（clinic | insurance | survey | hospital）, n, metric, metricDef, verified, verifiedAt（表号/页码）`。

### 8.3 原文病名 → 站内疾病 id 对照（只映射已有条目）

| 原文（各来源） | 建议中文 | 关联 id | 备注 |
|---|---|---|---|
| Skin allergies / Skin allergy and dermatitis / Allergies / 皮膚炎 / Seasonal allergies | 皮肤过敏/皮炎 | `atopicDermatitis` | 保险类别多为“过敏性皮肤病”的统称 |
| Ear infection / Otitis / 外耳炎 / Ear infections | 外耳炎 | `otitisExterna` | |
| Intestinal upset/diarrhea / GI / Gastroenteritis / 胃腸炎 / 下痢 / Vomiting and diarrhoea | 胃肠炎/腹泻 | `acuteGE` | |
| 異物誤飲 | 消化道异物 | `gifb` | |
| Dental disease / Dental conditions / 歯周病 / Teeth / Dental calculus | 牙病/牙周病 | `periodontal` | |
| Arthritis / Osteoarthritis | 骨关节炎 | `osteoarthritis` | |
| 膝蓋骨脱臼 | 髌骨脱位 | `mpl` | |
| Heart disease（犬）/ Valvular heart disease | 心脏病（犬） | `mmvd` | 2024 年原名就是瓣膜病 |
| 心臓病（猫）/ Circulatory/heart（猫） | 心脏病（猫） | `hcm` | 类别更宽，建议在悬停提示里说明 |
| Kidney failure / Kidney / 腎臓病 | 肾病 | `ckd` | |
| Urinary tract infection / disorder（猫）/ 膀胱炎 | 下泌尿道疾病 | `fic` | 保险类别常把 FIC、尿石、尿路感染混在一起，建议提示 |
| 尿石症 | 尿石症 | `urolithiasis` | |
| Overactive thyroid / Hyperthyroidism | 甲亢 | `hyperthyroidism` | |
| Diabetes | 糖尿病 | `diabetes` | |
| Seizures | 癫痫发作 | `epilepsy` | |
| Respiratory infection / cat flu（猫） | 猫上呼吸道感染 | `furtd` | |
| Anal sac disorder | 肛门囊疾病 | `analSac` | |
| Liver disease、IBD、Trauma、Mass、Eye、Behaviour、UTI（犬） | — | `null` | 站内暂无对应条目；扩充疾病库后可补 |

### 8.4 其他建议
- **不展示费用**：Nationwide 和 PetSure 都有费用，但美元、澳元的保险理赔额对国内实习兽医参考价值很低，而且容易被误读成诊疗价格。
- **标注“数据年份”和“发表年份”两个时间**：避免用户再把“2021 年发表的 2016 年数据”当成过时，或者把“2026 年发布的累计数据”当成最新。
- **新来源的 tier**：现有 tier C 是“同行评议的流行病学研究”。保险公司报告不是同行评议，有两种做法：
  1. 暂时放在 C，并在 note 里写明“行业报告，非同行评议”（第 9 节按这种写）；
  2. 新增一个 tier（例如“E · 行业数据”），需要改页面的 tier 说明。

  请主会话决定。

---

## 9. 建议新增到 `content/sources.yaml` 的条目

（字段沿用现有格式；有 DOI 的按现有条目惯例加 `doi`。现有的 `vc_dog`、`vc_cat` 保持不变。）

```yaml
  - id: vc_diarrhoea19
    tier: C
    verified: true
    title: Epidemiology and clinical management of acute diarrhoea in dogs under primary veterinary care in the UK
    who: O'Neill DG, Prisk LJ, Brodbelt DC, Church DB, Allerton F
    year: 2025
    journal: PLoS ONE 20(6):e0324203
    doi: 10.1371/journal.pone.0324203
    url: https://pmc.ncbi.nlm.nih.gov/articles/PMC12156985/
    note: VetCompass，2019 年英国 2,250,417 只在诊犬；急性腹泻 1 年发病风险 8.18%（95% CI 7.83–8.55）（CC BY 4.0）
  - id: vc_nail19
    tier: C
    verified: true
    title: Epidemiology and clinical management of nail clipping in dogs under UK primary veterinary care
    who: Ahmed LA, Somarriba M, Brodbelt DC, Church DB, O'Neill DG
    year: 2025
    journal: Journal of Small Animal Practice 66(12):925–933
    doi: 10.1111/jsap.70002
    url: https://pmc.ncbi.nlm.nih.gov/articles/PMC12686259/
    note: VetCompass，2019 年 1,224 家诊所；全年至少剪一次指甲的比例 5.64%（95% CI 5.43–5.86）（CC BY 4.0）
  - id: vc_catdm19
    tier: C
    verified: true
    title: Frequency, risk factors, and mortality for diabetes mellitus in cats under primary veterinary care in the United Kingdom in 2019
    who: Waite O, Gostelow R, Wright E, Jepson RE, Brodbelt DC, O'Neill DG
    year: 2025
    journal: Journal of Veterinary Internal Medicine 39(4):e70161
    doi: 10.1111/jvim.70161
    url: https://pmc.ncbi.nlm.nih.gov/articles/PMC12171992/
    note: VetCompass，2019 年 1,255,130 只在诊猫（论文标题误作 1,225,130）；患病率 0.39%（0.37–0.42），发病风险 0.14%（0.13–0.16）（CC BY 4.0）
  - id: dap_ormc
    tier: C
    verified: true
    title: Lifetime prevalence of owner-reported medical conditions in the 25 most common dog breeds in the Dog Aging Project pack
    who: Forsyth KK, McCoy BM, Schmid SM, Promislow DEL, Snyder-Mackler N, DAP Consortium, Creevy KE
    year: 2023
    journal: Frontiers in Veterinary Science 10:1140417
    doi: 10.3389/fvets.2023.1140417
    url: https://www.frontiersin.org/journals/veterinary-science/articles/10.3389/fvets.2023.1140417/full
    note: 美国 Dog Aging Project 主人问卷，2019-12 至 2020-12 入组 27,541 只犬；主人报告的终生患病率（CC BY 4.0）
  - id: nationwide26
    tier: C
    verified: true
    title: Chronic conditions dominate this year's list of most common and expensive pet health problems
    who: Nationwide Mutual Insurance Company
    year: 2026
    url: https://news.nationwide.com/chronic-conditions-dominate-this-years-list-of-most-common-and-expensive-pet-health-problems/
    note: 美国宠物保险，2025 年超过 330 万条犬猫理赔、超过 100 万只投保宠物；只公布前 10 排名，无比例；行业新闻稿，非同行评议
  - id: naphia26
    tier: C
    verified: true
    title: State of the Industry Report 2026 — Highlights
    who: North American Pet Health Insurance Association (NAPHIA)
    year: 2026
    url: https://naphia.org/wp-content/uploads/2026/06/NAPHIA_SOI2026_Report_HIGHLIGHTS_26-06-24.pdf
    note: 美国与加拿大 2025 日历年，会员公司理赔数据；第 28 页 Most Common Medical Conditions；排名依据未说明；行业报告，非同行评议
  - id: trupanion24
    tier: C
    verified: true
    title: "“Lexi” Pushes Trupanion Past $3 Billion, Helping over 2.4 Million Pets and Counting"
    who: Trupanion, Inc.
    year: 2024
    url: https://vet.trupanion.com/articles/trupanion-over-3-billion-in-paid-claims
    note: 2000 年以来累计理赔次数前 5（超过 1,110 万张发票）；累计口径，不宜与年度数据并列；行业新闻稿
  - id: banfield_dental24
    tier: C
    verified: true
    title: "State of Pet Dental Health: Significant Majority of U.S. Dogs and Cats Have Oral Health Issues"
    who: Banfield Pet Hospital
    year: 2024
    url: https://www.banfield.com/about-banfield/newsroom/press-releases/2024/state-of-pet-dental-health
    note: 美国 Banfield 连锁 1,000 多家医院、300 多万只宠物；2023 年就诊犬 73%、猫 64% 诊断出牙科相关问题；原文未给出定义；行业新闻稿
  - id: petsure26
    tier: C
    verified: true
    title: Top Dog / Top Cat Health Conditions of 2025（Pet Health Monitor 2026）
    who: PetSure (Australia) Pty Ltd
    year: 2026
    url: https://petsure.com.au/pet-health-monitor/
    note: 澳大利亚 2025 年 PetSure 理赔数据（截至 2026-03）；犬猫各前 10 及分年龄段排名；样本量与排名依据未披露；行业报告，非同行评议
  - id: agria_abp5
    tier: C
    verified: true
    title: Agria Breed Profiles, version 5, 2016–2021
    who: Forsberg A, Agria Djurförsäkring
    year: 2024
    url: https://dogwellnet.com/applications/core/interface/file/attachment.php?id=7528&key=e58d627da44ab26cbfab453ca72ebd5f
    note: 瑞典 Agria 投保犬 2016–2021（约 67.8 万只、158 万保险年）；IDHW 2024 赫尔辛基报告第 12 页列出前 5 位就诊原因；Agria 对公开发布仍有保留，仅引用文字列表
  - id: agria_cats
    tier: C
    verified: false
    title: "Morbidity of insured Swedish cats between 2011 and 2016: Comparing disease risk in domestic crosses and purebreds"
    who: Hadar BN, Bonnett BN, Poljak Z, Bernardo TM
    year: 2023
    journal: Veterinary Record 192(12):e2778
    doi: 10.1002/vetr.2778
    note: Agria 投保猫 2011–2016，超过 160 万猫年；仅核对了摘要（CC BY-NC）
  - id: anicom25
    tier: C
    verified: true
    title: アニコム 家庭どうぶつ白書 2025
    who: アニコム ホールディングス株式会社
    year: 2025
    url: https://www.anicom-page.com/hakusho/
    note: 日本 Anicom 保险，2023 年度起保的一年期合同，犬 741,919、猫 258,436 只；疾病大类“请求割合”（0–12 岁年龄标准化），见参考资料 p.78–79；引用须注明『アニコム家庭どうぶつ白書2025』より，官方希望发布前送审
  - id: ipet26
    tier: C
    verified: true
    title: 保険金請求が多いペットの傷病ランキング2026
    who: 第一アイペット損害保険株式会社
    year: 2026
    url: https://prtimes.jp/main/html/rd/p/000000233.000046213.html
    note: 日本 2025 年 1–12 月理赔（按支付日）抽样统计；犬猫各前 10 位伤病，只有排名；行业新闻稿
  - id: cn_flutd_ins
    tier: C
    verified: true
    title: Retrospective survival analysis of feline lower urinary tract disease in China using insurance data
    who: Zhang K, Laven R, Wang C, Li B, Li M, Yang DA
    year: 2026
    journal: The Veterinary Journal 317:106673
    doi: 10.1016/j.tvjl.2026.106673
    url: https://pubmed.ncbi.nlm.nih.gov/42000031/
    note: 中国全国宠物保险数据（2023-09-24 至 2025-02-25）；FLUTD 发病风险 5.4%（CI 5.3–5.5），每千猫年 37.9；数字取自摘要，全文未获取
  - id: paidu_wp26
    tier: D
    verified: false
    title: 《2026年中国宠物行业白皮书（消费报告）》
    who: 派读宠物行业大数据平台（全国伴侣动物（宠物）标准化技术委员会、中国畜牧业协会宠物产业分会、中国兽医协会指导）
    year: 2026
    url: https://business.cctv.com/2026/01/05/ARTIdmv2AWmVeRVodaZYLOvQ260105.shtml
    note: 仅见央视网转载的发布会摘要；报告全文付费，样本与口径未核对，不用于图表
```

---

## 10. 许可小结

| 类型 | 来源 | 网站上能做什么 |
|---|---|---|
| CC BY 4.0 | VetCompass 犬 2021 及 2019 年三篇单病种、DAP；Zhang 2026（据 Europe PMC 元数据，出版社页面未能核实） | 可以引用、可以重绘图表，注明作者和出处 |
| CC BY-NC 4.0 | VetCompass 猫 2023、Hadar 2023 | 非商业使用可以，需注明出处。本站若有任何商业化计划需要重新评估 |
| 公司新闻稿/行业报告，无开放许可 | Nationwide、NAPHIA（© NAPHIA）、PetSure、アイペット、Banfield、Trupanion | 引用排名和少量数字，注明出处并链接原文，用本站自己绘制的图；**不要转载原图片或幻灯片** |
| 有明确使用条款 | Anicom | 官方欢迎引用，要求注明出处，并希望发布前送审（是否联系由用户决定） |
| 发布方有保留 | Agria Breed Profiles | 只引用前 5 名的文字列表并注明出处；做详细图表前先联系 Agria |
| 付费报告 | 派读白皮书 | 不建议转载数字（未核实，也有版权问题） |

（以上是根据各原文页面的版权声明作出的实务判断，不是法律意见。）

---

## 11. 后续可做（本次没做）
- 是否按 Anicom 的请求把页面原稿发给对方确认，需要用户决定。
- 中国数据：购买派读报告核对口径，或检索中国农业大学、南京农业大学等单位基于医院病历的同行评议研究。目前只找到单病种和单医院的小样本研究。
- 读取 PetSure PHM 2026 完整 PDF（需要本地下载，超过 10 MB），确认样本量和排名方法。
- 查找 SAVSNET（英国）近年按就诊原因统计的占比，作为英国的“就诊原因”补充。
- 关注 VetCompass 是否发表 2019 年或 2022 年样本的全病种犬研究。目前同一批 2019 年数据已用于多篇单病种和单品种论文，全病种更新可能会出现。

---

## 结论摘要

英国 VetCompass 至今没有比 2016 年样本更新的全病种犬研究，但它仍是唯一采用随机抽样、给出置信区间的全病种数据，应保留为方法学锚点，并补上 2019 年的单病种更新。2025 年美国、澳大利亚、日本的保险理赔数据和 2016–2021 年的瑞典数据，在位次上高度一致：犬是皮肤（过敏）、耳、消化道三类居前，猫是消化道第一、泌尿系统（含肾）第二、牙病紧随其后。这些来源的人群、指标和分母各不相同，只能并排展示或比较位次，绝不能放在同一数值轴上；牙病在不同来源中从 2.3% 到 73% 不等，就是口径差异最直观的例子。建议数据页改为“英国锚点 + 各国来源卡片 + 跨国位次热力表 + 口径说明”的结构。中国目前没有可核对的全国性全病种数据，白皮书数字应标注“未核对”且不画图，只有保险数据中猫 FLUTD 发病风险 5.4% 一个数字可以使用。
