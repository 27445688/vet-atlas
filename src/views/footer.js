import { PAW } from '../util.js';
import { kb } from '../kb.js';

const reviewLine = () => {
  const { reviewed = 0, pending = 0 } = kb.meta.review ?? {};
  return reviewed ? `已审核 ${reviewed} / ${reviewed + pending} 条` : '审核状态：待执业兽医审核';
};

export const footer = () => `<footer class="footer"><div class="wrap">
  <div class="cols">
    <div>
      <div class="brandline"><span class="brand"><span class="mark">${PAW}</span></span><b>宠医图谱</b><span class="latin">Atlas canis et felis</span></div>
      <p>面向实习兽医的犬猫 3D 解剖与临床知识库。本站用于学习和科普，不能代替执业兽医的诊断与治疗；不提供药物剂量，请以最新版处方集和药品说明书为准。</p>
    </div>
    <div><h4>浏览</h4><ul><li><a href="#/anatomy">3D 解剖</a></li><li><a href="#/diseases">疾病库</a></li><li><a href="#/data">数据</a></li><li><a href="#/reference">临床速查</a></li></ul></div>
    <div><h4>关于</h4><ul><li><a href="#/sources">来源与方法</a></li><li><a href="#/sources">${reviewLine()}</a></li><li><span>数据更新 ${(kb.meta.builtAt ?? '').slice(0, 10)}</span></li><li><span>数据版本 ${kb.meta.version ?? '—'}</span></li></ul></div>
  </div>
  <div class="big serif" aria-hidden="true"><em>Atlas canis et felis</em></div>
  <div class="colophon"><span>图像均由站内 3D 模型渲染 · 模型为程序化生成的示意模型</span><span>VetAtlas · vet.amoroneself.com</span></div>
</div></footer>`;
