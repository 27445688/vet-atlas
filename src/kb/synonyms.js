// Interns and owners describe cases in everyday words; the knowledge base uses clinical terms.
// expandQuery appends the clinical terms for any everyday phrase found, so relevance ranking can
// connect "肚子胀" with "腹胀". Add pairs here as real queries show gaps. Species words (狗 → 犬) are
// not expanded: single characters do not take part in ranking, and species is weighed or filtered
// separately (retrieve(), search()).
const PAIRS = [
  [/肚子.{0,4}(胀|大|鼓)|胀气/, '腹胀 腹部膨胀'],
  [/肚子/, '腹部'],
  [/拉稀|拉肚子|软便|稀便/, '腹泻'],
  [/(?<!呕)吐/, '呕吐'],
  [/干呕|吐不出/, '干呕 呕吐'],
  [/不吃|没胃口|食欲差|不爱吃/, '食欲不振 厌食'],
  [/尿不出|尿不下来|撒不出尿/, '排尿困难 无尿 尿道梗阻'],
  [/尿少/, '少尿 排尿困难'],
  [/尿血|血尿|尿是红/, '血尿'],
  [/喝水(多|很多)|多喝水|喝很多水/, '多饮'],
  [/尿(多|很多)|尿量大/, '多尿'],
  [/(变|消)?瘦|掉秤|体重(下降|减轻)/, '体重减轻 消瘦'],
  [/喘|呼吸(急|快|困难)|张嘴呼吸|张口呼吸/, '呼吸急促 呼吸困难'],
  [/咳/, '咳嗽'],
  [/抽搐|抽筋|抽风/, '抽搐 癫痫发作'],
  [/发抖|哆嗦/, '震颤'],
  [/瘸|跛|不敢着地/, '跛行'],
  [/后腿/, '后肢'],
  [/前腿/, '前肢'],
  [/突然/, '突发'],
  [/瘫|走不了|站不起来|拖着腿/, '瘫痪 后肢无力'],
  [/痒|挠|抓/, '瘙痒'],
  [/掉毛|秃/, '脱毛'],
  [/流口水/, '流涎'],
  [/眼屎/, '眼分泌物'],
  [/眼睛?黄|皮肤黄|发黄/, '黄疸'],
  [/没精神|蔫|没力气|嗜睡/, '精神沉郁 嗜睡'],
  [/发烧|发热|体温高/, '发热'],
  [/吃了|误吃|偷吃|吞了/, '误食 中毒 异物'],
  [/晕倒|昏倒|倒地/, '晕厥 虚脱'],
  [/牙龈白|牙龈发白/, '黏膜苍白 贫血'],
];

export function expandQuery(q) {
  const s = String(q ?? '');
  const extra = PAIRS.filter(([re]) => re.test(s)).map(([, t]) => t);
  return extra.length ? `${s} ${extra.join(' ')}` : s;
}
