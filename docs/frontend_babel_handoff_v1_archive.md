# Frontend Babel · 螺旋前端图书馆 — 项目交接文档 (Handoff)

> **适用对象**：Google Antigravity / Gemini 4 Neon 工程化迁移，或后续新会话继续迭代。  
> **当前基准原型**：`frontend-babel.html`（v2.0 · UNESCO 架构深度样板版，单文件完整可运行）。

---

## 1. 项目定位与核心目标

本项目不是“教手写 CSS 语法”的传统编程游戏，而是面向 AI 时代开发者的**三维空间前端设计教程与立体字典**，核心训练以下四种“AI 设计总监”能力：
1. **一眼识别 `LLM UI Smells`**：快速定位文本墙、Card-in-Card 嵌套、赛博紫蓝霓虹、多主按钮冲突、低信噪比图表与缺失生产态。
2. **用精准 UI 原语与 Tailwind Token 沟通**：用 `<dl>`、`divide-y`、`tabular-nums`、`max-w-prose`、`min-w-0 truncate` 等精确工程词汇替代“高级感/现代感”等模糊形容词。
3. **坚持 P0 → P1 → P2 重构秩序**：先改骨架与信息架构，再修视觉层级，最后打磨表面与边界状态。
4. **工程资产闭环**：所有校准过的设计原则与抽书词条，最终在顶层 **6F 天堂图书馆** 实时编译导出为 `.cursorrules` 或 `CLAUDE.md`。

### 知识源头（NotebookLM `Frontend Design` 书库 + 透镜思维）
* **通用 UI 与排版**：*Refactoring UI*、*Practical Typography*、*Laws of UX*、*LLM UI Smells*
* **数据看板与可视化**：*Information Dashboard Design* (Stephen Few)、*The Visual Display of Quantitative Information* (Edward Tufte)、*Storytelling with Data* (Cole Nussbaumer Knaflic)
* **前端艺术与图形**：*The Book of Shaders*
* **关卡与体验方法论**：*The Art of Game Design* (Jesse Schell · 透镜思维与远景地标 Weenie)

### 空间隐喻演进结论（已验证锁定）
* 放弃“纯 3D 悬浮节点星图”（高遮挡、导航税、丧失固定坐标）和“平面十字美术馆”（缺少成长纵深）。
* **锁定「6 层螺旋上升图书馆 → 6F 天堂图书馆」**：用垂直海拔（Y 轴）锚定“书是人类进步的阶梯”的成长进度；结合 **UNESCO 虚拟博物馆 (`museum.unesco.org`)** 的建筑语言（放射状分叉阅览湾、光孔裂隙进度隐喻、三空间节奏、随修复而演化的顶层圣殿），兼顾 **系统闯关教程（螺旋向上）** 与 **日常高频字典（`K` 键直梯检索 + 书墙抽书）**。

---

## 2. 视觉美学宪法与硬性红线（Anti-AI-Slop）

> **历史踩坑备忘**：早期原型曾误入“黑底网格 + 青蓝紫荧光发光 + 五彩 Emoji 标题”的典型 AI 赛博模板味。后续任何代码生成与界面扩展，必须严格遵守以下视觉宪法：

### 建筑材质色板（斯图加特纯白图书馆 + 斯德哥尔摩圆厅 + UNESCO 展湾）
* **墙面**：暖白哑光威尼斯石膏 `#F6F5F0`（随海拔升高向 6F 纯白 `#FFFFFF` 过渡）
* **地面**：哑光洞石 `#E7E4DC`
* **书架与螺旋阶梯**：自然浅橡木 `#CFAF87`
* **护栏与高光**：低铁透明玻璃 + 克制拉丝黄铜 `#C6A96C` / 炭黑 `#18181B`
* **光影**：柔和白昼天窗漫射光 + PMREM 环境反射 + 接地接触阴影，**严禁夜店/霓虹发光光柱**

### UI 外壳规范（Braun 实体硬件 + 瑞士印刷网格）
* **底色与表面**：画廊纸底 `#F5F4F0`、纯白卡片 `#FFFFFF`、`1px` 极细中性分割线（`border-zinc-200` / `divide-y`），**禁止多层 Card-in-Card 嵌套**。
* **三级墨水对比**：主 `#18181B` / 次 `#52525B` / 弱 `#A1A1AA`（可读元数据兜底 WCAG AA ≥ 4.5:1）。
* **严格单强调色**：全外壳功能强调色收敛为 **制图红 `#DC2626`**（专供 X 光红笔批注、未校准状态与告警，面积 <5%）+ **森林绿 `#15803D`**（已校准/飞升状态）。
* **严禁五彩 Emoji**：绝不允许使用 `🧠`、`📚`、`⚠️`、`✨`、`🚀` 作为界面标题或状态图标，统一使用等宽印刷编号（`01`、`02`、`03`）与 `stroke-width: 1.5` 单色线性 SVG。
* **X 光图层防压字铁律**：所有制图红标尺、F-Pattern 扫读轴、间距括号必须预留独立外置槽位（如 `-left-8` / `-right-24`），严禁骑压正文笔画；开启 X 光时允许反复拨动开关实时观察指标变化。

---

## 3. 当前已验证原型资产盘点

| 文件名 | 状态 | 核心定位与复用价值 |
| :--- | :--- | :--- |
| **`frontend-babel.html`** | **当前主干 (v2.0)** | 完整 6 层螺旋图书馆 UNESCO 深度样板版，结构与交互逻辑已验证跑通 |
| `token-palace.html` | 历史参考 (v4.0) | 含盲审模式（`B` 键 P0-First 打分）、中庭 `H0` 四风格魔方、3D 画框实时同步 |
| `frontend-memory-palace.html` | 早期原型 (v1.0) | 含顶部动态方向罗盘条与右下角 2D 雷达小地图参考代码 |

### `frontend-babel.html` (v2.0) 已落地功能清单
* **建筑骨架**：6 层通高圆厅（`FLOOR_H = 6.4`, `R_INNER = 7.2`, `R_OUTER = 14.0`, `BAY_DEPTH = 6.0`, `BAY_WIDTH = 6.8`），36 段弧墙自动避让展湾开口，内圈弧形浅橡木螺旋阶梯 + 严格爬塔锁门光幕。
* **深度样板层（1F 地基环 & 2F 秩序环）**：
  * 每层 **3 个放射状半开放阅览湾**（方位 `-55° / +65° / +185°`），带顶部 UNESCO 采光裂隙灯条（未校准红 / 校准后暖白日光 + 绿标）。
  * **6 座可实时变形的悬浮 3D 结构标本**（未校准呈 AI Slop 造型，校准后在 3D 空间直接变形为优雅结构模型）。
  * **16 本可悬停抽出的实体前端字典书脊**（1F 8 本：`Badge`, `Description List`, `Drawer vs Modal`, `Toast vs Inline`, `Data Table`, `Popover`, `Empty State`, `Skeleton`；2F 8 本：`8px Grid`, `Tabular Nums`, `Max-W-Prose`, `3-Tier Contrast`, `Squint Test`, `Divide-Y`, `Focus Ring`, `Leading & Tracking`）。悬停顺滑抽出 `+0.42m` 并伴随纸张摩擦音效，点击在右侧展开**非阻塞 10 秒字典抽屉**。
  * **2 座转角微型讲堂（`1F-AUD`, `2F-AUD`，方位 `-125°`）**：3 分钟本层脉络 + 3 组 AI 误区对照 + 5 秒「反驳 AI」概念快问快答。
* **上层建筑（3F 心智环 / 4F 洞察环 / 5F 光影环）**：各含 1 座完整展湾（`3F-A`, `4F-A`, `5F-A`）+ 2 处未来拓展展湾预留壁龛。
* **6F 天堂图书馆（演化圣殿）**：纯白肋拱采光穹顶 + 体积光束 + 中心法典讲台 + **9 个环绕典籍槽位**（初始为虚线空槽，每校准 1 座展湾即在 6F 实体化入驻 1 卷精装典籍），支持导出 `.cursorrules` 与 `CLAUDE.md`。
* **Braun 物理调音台**：全部 9 座展湾 × 3 档开关 = **27 套实时 HTML/Tailwind 变形沙盒 + 27 套制图红（`#DC2626`）视觉 X 光图层 + 平嵌式三段原理槽（`01 认知机制` / `02 书库坐标` / `03 反教条边界`）**。
* **全局交互与声效**：`K` / `Cmd+K` Spotlight 全局检索与平滑飞抵、`Tab` 45° 建筑剖面、`自由漫游 / 严格爬塔` 模式切换、原生 Web Audio API 物理声效合成器（抽书声、Braun 开关咔哒、X 光快门、Cmaj9 飞升和弦、电梯气流）。

---

## 4. 下一阶段工程化架构（Antigravity + Gemini 4 Neon）

### 锁定技术栈（切勿切向 Unity / Godot）
> 因为核心教学载体是**真实可交互的 HTML/Tailwind 活体标本**，必须锁死 Web 技术栈，确保 3D 空间与 2D 调音台共享同一套状态与真实 CSS 渲染。

* **框架**：`Vite + React 18+ + TypeScript`
* **3D 引擎**：`Three.js + @react-three/fiber (R3F) + @react-three/drei`
* **状态管理**：`Zustand`（解耦 3D 渲染层与调音台/字典/法典导出 UI）
* **样式**：`Tailwind CSS`
* **音效**：原生 `Web Audio API` 独立封装模块

### 推荐多文件目录结构
```text
frontend-babel/
├── .cursorrules                    # 直接注入本文档第 2 节视觉宪法 + R3F 性能红线
├── public/
│   ├── hdri/skylight_gallery.hdr   # Poly Haven CC0 柔和白昼天窗 HDRI
│   └── textures/                   # ambientCG CC0 1K WebP PBR（洞石/威尼斯石膏/浅橡木）
└── src/
    ├── store/useLibraryStore.ts    # Zustand：开关态、校准飞升进度、抽书收藏、飞行目标、模式
    ├── audio/acoustics.ts          # 迁移自 v2.0 Web Audio API 合成器
    ├── data/
    │   ├── floors.ts               # 6 层建筑元信息与螺旋阶梯角度
    │   ├── bays.ts                 # 15 座展湾结构化 Schema（原则/X光/Prompt/规则）
    │   ├── books.ts                # 40 本书墙抽书字典 Schema（对齐 Notebook 书库）
    │   └── auditoriums.ts          # 5 座微型讲堂脉络与反驳 AI 题库
    ├── scene/
    │   ├── LibraryCanvas.tsx       # R3F Canvas + PMREM/Environment + ContactShadows
    │   ├── TowerStructure.tsx      # 环形楼板、36 段开口外墙、螺旋阶梯、6F 采光穹顶
    │   ├── ReadingBay.tsx          # 放射状展湾 + UNESCO 光裂隙 + 悬浮 3D 雕塑工厂
    │   ├── PullOutBookshelf.tsx    # 40 本可悬停抽出书脊（复用共享几何体）
    │   ├── MiniAuditorium.tsx      # 转角弧形阶梯讲堂
    │   ├── HeavenSanctuary.tsx     # 6F 动态演化 15 卷圣殿槽位
    │   └── FirstPersonRig.tsx      # WASD/拖拽/极坐标+展湾碰撞/平滑飞行/Tab 剖面
    └── components/
        ├── TopHUD.tsx              # 双行瑞士印刷顶栏 + 楼层直梯 + 当前层子导航
        ├── BraunConsoleModal.tsx   # 左活体沙盒 + X光图层 / 右 Braun 开关 + 三段原理槽
        ├── sandboxes/              # 各展湾独立 Tailwind 活体标本组件
        ├── BookDrawer.tsx          # 右侧非阻塞 10 秒字典抽屉
        ├── AuditoriumModal.tsx     # 3 分钟知识地图 + 5 秒反驳 AI 问答
        ├── SpotlightSearch.tsx     # Cmd+K / K 全局检索弹窗
        └── MasterCodexModal.tsx    # 6F 飞升进度网格 + .cursorrules / CLAUDE.md 导出
```

### 低成本高质感资产管线
1. **建筑 PBR 与光影（零成本白嫖）**：从 **Poly Haven** / **ambientCG** 下载 1K WebP 无缝贴图（Travertine、Venetian Plaster、Light Oak，含 Color/Normal/Roughness）+ 1 张室内柔和天窗 HDRI，配合 Drei `<Environment>` 与 `<ContactShadows>` 立刻消除 WebGL 塑料感。
2. **概念原画（Nano Banana 2 / Pro）**：用于产出 3F–5F 新展湾雕塑造型参考与 6F 天堂穹顶光影定调图（**不直接把单通道 AI 彩图当 PBR 墙贴**）。
3. **动态参考与宣传（Veo）**：前期生成 5 秒日光扫过石膏曲墙的氛围参考；后期用成品截图生成项目演示片头。

### R3F 性能红线（写进给 Neon 的规则）
* 高频帧动画（漫游移动、雕塑悬浮、书脊抽拉平滑插值）**严禁在 `useFrame` 内调用 React `setState`**，一律直接操作 Three.js `ref` 与 Zustand `getState()`。
* 书架装饰书本与重复柱体使用 `<Instances>` / `InstancedMesh` 合并 Draw Call。
* 所有 `CanvasTexture` 仅在对应展湾校准态改变时按需重绘，禁止逐帧 `needsUpdate = true`。

---

## 5. 待办事项与优先迭代队列 (Backlog)

### P0 · 补齐 3F–5F 完整内容密度（从 9 展湾/16 本书 → 15 展湾/40 本书）
* **3F 心智环（Laws of UX）**：将预留壁龛补齐为 3 展湾（`3F-A` 边界与移动降级、`3F-B` 决策负荷与渐进披露、`3F-C` 反馈时延与防错设计）+ 8 本抽书字典 + `3F-AUD` 讲堂。
* **4F 洞察环（Tufte / Few / Storytelling with Data）**：补齐为 3 展湾（`4F-A` 信噪比与前注意、`4F-B` 数字精度与 KPI 收敛、`4F-C` 叙事结构与 Bullet/Sparkline）+ 8 本抽书字典 + `4F-AUD` 讲堂。
* **5F 光影环（The Book of Shaders & Motion）**：补齐为 3 展湾（`5F-A` 克制微交互与 180ms 预算、`5F-B` 实时 GLSL Fragment Shader 光学画框、`5F-C` 弹簧物理与排版张力）+ 8 本抽书字典 + `5F-AUD` 讲堂。
* **6F 天堂图书馆**：由 9 卷圣殿同步升级为 **15 卷飞升圣殿**。

### P1 · 空间体验与质感精修
* 接入 Poly Haven CC0 真实 1K WebP PBR 贴图与柔和室内 HDRI，替换当前简化程序化画布贴图。
* 优化内圈螺旋坡道上下楼连续行走过渡（支持真正一路从 1F 沿螺旋坡道走上 6F 而非仅靠电梯）。
* 移植 `token-palace.html` 中的 **中庭风格定锚魔方（4 坐标系同数据对比）** 至 1F 中庭入口或独立入口序厅。

### P2 · 学习闭环与持久化
* 将 `token-palace.html` 验证过的 **盲审挑战模式（`B` 键：隐藏优先级、随机洗牌、先修 P0 拿 S-Rank、本末倒置触发木质警报）** 整合回 Frontend Babel。
* 增加 `localStorage` 自动存档 + JSON 进度导出，支持与 NotebookLM `Frontend_Learning_Log` 同步学习状态。
* 为 2F/4F 关键开关增加 **“欠缺 ← 甜蜜点 → 矫枉过正”** 三档对比体验，强化边界直觉。

---

## 6. 即插即用：发给 Antigravity / Neon 的启动 Prompt

可直接连同本文件与 `frontend-babel.html` 一起丢给 Neon 启动工程化脚手架：

```text
请阅读附带的 `frontend-babel-handoff.md` 与已验证单文件原型 `frontend-babel.html`（v2.0）。
你的任务是将其重构为一个结构清晰、可扩展的 Vite + React + TypeScript + React Three Fiber (@react-three/fiber, @react-three/drei) + Zustand + Tailwind CSS 多文件工程。

严格遵守以下硬性约束：
1. 视觉宪法零妥协：严格保持暖白现代主义图书馆（#F6F5F0 / #E7E4DC / #CFAF87）+ Braun 硬件与瑞士印刷网格 UI（#F5F4F0 / #FFFFFF / 1px border-zinc-200 / 单一制图红 #DC2626 X光批注）。严禁出现黑底霓虹紫蓝渐变、科幻网格或五彩 Emoji 标题。
2. 先建干净骨架（Step 1）：先按 handoff 第 4 节目录结构搭建完整可运行工程，完整迁移 v2.0 现有的 6 层建筑、9 座展湾（含全部 27 套制图红 X 光与三段原理槽）、16 本悬停抽书字典、2 座微型讲堂、6F 动态演化法典与 Web Audio API 声效引擎。
3. 严格执行 R3F 性能红线：禁止在 useFrame 内调用 setState，重复书本使用 InstancedMesh，确保 60fps 零报错。
4. 完成 Step 1 并验证运行无误后，再按 Backlog P0 逐步补齐 3F–5F 剩余展湾与抽书字典。
```