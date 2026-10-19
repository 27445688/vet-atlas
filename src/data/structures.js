// 解剖结构知识条目。id 与 3D 模型中的结构一一对应。
// 内容依据所列来源改写整理（未照搬原文），状态均为“待执业兽医审核”。
import { STRUCTURES2 } from './structures2.js';
import { DISEASES } from './diseases.js';
const S = (o) => o;

export const STRUCTURES = {
  // ───────── 体被与感觉器官 ─────────
  skin: S({
    name: '皮肤与被毛', latin: 'Integumentum commune', en: 'Skin & coat', sys: 'integument',
    summary: '皮肤是体表面积最大的器官，由表皮、真皮和皮下组织构成，负责屏障防护、体温调节和感觉。犬猫皮肤合成维生素 D 的能力很弱，主要依赖日粮供给。',
    dog: '皮肤病是犬初级诊疗最常见的就诊原因之一：VetCompass 2016 年数据中，犬“皮肤疾病”分组患病率为 12.58%。',
    cat: '猫的皮肤病常表现为几种固定的反应模式：粟粒状皮炎、嗜酸性肉芽肿复合征、自损性对称脱毛（多为过度舔毛）。',
    clinical: [
      '皮肤科基础检查：被毛梳检（找跳蚤/跳蚤粪便）、皮肤刮片、胶带粘贴细胞学，必要时做伍德灯检查和真菌培养。',
      '皮下注射常选颈背部和肩胛间区的松弛皮肤。',
      '猫注射部位肉瘤（FISS）：现行指南建议避免在肩胛间区注射疫苗，宜选四肢远端或尾部，以便必要时完整切除。',
    ],
    diseases: ['atopicDermatitis', 'fleaAllergy', 'mammaryTumor'], sources: ['dyce', 'vc_dog', 'msd'],
  }),
  eye: S({
    name: '眼球', latin: 'Bulbus oculi', en: 'Eye', sys: 'sensory',
    summary: '犬猫眼球结构与人相似，但有第三眼睑（瞬膜）及其腺体；视网膜后方有反光的照膜（tapetum lucidum），弱光视觉较好。',
    dog: '短头品种眼球突出、眼睑闭合不全，易发暴露性角膜炎和角膜溃疡；年轻犬可见第三眼睑腺脱出（俗称“樱桃眼”）。',
    cat: '猫眼球相对头部更大，瞳孔呈竖向裂隙状；猫疱疹病毒 1 型（FHV-1）是猫结膜炎和角膜炎最常见的病因之一。',
    clinical: [
      '眼科检查顺序：威胁反射与瞳孔对光反射 → Schirmer 泪液试验（必须在滴任何药之前做）→ 荧光素染色 → 眼压测量（犬猫正常约 10–25 mmHg）。',
      '角膜溃疡禁用含皮质类固醇的滴眼液。',
    ],
    diseases: ['cornealUlcer', 'furtd'], sources: ['dyce', 'msd'],
  }),
  earCanal: S({
    name: '外耳道', latin: 'Meatus acusticus externus', en: 'External ear canal', sys: 'sensory',
    summary: '外耳道由先向下的垂直段和转向内侧的水平段组成，呈 “L” 形，止于鼓膜。管壁由耳廓软骨和环状软骨支撑，内衬含腺体的皮肤。',
    dog: '耳廓下垂、耳道多毛或狭窄（如沙皮犬）以及常游泳的犬更易患外耳炎。VetCompass 2016 年数据中，外耳炎在犬精确诊断里排第 2 位（7.30%）。',
    cat: '猫外耳炎常与耳螨（Otodectes cynotis）有关；年轻猫的单侧慢性耳病要考虑中耳/鼻咽部炎性息肉。',
    clinical: [
      '用检耳镜检查时，把耳廓向外上方牵拉，以拉直垂直段。',
      '每一例外耳炎都应做耳道分泌物细胞学检查，据此选择外用药物。',
      '鼓膜是否完整未明确前，避免使用有耳毒性的药物或洗耳液。',
    ],
    diseases: ['otitisExterna'], sources: ['millers', 'vc_dog', 'msd'],
  }),

  // ───────── 骨骼 ─────────
  skull: S({
    name: '颅骨', latin: 'Cranium', en: 'Skull', sys: 'skeletal',
    summary: '颅骨保护脑并构成面部骨架。按颅型可分为长头型、中头型和短头型，颅型直接影响气道、牙齿和眼的结构。',
    dog: '犬的颅型差异极大：灵缇为长头型，比格为中头型，巴哥和法国斗牛犬为短头型。短头品种常伴上呼吸道结构异常，即短头气道阻塞综合征（BOAS）。',
    cat: '多数猫为中头型；波斯猫、异国短毛猫等短头型猫易出现溢泪、上呼吸道问题和牙齿拥挤。',
    clinical: [
      '头部外伤需评估意识状态、瞳孔大小与对光反射以及脑神经功能。',
      '短头动物麻醉：充分预给氧，快速诱导并插管，拔管延迟到完全清醒。',
    ],
    diseases: ['boas'], sources: ['millers', 'dyce'],
  }),
  mandible: S({
    name: '下颌骨', latin: 'Mandibula', en: 'Mandible', sys: 'skeletal',
    summary: '左右下颌骨在前端以下颌联合相连，承载下颌牙列，并经颞下颌关节与颅骨相接。',
    dog: '犬的下颌联合为纤维性连接，终身不完全骨化。小型犬重度牙周病造成骨吸收后，可发生下颌骨病理性骨折。',
    cat: '下颌联合分离是猫高处坠落（“高楼综合征”）的典型损伤之一。',
    clinical: ['下颌淋巴结位于下颌角腹侧，是体检必须触诊的浅表淋巴结之一，注意不要与唾液腺混淆。'],
    diseases: ['periodontal'], sources: ['millers', 'dyce'],
  }),
  teeth: S({
    name: '牙齿', latin: 'Dentes', en: 'Teeth', sys: 'digestive',
    summary: '犬猫为异形齿、二出齿。恒齿式：犬 2×(I3/3 C1/1 P4/4 M2/3) = 42 颗；猫 2×(I3/3 C1/1 P3/2 M1/1) = 30 颗。临床常用改良 Triadan 系统编号。',
    dog: '乳齿 28 颗。裂齿（上颌第 4 前臼齿与下颌第 1 臼齿）是最大的颊齿；上颌第 4 前臼齿根尖周脓肿可表现为眼下方肿胀或破溃流脓。',
    cat: '乳齿 26 颗。猫常见牙吸收和慢性龈口炎；牙周病在 VetCompass 2019 年数据中是猫最常见的精确诊断（15.2%）。',
    clinical: [
      '牙周病须在全身麻醉下做全面口腔评估与治疗（COHAT），包括逐牙探诊和口内 X 线片。',
      '不推荐无麻醉洁牙：无法清理龈下菌斑，也无法评估牙周附着丧失。',
      '恒齿萌出后仍滞留的乳齿应及时拔除。',
    ],
    diseases: ['periodontal'], sources: ['wsava_dental', 'vc_dog', 'vc_cat', 'millers'],
  }),
  cervical: S({
    name: '颈椎', latin: 'Vertebrae cervicales', en: 'Cervical vertebrae', sys: 'skeletal',
    summary: '犬猫均有 7 枚颈椎。第 1 颈椎（寰椎）有宽大的寰椎翼；第 2 颈椎（枢椎）有齿突和高耸的棘突。',
    dog: '玩具犬易患寰枢椎不稳；大型犬可见颈椎脊髓病（Wobbler 综合征）；颈段椎间盘突出以 C2–C3 最常见。',
    cat: '猫颈椎疾病少见。长期大量喂食动物肝脏导致的维生素 A 过多症，可引起颈椎和前肢关节周围骨赘。',
    clinical: ['颈部疼痛的犬常低头、不愿抬头或转头。', '颈部病变的动物应改用胸背带，避免牵拉项圈。'],
    diseases: ['ivdd'], sources: ['millers', 'dyce'],
  }),
  thoracic: S({
    name: '胸椎', latin: 'Vertebrae thoracicae', en: 'Thoracic vertebrae', sys: 'skeletal',
    summary: '犬猫均有 13 枚胸椎，各与一对肋骨相连。前段胸椎棘突高大，构成鬐甲。',
    dog: '犬第 11 胸椎为直立椎：其前方的棘突向后倾，其后方的棘突向前倾，是 X 线定位的标志。胸腰段（T3–L3）是椎间盘突出最常见的区域，T12–L2 尤其多见。',
    cat: '猫胸腰椎柔韧性大，胸腰段椎间盘疾病远少于犬。',
    clinical: ['椎骨心脏评分（VHS）以 T4 前缘为起点，用胸椎椎体长度来衡量心影大小。'],
    diseases: ['ivdd'], sources: ['millers', 'acvim_ivde'],
  }),
  lumbar: S({
    name: '腰椎', latin: 'Vertebrae lumbales', en: 'Lumbar vertebrae', sys: 'skeletal',
    summary: '犬猫均有 7 枚腰椎，横突长而扁，向前外下方伸出，为腰部肌肉提供附着。',
    dog: '腰荐部（L7–S1）退行性狭窄可引起马尾综合征，多见于中大型工作犬（如德国牧羊犬）。',
    cat: '猫腰椎相对更长，脊柱非常柔韧，是其出色跳跃和空中翻正能力的基础。',
    clinical: ['X 线评估肾脏大小常以第 2 腰椎椎体长度为参照：犬肾长约为其 2.5–3.5 倍，猫约为 2.0–3.0 倍。'],
    diseases: ['ivdd', 'ckd'], sources: ['millers', 'dyce'],
  }),
  sacrum: S({
    name: '荐骨', latin: 'Os sacrum', en: 'Sacrum', sys: 'skeletal',
    summary: '由 3 枚荐椎融合而成，两侧与髂骨形成荐髂关节，把后肢的推力传递给脊柱。',
    dog: '车祸伤中常见荐髂关节脱位。',
    cat: '猫的“拉尾伤”可造成荐尾部骨折或脱位，伤及马尾神经，导致尾巴瘫软、排尿和排便障碍。',
    clinical: ['骨盆或荐部外伤后，要评估排尿功能、会阴反射和肛门张力。'],
    diseases: [], sources: ['dyce', 'msd'],
  }),
  caudal: S({
    name: '尾椎', latin: 'Vertebrae caudales', en: 'Caudal vertebrae', sys: 'skeletal',
    summary: '尾椎数目个体差异大，犬约 20–23 枚，猫通常 20 枚左右。前几枚尾椎有小的椎弓和突起，越往后越简化为短柱状。',
    dog: '许多国家和地区已限制或禁止以美容为目的的断尾。',
    cat: '曼岛猫的无尾基因与脊柱裂、荐尾部发育不全有关（曼岛猫综合征）。',
    clinical: ['尾根背侧是跳蚤叮咬和跳蚤过敏性皮炎的好发部位。', '尾部也是猫疫苗推荐的接种部位之一。'],
    diseases: ['fleaAllergy'], sources: ['millers', 'dyce'],
  }),
  ribs: S({
    name: '肋骨与肋软骨', latin: 'Costae', en: 'Ribs', sys: 'skeletal',
    summary: '犬猫均有 13 对肋骨：前 9 对为真肋，经肋软骨直接连接胸骨；第 10–12 对为假肋，肋软骨依次相连形成肋弓；第 13 对通常为浮肋。',
    dog: '深胸犬（大丹犬、德国牧羊犬）胸廓窄而深；斗牛犬等为桶状胸。胸型会影响心肺复苏时的按压位置。',
    cat: '猫的胸廓顺应性好，触诊胸廓的可压缩性有助于发现前纵隔肿物。',
    clinical: [
      '胸腔穿刺一般在第 7–9 肋间进针，贴肋骨前缘，避开沿肋骨后缘走行的肋间血管和神经。',
      '肋骨骨折要警惕气胸和连枷胸。',
    ],
    diseases: ['hcm'], sources: ['millers', 'recover'],
  }),
  sternum: S({
    name: '胸骨', latin: 'Sternum', en: 'Sternum', sys: 'skeletal',
    summary: '由 8 节胸骨节组成，前端为胸骨柄，后端为剑突和剑状软骨。',
    dog: '漏斗胸等胸骨畸形偶见于幼犬。',
    cat: '猫也偶见漏斗胸，严重时影响心肺功能。',
    clinical: ['心肺复苏（RECOVER）：多数中大型犬侧卧按压胸廓最宽处；桶状胸犬可仰卧按压胸骨；猫和小型犬在心脏正上方按压。'],
    diseases: [], sources: ['recover', 'dyce'],
  }),
  scapula: S({
    name: '肩胛骨', latin: 'Scapula', en: 'Scapula', sys: 'skeletal',
    summary: '三角形扁骨，外侧有肩胛冈，冈的末端为肩峰。肩胛骨不通过骨关节、而是靠肌肉附着在躯干上（肌性连接）。',
    dog: '犬没有功能性锁骨，前肢与躯干完全靠肌肉连接。',
    cat: '猫肩部活动范围很大，使其能钻过狭窄空间和攀爬。',
    clinical: ['肩胛骨前方可触及颈浅淋巴结（肩前淋巴结）。'],
    diseases: [], sources: ['millers', 'dyce'],
  }),
  clavicle: S({
    name: '锁骨（猫）', latin: 'Clavicula', en: 'Clavicle', sys: 'skeletal', only: 'cat',
    summary: '猫保留一枚细小的锁骨，埋在臂头肌内，不与其他骨形成关节。犬的锁骨已退化，常为结缔组织中的小骨片或完全缺失。',
    dog: '犬通常没有可见的锁骨。',
    cat: '猫的 X 线片上，肩关节前方的细小线状骨影是正常锁骨，不要误判为骨折或异物。',
    clinical: ['阅片时注意区分正常锁骨与异常结构。'],
    diseases: [], sources: ['dyce'],
  }),
  humerus: S({
    name: '肱骨', latin: 'Humerus', en: 'Humerus', sys: 'skeletal',
    summary: '前肢最大的长骨。近端的肱骨头与肩胛骨关节盂构成肩关节，远端与桡骨、尺骨构成肘关节。',
    dog: '大型犬幼年期常见肘关节发育不良（内侧冠状突碎裂、肘突不愈合等）和肱骨头骨软骨病。',
    cat: '猫肱骨远端内侧有髁上孔，正中神经和肱动脉从中穿过；犬没有这一结构。',
    clinical: ['桡神经在肱骨外侧走行，肱骨骨折可能伤及桡神经。'],
    diseases: ['osteoarthritis'], sources: ['millers', 'dyce'],
  }),
  radiusUlna: S({
    name: '桡骨与尺骨', latin: 'Radius et ulna', en: 'Radius & ulna', sys: 'skeletal',
    summary: '前臂由桡骨（主要承重）和尺骨构成。尺骨近端的鹰嘴是肱三头肌的附着点。',
    dog: '玩具犬从高处跳下易发生桡尺骨远端骨折，且骨折不愈合的风险较高；幼犬生长板损伤可导致前肢成角畸形。',
    cat: '猫的桡尺骨骨折多由坠落或车祸造成。',
    clinical: ['头静脉沿前臂背侧（前面）走行，是最常用的静脉采血和留置针部位。'],
    diseases: [], sources: ['millers', 'msd'],
  }),
  manus: S({
    name: '前脚骨（腕骨、掌骨、指骨）', latin: 'Ossa manus', en: 'Manus (forepaw)', sys: 'skeletal',
    summary: '犬猫都是趾行动物。前脚有 5 指，第 1 指（悬趾）短小，行走时不着地。',
    dog: '悬趾的爪不易磨损，容易过长甚至长进肉垫。',
    cat: '猫爪可伸缩。“去爪术”实际是截除第 3 指节骨，许多国家已禁止，不应作为常规手术。',
    clinical: ['指甲过长在 VetCompass 犬（5.52%）和猫（5.2%）精确诊断中都排进前五。'],
    diseases: [], sources: ['vc_dog', 'vc_cat', 'dyce'],
  }),
  pelvis: S({
    name: '骨盆（髋骨）', latin: 'Os coxae', en: 'Pelvis', sys: 'skeletal',
    summary: '每侧髋骨由髂骨、坐骨、耻骨融合而成，三骨交汇处形成髋臼。左右髋骨在腹侧以骨盆联合相连，背侧与荐骨相接。',
    dog: '髋关节发育不良与髋臼浅、股骨头半脱位有关，多见于大型犬。',
    cat: '猫骨盆骨折多由车祸或坠落导致；骨盆腔愈合后变窄，可能引起慢性便秘和巨结肠。',
    clinical: ['骨盆骨折必须评估膀胱和尿道是否完整，以及坐骨神经功能。'],
    diseases: ['hipDysplasia'], sources: ['millers', 'msd'],
  }),
  femur: S({
    name: '股骨', latin: 'Os femoris', en: 'Femur', sys: 'skeletal',
    summary: '全身最长最粗的长骨。股骨头位于髋臼内，远端的滑车沟容纳髌骨。',
    dog: '小型犬可见股骨头缺血性坏死（Legg-Calvé-Perthes 病），多在 5–8 月龄发病。',
    cat: '超重、早期去势的年轻公猫可见股骨头骨骺滑脱。',
    clinical: ['坐骨神经在股骨大转子与坐骨结节之间走行，臀部肌注时应避开这一区域。'],
    diseases: ['hipDysplasia', 'osteoarthritis'], sources: ['millers', 'msd'],
  }),
  patella: S({
    name: '髌骨', latin: 'Patella', en: 'Patella', sys: 'skeletal',
    summary: '体内最大的籽骨，位于股四头肌腱内，在股骨滑车沟中上下滑动。',
    dog: '小型和玩具犬多发内侧髌骨脱位；大型犬也可发生，外侧脱位相对多一些。',
    cat: '猫髌骨脱位较少见，阿比西尼亚猫、德文卷毛猫等品种有报道。',
    clinical: ['通过触诊按 I–IV 级判断髌骨脱位的严重程度。'],
    diseases: ['mpl'], sources: ['millers', 'msd'],
  }),
  tibiaFibula: S({
    name: '胫骨与腓骨', latin: 'Tibia et fibula', en: 'Tibia & fibula', sys: 'skeletal',
    summary: '胫骨是小腿的主要承重骨；腓骨细长，位于外侧。胫骨近端的平台与股骨髁构成膝关节，关节内有前、后十字韧带和半月板。',
    dog: '前十字韧带断裂时，胫骨相对股骨向前移位（前抽屉试验、胫骨推力试验阳性）。TPLO 手术通过改变胫骨平台角度来消除胫骨前推力。',
    cat: '猫十字韧带断裂较少见，多与肥胖有关。',
    clinical: ['幼年动物急救时，若无法建立静脉通路，可经胫骨近端或股骨建立骨内输液通路。'],
    diseases: ['ccl', 'osteoarthritis'], sources: ['millers', 'msd'],
  }),
  pes: S({
    name: '后脚骨（跗骨、跖骨、趾骨）', latin: 'Ossa pedis', en: 'Pes (hindpaw)', sys: 'skeletal',
    summary: '跗骨中的跟骨结节是跟腱的附着点。后脚通常有 4 个着地趾。',
    dog: '部分犬后脚有悬趾，某些品种（如大白熊犬）常见遗传性双悬趾。',
    cat: '糖尿病猫可出现“跖行”姿势（跗关节着地行走），提示糖尿病性周围神经病。',
    clinical: ['犬的外侧隐静脉在跗关节上方外侧斜行，是常用的采血部位。'],
    diseases: ['diabetes'], sources: ['millers', 'aaha_dm'],
  }),

  // ───────── 心血管 ─────────
  heart: S({
    name: '心脏', latin: 'Cor', en: 'Heart', sys: 'cardiovascular',
    summary: '四腔心，位于纵隔内，大约在第 3–6 肋间。心基朝向背侧前方，心尖指向左后下方，贴近胸骨。',
    dog: '黏液瘤性二尖瓣病（MMVD）是犬最常见的获得性心脏病，小型犬（尤其骑士查理王小猎犬）高发；大型犬更多见扩张型心肌病。',
    cat: '肥厚型心肌病（HCM）是猫最常见的心脏病，很多病例没有症状。VetCompass 2019 年数据中，心杂音在猫精确诊断中排第 6 位（4.4%）。',
    clinical: [
      '二尖瓣听诊区在左侧第 5 肋间、肋骨与肋软骨连接处附近（心尖搏动最强的位置）。',
      '静息心率参考：犬约 60–140 次/分（小型犬和幼犬可更高），猫约 140–220 次/分。',
      '椎骨心脏评分（VHS）参考：犬约 9.7 ± 0.5（品种差异大），猫约 7.5 ± 0.3。',
    ],
    diseases: ['mmvd', 'hcm'], sources: ['acvim_mmvd', 'acvim_cm', 'vc_cat', 'ettinger'],
  }),
  aorta: S({
    name: '主动脉及分支', latin: 'Aorta', en: 'Aorta', sys: 'cardiovascular',
    summary: '主动脉从左心室发出，主动脉弓向左背侧弯曲后沿胸椎、腰椎腹侧下行，约在第 6–7 腰椎处分出髂外动脉，供应后肢。',
    dog: '大型犬（如纽芬兰犬、金毛）可见先天性主动脉瓣下狭窄。',
    cat: '心肌病猫的左心房血栓脱落后，常栓塞在主动脉末端分叉处（“鞍状血栓”），表现为后肢突发瘫痪、冰冷、剧痛、股动脉搏动消失。',
    clinical: ['股动脉位于股内侧的股三角内，是触诊脉搏和动脉采血的常用部位。'],
    diseases: ['hcm'], sources: ['acvim_cm', 'millers'],
  }),
  venaCava: S({
    name: '前、后腔静脉', latin: 'V. cava cranialis et caudalis', en: 'Venae cavae', sys: 'cardiovascular',
    summary: '前腔静脉收集头颈、前肢和胸壁的静脉血，后腔静脉收集腹部、骨盆和后肢的静脉血，二者都汇入右心房。后腔静脉穿过膈的腔静脉孔并经过肝脏。',
    dog: '犬心丝虫重度感染时，虫体可阻塞右心和后腔静脉，引起腔静脉综合征。',
    cat: '猫右心衰竭多表现为胸腔积液，腹水相对少见。',
    clinical: ['床旁超声评估后腔静脉的直径和随呼吸的变化，可辅助判断容量状态。'],
    diseases: [], sources: ['millers', 'ettinger'],
  }),
  jugular: S({
    name: '颈外静脉', latin: 'V. jugularis externa', en: 'External jugular vein', sys: 'cardiovascular',
    summary: '位于颈部腹外侧的颈静脉沟内，位置表浅，在胸廓入口处汇入前腔静脉。',
    dog: '需要较多血量时（如同时做全血细胞计数、生化和凝血），犬常首选颈静脉采血。',
    cat: '颈静脉是猫最常用的采血部位之一，多数猫能耐受坐姿或侧卧保定。',
    clinical: ['有凝血障碍的动物应避免颈静脉穿刺。', '危重动物可经颈静脉放置中心静脉导管。'],
    diseases: [], sources: ['millers', 'msd'],
  }),
  cephalic: S({
    name: '头静脉', latin: 'V. cephalica', en: 'Cephalic vein', sys: 'cardiovascular',
    summary: '头静脉沿前臂背侧（前面）上行，在肘部前方转到臂部外侧，最后汇入颈外静脉。',
    dog: '犬最常用的外周静脉留置针部位。',
    cat: '猫的头静脉较细，留置针常选 22–24G。',
    clinical: ['保定者在肘部前方压迫血管，并把皮肤轻轻向外旋，以固定静脉。'],
    diseases: ['gdv', 'parvo'], sources: ['millers', 'msd'],
  }),
  saphenous: S({
    name: '隐静脉', latin: 'V. saphena', en: 'Saphenous vein', sys: 'cardiovascular',
    summary: '犬常用外侧隐静脉（在跗关节上方外侧斜行）；猫常用内侧隐静脉（沿小腿和股部内侧走行，较粗直）。',
    dog: '外侧隐静脉位置表浅，但活动度大，穿刺时要固定好。',
    cat: '侧卧保定下，猫的内侧隐静脉容易采血，适合不耐受颈部保定的猫。',
    clinical: ['外侧隐静脉位于跗关节近端外侧、皮下浅表处，按压膝关节后方即可使其充盈；内侧隐静脉在小腿和股内侧，侧卧保定、轻压腹股沟区即可显露。', '3D 模型中，犬显示外侧隐静脉，猫显示内侧隐静脉。'],
    diseases: [], sources: ['millers', 'msd'],
  }),

  // ───────── 呼吸 ─────────
  larynx: S({
    name: '喉', latin: 'Larynx', en: 'Larynx', sys: 'respiratory',
    summary: '由会厌软骨、甲状软骨、环状软骨和一对杓状软骨组成，调节气流、发声，并在吞咽时保护气道。',
    dog: '老年大型犬（如拉布拉多）易发获得性喉麻痹，常伴全身多发性神经病；短头犬可见喉小囊外翻和喉塌陷。',
    cat: '猫的喉部受刺激时容易痉挛，插管前常在喉部喷涂少量利多卡因。',
    clinical: ['气管插管时用喉镜压住舌根暴露会厌，看清声门后再送入导管；猫插管动作要轻柔。'],
    diseases: ['boas'], sources: ['millers', 'msd'],
  }),
  trachea: S({
    name: '气管与主支气管', latin: 'Trachea et bronchi principales', en: 'Trachea & bronchi', sys: 'respiratory',
    summary: '由一串 C 形软骨环和背侧的气管肌构成，在心基部（约第 4–5 肋间）分为左、右主支气管。',
    dog: '玩具犬（约克夏、博美、吉娃娃）易发气管塌陷，典型表现为“鹅叫样”咳嗽。',
    cat: '猫哮喘（下呼吸道炎症）较常见，X 线片上可见支气管壁增厚。',
    clinical: ['气管插管的套囊不要过度充气，猫尤其要注意，否则可能造成气管撕裂。'],
    diseases: ['trachealCollapse'], sources: ['millers', 'msd'],
  }),
  lungs: S({
    name: '肺', latin: 'Pulmo', en: 'Lungs', sys: 'respiratory',
    summary: '左肺分前叶（含前部和后部）和后叶；右肺分前叶、中叶、后叶和副叶。犬猫分叶方式相同。',
    dog: '吸入性肺炎常见于巨食道症、喉麻痹或麻醉后误吸的犬，多累及右中叶和前叶的腹侧部分。',
    cat: '呼吸困难的猫要先稳定（吸氧、减少应激），再做检查；张口呼吸是危急信号。',
    clinical: ['安静睡眠时呼吸频率持续超过 30 次/分，提示心脏病动物可能出现肺水肿。可教主人在家监测。'],
    diseases: ['mmvd', 'hcm'], sources: ['millers', 'acvim_mmvd', 'acvim_cm'],
  }),
  diaphragm: S({
    name: '膈', latin: 'Diaphragma', en: 'Diaphragm', sys: 'respiratory',
    summary: '呈穹窿状，分隔胸腔和腹腔，是最主要的吸气肌。膈上有主动脉裂孔、食管裂孔和腔静脉孔。',
    dog: '车祸等钝性外伤后可发生外伤性膈疝，腹腔器官进入胸腔，引起呼吸困难。',
    cat: '猫的腹膜心包膈疝为先天性，很多是偶然发现的。',
    clinical: ['膈疝时听诊可发现心音低沉或胸部有肠音，需 X 线或超声确诊。'],
    diseases: [], sources: ['millers', 'msd'],
  }),

  // ───────── 消化 ─────────
  esophagus: S({
    name: '食管', latin: 'Oesophagus', en: 'Oesophagus', sys: 'digestive',
    summary: '分颈段、胸段和腹段，在颈部偏向气管左侧，穿过膈的食管裂孔后连接胃的贲门。犬的食管全长为横纹肌；猫的食管后 1/3 为平滑肌。',
    dog: '巨食道症会引起反流。反流是被动的、没有前驱恶心表现，可据此与呕吐区分。食管异物常卡在胸廓入口、心基部和膈前方这三个位置。',
    cat: '猫食管后段的平滑肌黏膜皱褶，在钡餐造影上呈“鱼骨样”纹理，属正常表现。',
    clinical: ['多西环素、克林霉素等药片可导致猫食管炎和狭窄。投药后应喂少量水或食物，帮助药片通过。'],
    diseases: ['gifb'], sources: ['millers', 'dyce', 'msd'],
  }),
  stomach: S({
    name: '胃', latin: 'Ventriculus (Gaster)', en: 'Stomach', sys: 'digestive',
    summary: '单室胃，位于腹腔前部偏左，从左到右分为贲门、胃底、胃体、幽门窦和幽门。',
    dog: '大型深胸犬易发胃扩张-扭转（GDV），属于急症；高风险品种可以做预防性胃固定术。',
    cat: '慢性呕吐的猫不能简单归因于毛球，需排查慢性肠病、肾病、甲亢等。',
    clinical: ['GDV 的典型 X 线表现：右侧卧位片上可见胃被分隔成两个气室（“双泡征”）。'],
    diseases: ['gdv', 'gifb', 'acuteGE'], sources: ['millers', 'ettinger'],
  }),
  liver: S({
    name: '肝', latin: 'Hepar', en: 'Liver', sys: 'digestive',
    summary: '体内最大的腺体，紧贴膈的后面，分为 6 叶：左外叶、左内叶、方叶、右内叶、右外叶和尾状叶（含尾状突和乳头突）。',
    dog: '先天性门体分流多见于小型犬；慢性肝炎可与铜蓄积有关（如贝灵顿㹴、拉布拉多）。',
    cat: '厌食的肥胖猫易发肝脂质沉积症。猫的胆总管与胰管多在进入十二指肠前汇合，因此胆管炎、胰腺炎和炎性肠病常同时出现（“三联炎”）。',
    clinical: ['猫肝脏中碱性磷酸酶（ALP）含量少、半衰期短，即使轻度升高也有临床意义。'],
    diseases: ['hepaticLipidosis', 'cushings'], sources: ['millers', 'ettinger', 'acvim_fpanc'],
  }),
  gallbladder: S({
    name: '胆囊', latin: 'Vesica fellea', en: 'Gallbladder', sys: 'digestive',
    summary: '位于方叶与右内叶之间，储存并浓缩胆汁，经胆总管排入十二指肠。',
    dog: '胆囊黏液囊肿多见于中老年犬（喜乐蒂、迷你雪纳瑞，或伴库欣、甲减），破裂后可引起胆汁性腹膜炎。',
    cat: '猫可见双叶胆囊等先天变异，通常没有临床意义。',
    clinical: ['超声上呈“猕猴桃切面样”图像提示胆囊黏液囊肿。'],
    diseases: [], sources: ['ettinger', 'msd'],
  }),
  pancreas: S({
    name: '胰', latin: 'Pancreas', en: 'Pancreas', sys: 'digestive',
    summary: '呈 V 形：右叶沿十二指肠走行，左叶沿胃大弯后方伸向脾。胰腺既分泌消化酶（外分泌），也分泌胰岛素、胰高血糖素（内分泌）。',
    dog: '急性胰腺炎常与高脂饮食、迷你雪纳瑞的高甘油三酯血症有关；胰腺外分泌功能不全多见于德国牧羊犬。',
    cat: '猫胰腺炎多为慢性，症状不典型，常只表现为精神沉郁和食欲下降。',
    clinical: ['诊断需结合特异性胰脂肪酶（Spec cPL/fPL）检测和腹部超声。'],
    diseases: ['pancreatitis', 'diabetes'], sources: ['acvim_fpanc', 'ettinger'],
  }),
  smallIntestine: S({
    name: '小肠', latin: 'Intestinum tenue', en: 'Small intestine', sys: 'digestive',
    summary: '由十二指肠、空肠和回肠组成。空肠最长，盘曲在腹腔腹侧中部。',
    dog: '异物性肠梗阻很常见（袜子、玩具、果核）；犬细小病毒主要破坏小肠隐窝上皮。',
    cat: '猫的线性异物（线、绳）常一端缠在舌根下，检查舌下是必要步骤。老年猫的慢性肠病需要靠活检与小细胞淋巴瘤区分。',
    clinical: ['腹部触诊感到肠管“成串皱缩”，提示线性异物。'],
    diseases: ['gifb', 'parvo', 'panleukopenia', 'acuteGE', 'lymphoma'], sources: ['ettinger', 'msd'],
  }),
  cecum: S({
    name: '盲肠', latin: 'Caecum', en: 'Caecum', sys: 'digestive',
    summary: '位于回结肠连接处。犬的盲肠呈螺旋或逗号状，猫的盲肠很短，呈逗号状。',
    dog: '犬鞭虫（Trichuris vulpis）寄生于盲肠和结肠，可引起慢性大肠性腹泻。',
    cat: '猫盲肠病变少见。',
    clinical: ['慢性大肠性腹泻的犬应做粪便漂浮检查，排查鞭虫。'],
    diseases: [], sources: ['millers', 'dyce'],
  }),
  colon: S({
    name: '结肠与直肠', latin: 'Colon et rectum', en: 'Colon & rectum', sys: 'digestive',
    summary: '结肠分升结肠、横结肠和降结肠，整体呈“问号”形；直肠位于骨盆腔内，止于肛门。',
    dog: '大肠性腹泻的特点：排便次数多、每次量少、里急后重，粪便带黏液或鲜血。',
    cat: '猫巨结肠症（特发性，或继发于骨盆骨折后骨盆腔变窄）会导致顽固性便秘。',
    clinical: ['直肠指检可评估骨盆、前列腺（公犬）、肛门囊和尿道。'],
    diseases: ['acuteGE'], sources: ['millers', 'ettinger'],
  }),
  analSacs: S({
    name: '肛门囊', latin: 'Sinus paranales', en: 'Anal sacs', sys: 'digestive',
    summary: '位于肛门两侧约 4 点钟和 8 点钟方向，囊壁内的腺体分泌有强烈气味的液体，排便时被挤出。',
    dog: 'VetCompass 2016 年数据中，肛门囊阻塞在犬精确诊断中排第 5 位（4.80%）。肛门囊腺癌可伴发高钙血症。',
    cat: '猫的肛门囊疾病较少见。',
    clinical: ['挤肛门囊采用内挤法：戴手套，食指伸入肛门，拇指在外，对挤排空。', '反复发作时要寻找原发病：软便、过敏、肥胖。'],
    diseases: ['analSac'], sources: ['vc_dog', 'msd'],
  }),

  // ───────── 淋巴与免疫 ─────────
  spleen: S({
    name: '脾', latin: 'Lien (Splen)', en: 'Spleen', sys: 'lymphatic',
    summary: '位于胃大弯左侧，呈舌状，参与造血、免疫防御和储存血液。',
    dog: '老年大型犬常见脾脏肿物，其中血管肉瘤破裂可导致腹腔出血和休克。',
    cat: '猫脾肿大常见于肥大细胞瘤和淋巴瘤。',
    clinical: ['怀疑腹腔积血时，先做床旁超声（FAST）快速扫查，再做腹腔穿刺确认。'],
    diseases: ['hsa', 'lymphoma'], sources: ['ettinger', 'msd'],
  }),
  lymphNodes: S({
    name: '体表淋巴结', latin: 'Lymphonodi superficiales', en: 'Superficial lymph nodes', sys: 'lymphatic',
    summary: '体检时常规触诊的浅表淋巴结：下颌淋巴结、颈浅（肩前）淋巴结、腋淋巴结（不一定能摸到）、腹股沟浅淋巴结和腘淋巴结。',
    dog: '多中心型淋巴瘤的典型表现是全身浅表淋巴结无痛、对称性肿大。',
    cat: '猫最常见的是消化道淋巴瘤，体表淋巴结往往不肿大。',
    clinical: ['淋巴结肿大首选细针抽吸（FNA）做细胞学检查。'],
    diseases: ['lymphoma'], sources: ['millers', 'ettinger'],
  }),

  // ───────── 泌尿 ─────────
  kidneys: S({
    name: '肾', latin: 'Ren', en: 'Kidneys', sys: 'urinary',
    summary: '腹膜后器官，位于腰椎腹侧。犬的右肾比左肾靠前，约在第 13 胸椎到第 3 腰椎之间；猫的肾位置更靠后，活动度大，体检容易摸到。',
    dog: '犬的慢性肾病比猫少见；钩端螺旋体病、某些中毒（葡萄、乙二醇）可引起急性肾损伤。',
    cat: '慢性肾病是老年猫最常见的疾病之一（VetCompass 2019 全年龄段猫患病率 1.8%，老年猫更高）。猫肾表面有特征性的被膜下静脉。',
    clinical: ['慢性肾病按 IRIS 标准分期（依据稳定的肌酐和 SDMA），并按尿蛋白/肌酐比（UPC）和血压做亚分期。'],
    diseases: ['ckd', 'urolithiasis'], sources: ['iris', 'vc_cat', 'millers'],
  }),
  ureters: S({
    name: '输尿管', latin: 'Ureter', en: 'Ureters', sys: 'urinary',
    summary: '把尿液从肾盂输送到膀胱，在膀胱颈背侧斜穿膀胱壁进入，这种斜穿结构可防止尿液反流。',
    dog: '异位输尿管多见于母犬（拉布拉多、金毛、哈士奇等），表现为幼年起持续漏尿。',
    cat: '猫的输尿管很细，草酸钙结石引起的输尿管梗阻越来越常见，可导致急性肾损伤。',
    clinical: ['超声见肾盂扩张合并输尿管扩张，提示输尿管梗阻。'],
    diseases: ['urolithiasis'], sources: ['acvim_urolith', 'ettinger'],
  }),
  bladder: S({
    name: '膀胱', latin: 'Vesica urinaria', en: 'Urinary bladder', sys: 'urinary',
    summary: '位于腹腔后部，充盈时向前伸入腹腔；排空时大部分缩回骨盆入口附近。',
    dog: '尿石症（鸟粪石、草酸钙等）和细菌性尿路感染较常见；绝育母犬可因尿道括约肌功能不全而漏尿。',
    cat: '特发性膀胱炎（FIC）是 10 岁以下猫出现下泌尿道症状最常见的原因；年轻猫的细菌性膀胱炎相对少见。',
    clinical: ['做尿培养首选膀胱穿刺采尿。膀胱过小或有凝血障碍时要谨慎。'],
    diseases: ['fic', 'urolithiasis', 'uo'], sources: ['acvim_urolith', 'ettinger'],
  }),
  urethra: S({
    name: '尿道', latin: 'Urethra', en: 'Urethra', sys: 'urinary',
    summary: '公犬尿道较长，穿过前列腺和骨盆腔，在坐骨弓处转向前方进入阴茎；公猫尿道末端（阴茎段）非常细；母畜尿道短，开口于阴道前庭腹侧。',
    dog: '公犬的尿道结石常卡在阴茎骨后方。',
    cat: '公猫尿道梗阻是急症：尿液排不出，血钾升高，可引起致命的心律失常。',
    clinical: ['公猫频繁蹲猫砂盆却排不出尿，应按急诊处理，不能当成便秘观察。'],
    diseases: ['uo', 'fic', 'urolithiasis'], sources: ['ettinger', 'msd'],
  }),

  // ───────── 生殖 ─────────
  ovaries: S({
    name: '卵巢', latin: 'Ovarium', en: 'Ovaries', sys: 'reproductive', sex: 'female',
    summary: '位于肾脏后方，由卵巢悬韧带固定在最后肋骨附近的腹壁上。',
    dog: '犬每年发情 1–2 次，属自发排卵。',
    cat: '猫为季节性多次发情、诱导排卵的动物，交配刺激才排卵。',
    clinical: ['绝育时必须完整切除卵巢组织，否则可能出现卵巢残留综合征（术后仍有发情表现）。'],
    diseases: ['pyometra', 'mammaryTumor'], sources: ['dyce', 'ettinger'],
  }),
  uterus: S({
    name: '子宫', latin: 'Uterus', en: 'Uterus', sys: 'reproductive', sex: 'female',
    summary: '双角子宫：两条细长的子宫角在后方汇合成短的子宫体，经子宫颈连接阴道。',
    dog: '子宫蓄脓多见于未绝育母犬发情后 4–8 周（间情期，孕酮水平高）。',
    cat: '猫的子宫蓄脓较犬少见。',
    clinical: ['未绝育母犬出现多饮多尿、精神差、食欲下降或阴道有分泌物，要立即排查子宫蓄脓。'],
    diseases: ['pyometra'], sources: ['ettinger', 'msd'],
  }),
  mammary: S({
    name: '乳腺', latin: 'Mamma', en: 'Mammary glands', sys: 'reproductive', sex: 'female',
    summary: '犬通常有 5 对乳腺（胸部 2 对、腹部 2 对、腹股沟 1 对），猫通常有 4 对。',
    dog: '乳腺肿瘤是未绝育母犬最常见的肿瘤之一，大约一半为恶性。',
    cat: '猫的乳腺肿瘤 80% 以上为恶性，侵袭性强。',
    clinical: ['淋巴引流：前部乳腺主要引流到腋淋巴结，后部引流到腹股沟浅淋巴结，这是手术范围和分期的依据。'],
    diseases: ['mammaryTumor'], sources: ['ettinger', 'overley'],
  }),
  testes: S({
    name: '睾丸', latin: 'Testis', en: 'Testes', sys: 'reproductive', sex: 'male',
    summary: '位于阴囊内。犬的阴囊在两股之间、腹股沟后方；猫的阴囊紧贴在肛门下方。',
    dog: '6 月龄时睾丸仍未降入阴囊，可判断为隐睾。隐睾的肿瘤和扭转风险较高，建议摘除。',
    cat: '去势后，公猫尿液的气味和标记行为通常会明显减少。',
    clinical: ['体检时触诊确认两侧睾丸都在阴囊内，并检查大小、质地是否对称。'],
    diseases: [], sources: ['dyce', 'msd'],
  }),
  prostate: S({
    name: '前列腺', latin: 'Prostata', en: 'Prostate', sys: 'reproductive', sex: 'male',
    summary: '包绕尿道起始部。犬的前列腺很发达，而且是公犬唯一的副性腺；猫的前列腺小，另有尿道球腺。',
    dog: '未去势的老年公犬几乎都会发生良性前列腺增生，可表现为里急后重、血尿或尿道滴血。',
    cat: '猫的前列腺疾病罕见。',
    clinical: ['直肠指检评估前列腺大小、对称性和有无疼痛。已去势公犬的前列腺增大要警惕前列腺癌。'],
    diseases: [], sources: ['ettinger', 'dyce'],
  }),
  penis: S({
    name: '阴茎', latin: 'Penis', en: 'Penis', sys: 'reproductive', sex: 'male',
    summary: '犬阴茎内有阴茎骨，阴茎头球在交配时膨大形成“锁结”。猫的阴茎朝向后方，表面有受睾酮影响的角化小棘。',
    dog: '公犬导尿时，阴茎骨后方是导尿管和结石最容易受阻的部位。',
    cat: '公猫的阴茎段尿道最窄，是尿道栓子和结石最常堵塞的部位。',
    clinical: ['公猫导尿时把阴茎向后背侧拉直，以减小尿道的弯曲。'],
    diseases: ['uo'], sources: ['dyce', 'msd'],
  }),

  // ───────── 神经 ─────────
  spinalCord: S({
    name: '脊髓', latin: 'Medulla spinalis', en: 'Spinal cord', sys: 'nervous',
    summary: '位于椎管内。犬的脊髓一般止于第 6–7 腰椎附近，猫的更靠后，可延伸到荐椎；脊髓末端之后是马尾神经。',
    dog: '胸腰段椎间盘突出压迫脊髓可导致后肢瘫痪；深痛觉是否存在是判断预后最关键的指标。',
    cat: '因脊髓终止位置更靠后，猫做硬膜外麻醉时更容易误入蛛网膜下腔。',
    clinical: ['脊髓病变按四个节段定位：C1–C5、C6–T2、T3–L3、L4–S3，依据上运动神经元或下运动神经元体征来判断。'],
    diseases: ['ivdd'], sources: ['acvim_ivde', 'millers'],
  }),
  brachialPlexus: S({
    name: '臂神经丛与桡神经', latin: 'Plexus brachialis; N. radialis', en: 'Brachial plexus & radial nerve', sys: 'nervous',
    summary: '臂神经丛由第 6 颈神经到第 2 胸神经的腹支组成，支配前肢。其中桡神经支配肘、腕和指的伸肌，是前肢负重的关键。',
    dog: '车祸后前肢拖地、用指背着地且没有痛觉，提示臂神经丛撕脱。',
    cat: '猫的臂神经丛损伤同样多由车祸造成。',
    clinical: ['评估前肢的痛觉分布和有无霍纳综合征，有助于判断神经根损伤的位置和预后。'],
    diseases: [], sources: ['millers', 'ettinger'],
  }),
  sciatic: S({
    name: '坐骨神经', latin: 'N. ischiadicus', en: 'Sciatic nerve', sys: 'nervous',
    summary: '由第 6 腰神经到第 2 荐神经组成，经坐骨大切迹出骨盆，在股骨大转子与坐骨结节之间下行，到膝关节附近分为胫神经和腓总神经。',
    dog: '骨盆骨折或股骨骨折可伤及坐骨神经。',
    cat: '幼猫后肢肌注不当易损伤坐骨神经。',
    clinical: ['肌内注射宜选腰背部肌肉或股四头肌，避开股后部肌群，以免伤及坐骨神经。'],
    diseases: [], sources: ['millers', 'msd'],
  }),

  // ───────── 内分泌 ─────────
  thyroid: S({
    name: '甲状腺', latin: 'Glandula thyroidea', en: 'Thyroid gland', sys: 'endocrine',
    summary: '左右两叶分别贴在气管前段两侧，正常时一般摸不到。',
    dog: '甲状腺功能减退多见于中年中大型犬。犬的甲状腺肿物多为恶性。',
    cat: '甲状腺功能亢进是老年猫最常见的内分泌病（VetCompass 2019 猫患病率 1.9%），多为良性腺瘤样增生，常可在颈部摸到结节。',
    clinical: ['猫甲状腺触诊：让猫头稍后仰，用指尖沿气管两侧从喉向胸廓入口轻轻滑动。'],
    diseases: ['hyperthyroidism', 'hypothyroidism'], sources: ['aafp_thyroid', 'vc_cat', 'ettinger'],
  }),
  adrenals: S({
    name: '肾上腺', latin: 'Glandula adrenalis', en: 'Adrenal glands', sys: 'endocrine',
    summary: '位于两肾前内侧。皮质分泌糖皮质激素和盐皮质激素，髓质分泌肾上腺素和去甲肾上腺素。',
    dog: '肾上腺皮质功能亢进（库欣综合征）是犬常见的内分泌病，约 80–85% 为垂体依赖性；肾上腺皮质功能减退（艾迪生病）可突发危象。',
    cat: '猫原发性醛固酮增多症可引起低钾血症和高血压。',
    clinical: ['超声测量肾上腺厚度，可辅助判断垂体依赖性还是肾上腺肿瘤。'],
    diseases: ['cushings', 'addisons'], sources: ['ettinger'],
  }),
};

Object.assign(STRUCTURES, STRUCTURES2);

// 双向关联：疾病里引用了某结构，则该结构的“相关疾病”也自动包含这个疾病（保持两边一致，避免手工漏填）。
for (const d of DISEASES) {
  for (const sid of d.structures) {
    const s = STRUCTURES[sid];
    if (s && !s.diseases.includes(d.id)) s.diseases.push(d.id);
  }
}

// 审核元数据：所有条目当前均为“待审核”。审核后在此登记审核人和日期。
export const REVIEW = { status: 'pending', updated: '2026-10-18', reviewer: null };
export const STRUCTURE_IDS = Object.keys(STRUCTURES);
