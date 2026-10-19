// Starters for 病例助手: a few cases and questions from everyday small-animal practice. Each visit
// shows a different three as buttons and a fourth as the hint inside the box.
export const EXAMPLES = [
  '3 岁公猫，一天多次蹲猫砂盆，每次尿很少，一直舔生殖器',
  '大型犬晚饭后干呕吐不出来，肚子越来越胀',
  '猫甲亢和慢性肾病怎么区分？',
  '6 个月幼犬没打完疫苗，呕吐带血、拉稀，精神很差',
  '老年猫多饮多尿，体重一直往下掉',
  '狗偷吃了一整块巧克力，现在一直喘、发抖',
  '猫突然张嘴呼吸，后腿走不了、摸着发凉',
  '母犬发情后一个月，喝水多、阴门流脓',
  '犬耳朵反复发炎、一直甩头，怎么查原因？',
  '中年小型犬咳嗽两个月，晚上加重，听诊有杂音',
  '猫三天不吃东西，眼白发黄',
  '犬一直挠痒、掉毛，背部和尾根最严重',
];

// n distinct examples in random order (rng is injectable for tests).
export function pickExamples(n = 3, rng = Math.random) {
  const pool = [...EXAMPLES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}
