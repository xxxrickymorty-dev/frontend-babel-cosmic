> **[ARCHIVED / 已归档]** 本文档中的纯 `#0E1013` 墨夜宇宙设定已被根目录 [DESIGN.md](../DESIGN.md)（**10 层生态跃迁图书馆** 唯一视觉宪法）取代，仅供历史架构参考。

# Frontend Babel (Cosmic 10-Tier Edition) — Architecture & Visual Spec

## 1. Spatial Metaphor Evolution: 10-Tier Gravitational Cosmic Library
To fulfill the "Stairway to Heaven" progression without heavy architectural wall/collision overhead, Frontend Babel is set inside a wall-less, weightless **10-Tier Nocturnal Cosmic Library**:
- **9 Ascending Learning Orbits (`1F` – `9F`, 27 Specimen Stations, 72 Pull-Out Dictionary Books, 9 Celestial Observatories)** spiraling upward along a continuous light-oak bookshelf ribbon (`#CFAF87`) and pure matte ivory staircase (`#F6F5F0`).
- **`10F` Zenith Celestial Sanctuary**: Three luminous white-gold oculus rings pouring a Fresnel volumetric light cone straight down the central void, encircled by **27 radial codex slots** (`13.33°` intervals) that compile calibrated rules into `.cursorrules` and `CLAUDE.md`.

### Complete 10-Tier Curriculum Map (27 Stations · 72 Books · 9 Observatories)
1. **`1F` · 地基星环 (Structure & Semantics)**: `01` 去 Card-in-Card 与 `<dl>` · `02` 容器原语匹配 · `03` 生产态四联 (`Loading/Empty/Error/Overflow`)
2. **`2F` · 秩序星环 (Visual Hierarchy & Spacing)**: `04` 65ch 阅读行宽与字阶 · `05` 三级中性墨水与眯眼测试 · `06` 8px 空间模数与接近性分组
3. **`3F` · 祛魅星环 (Anti-AI-Slop Clinic)**: `07` 消灭假遥测与呼吸绿点 · `08` 清理上下文泄漏文案 · `09` 去表演型营销废话与伪硬核战术眉标
4. **`4F` · 工艺星环 (Micro-Craft & Anti-Dogma)**: `10` 印刷级微观纠错（引号/破折号/齐行白河） · `11` 高危破坏按钮降权与表单精修 · `12` 二阶“网红高级感 AI”反教条特训
5. **`5F` · 心智星环 (Interaction & Cognitive Load)**: `13` 边界与移动降级（44px 费茨靶区） · `14` 决策负荷与渐进披露（希克/米勒） · `15` 400ms 乐观更新与可逆 Undo 防错
6. **`6F` · 行为星环 (Behavioral UX Principles)**: `16` 泰斯勒复杂性守恒与波斯泰尔输入宽容 · `17` 主动用户悖论（零说明书引导） · `18` 系列位置、隔离效应与峰终定律
7. **`7F` · 洞察星环 (Data Signal & Honest Encoding)**: `19` 削减 Chartjunk 与灰底单色前注意 · `20` KPI 收敛、对比语境与 `tabular-nums` · `21` 零基线诚实与破除二维面积失真
8. **`8F` · 叙事星环 (High-Density Dashboards & Storytelling)**: `22` 洞察前置标题与 Bullet / Sparkline · `23` 破除数据碎片化（同屏并置与 Small Multiples） · `24` 堆叠柱基线排序与异常拐点归因
9. **`9F` · 光影星环 (Motion, Shaders & Optical Polish)**: `25` 180ms 合成层微交互与临界阻尼弹簧 · `26` GLSL 造型函数、SDF 与低振幅宣纸微噪 · `27` 矩阵折叠纹理、同心圆角与光学对齐
10. **`10F` · 天堂圣殿 (27-Volume Celestial Sanctuary)**: 27 卷飞升法典槽位 + 实时 `.cursorrules` / `CLAUDE.md` 编译器

---

## 2. Tech Stack & Minimal Asset Checklist
- **Core Stack**: `Vite + React 18+ + TypeScript + Three.js + @react-three/fiber + @react-three/drei + @react-three/postprocessing + Zustand + Tailwind CSS + Web Audio API`
- **External Assets Required (Zero Blender Modeling)**:
  1. `public/hdri/studio_warm_overcast.hdr` (1K CC0 from Poly Haven — gives warm reflection to oak ribbons & brass orbits against the `#0E1013` obsidian void).
  2. All geometry (helix ribbons, brass astrolabe rings, 350 drifting paper pages, 72 dictionary books, 27 polyhedral specimens, 10F zenith oculus & volumetric light cone) is generated procedurally in `src/scene/CosmicLibraryScene.tsx`.

---

## 3. Dual-Mode Spiral Rail Navigation
- **Spiral Rail Glide (Scroll / Up-Down)**: Moves smoothly along the central `CatmullRomCurve3` helix while keeping `OrbitControls` free to look around the cosmic void.
- **Vertical Altitude Ruler (`10F` → `1F`) + `Cmd+K` Spotlight**: Right-edge hairline Swiss ruler displays calibration dots (Drafting Red `#DC2626` vs Forest Green `#15803D`) for all 27 stations and flies smoothly to any selected orbit.
