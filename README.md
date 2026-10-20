# 宠医图谱 · VetAtlas

面向实习兽医的犬猫 3D 解剖与临床知识库。线上地址：https://vet.amoroneself.com

- **3D 解剖**：程序化生成的犬、猫（公/母）模型，12 个系统、104 个结构，含全身动静脉、神经与淋巴，可拆解、剖切、单独显示。
- **疾病库**：常见病，按“症状 → 诊断 → 治疗原则 → 实习要点”组织，与受累结构双向链接。不收录药物剂量。
- **数据**：以英国 VetCompass 初级诊疗患病率为基准（已逐行核对原文），加上日本、美国/北美、澳大利亚、瑞典、中国的保险理赔、问卷和连锁医院数据，以及跨国位次对照和口径说明。
- **病例助手（AI）**：输入病例描述或问题，可以附上照片（每个病例最多 10 张，交给能看图的模型）。左侧列出本站对应的知识条目，右侧由通义千问（可切换 Google Gemini 或 DeepSeek）依据这些条目给出分析：照片所见、先排除的急症、可能的诊断、建议的检查、处理建议、要问主人的问题；问完主人后按编号回复，助手根据补充信息更新判断（病例卡保证多轮对话里基础信息和照片不丢）。模型自己补充的内容单独标出；回答中的药物剂量一律标为“仅供参考”。站内搜索里输入病例会直接带到这里。
- **临床速查**：生命体征、WSAVA 2024 疫苗程序、体况与疼痛评分、中毒速查、急诊红旗征、CPR、IRIS 分期。

## 架构

`content/*.yaml`（唯一原始数据）→ `npm run check` 校验 → `npm run build:data` 生成 SQL → Cloudflare D1 `vet-atlas-kb` → Worker `/api/*` → 前端按需读取。合并到 `main` 由 GitHub Actions 自动发布。**维护知识请看 [CONTENT.md](CONTENT.md)。**

## 开发

```bash
npm install
npm run db:local   # 把 content/ 导入本地 D1
npm run dev        # Vite + wrangler dev，打开 http://localhost:5173
npm run check      # 知识库校验（字段、交叉链接、引用、与 3D 模型一一对应）
npm test           # 单元测试（node:test + node:sqlite）
npm run deploy     # 校验 + 测试 + 导入远程 D1 + 构建 + 部署（需 wrangler login）
```

本地调试 AI：在项目根目录建 `.dev.vars`（已在 .gitignore 里），写一行 `AI_MOCK=1`，会返回固定的模拟回答，不调用任何 AI 服务。

## 目录

| 路径 | 内容 |
|---|---|
| `content/` | 知识库：系统、来源、解剖结构、疾病、临床指引、速查块、流行病学数据 |
| `kb/` | 读取、校验、生成数据库（Node） |
| `worker/` | Cloudflare Worker：只读接口 `/api/*`、AI 接口 `/api/ai/*`（`worker/ai/`）、视频字节范围 `/video/*` |
| `src/kb.js`、`src/kb/` | 浏览器端数据客户端；文本标记与搜索规范化（与 Node 共用） |
| `src/three/` | 程序化解剖模型与 3D 查看器 |
| `src/views/` | 各页面 |
| `public/img/`、`public/video/` | 由本站 3D 模型渲染的图版与背景视频 |
| `tools/` | 校验与数据生成脚本、图版渲染器（`render.html`）、视频录制（`video.html` + `encode.sh`）、本地开发启动 |
| `tests/` | 单元测试与样例数据 |
| `DESIGN.md` | 视觉与内容规范 |

## 内容规则

每条知识注明来源；能核对原文的数字标注“已核对”；知识库不写药物剂量（病例助手的回答可能给出剂量，一律标为仅供参考）；全部内容目前为“待执业兽医审核”状态。本站用于学习，不能代替执业兽医的诊断与治疗。
