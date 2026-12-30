# Frontend Babel (Cosmic 10-Tier Edition) — 6 步工作流升级计划 (`PLAN.md`)

> **执行准则**：本计划严格对照 [DESIGN.md](./DESIGN.md)，将 Gemini 4 Argon 官方 3D 工作流的 **6 个核心步骤** 落地为可执行、可量化验收的工程里程碑，专治 **「塑料感重」** 与 **「模型简陋」** 两大痛点。  
> **核心策略（先打穿 3 层样板切片，再铺开全 10 层）**：不要同时修改全部 10 层。先锁定 **`1F 深海海床`**（暗调水下光影代表）、**`2F 大地广场`**（日间洞石/浅橡木材质基准）与 **`10F 天堂圣殿`**（穹顶高潮代表）这 3 个垂直切片，在 Critic 评审达到 **≥ 9/10** 后，再将验证过的 PBR、光影与英雄建模管线推广至 `3F–9F`。

---

## 里程碑总览（对应官方 6 大工作流）

| 里程碑 | 对应官方工作流 | 核心产出 | 通过门禁 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| **M0** | 步骤 1（对齐方向）+ 步骤 6（2D 比例先行） | 文档收口 + `design/proportions_blueprint.svg` | 2D 建筑尺度比例经确认 | 已完成 |
| **M1** | 步骤 5a（干净截图 → 2K 靶图） | `?clean=1` + 固定机位 + `design/target_plates/` | 人类确认 2K 目标渲染图 | 已完成 |
| **M2** | 步骤 4（人类导演控制台与画廊） | `?debug=1` 实时调光面板 + `design/progress.html` | 支持导出 JSON 参数并对比版本 | 已完成 |
| **M3** | 步骤 2（并行 Subagents 施工）+ 步骤 5b | 3 条并行管线重塑 PBR、骨架、`.glb` 与 1F/2F/10F 地标 | `npm run build` 零报错 | 已完成 |
| **M4** | 步骤 3（对抗式 Art Director Critic 闭环） | 4 视角自动截图 + Critic 挑刺打分循环 | `1F / 2F / 10F` 均 **≥ 9/10** | 已完成 |
| **M5** | 全量推广与收尾 | `3F–9F` 分批升级 + 固化参数 + 清理调试入口 | 全 10 层验收通过且稳住 60fps | 已完成 |
| **M6** | Route A 1.0 生产打磨 | WebP 纹理压缩、GLTF 缓存与分包、移动端滑块、弹窗无障碍、三格式法典与 JSON 备份、文档卫生与逻辑校验 | 零报错构建 + Round 23 全门禁 ≥ 9.3/10 | 已完成 |
| **M7** | **20F v7 终版精修与验证** | 10 件水密 Forma `20f/*.glb` 资产 + 懒加载；20F 导演工具链（`*_low/*_late/portal_1..4`、Debug 面板与 Copy Floor Patch、`capture_shots.py` `--transition-check/--xr-check/--update-gallery`）；7 大画风锐化与 60 FPS 恢复；2 轮独立 Critic 闭环 | `0 P0`、全 20F `>= 55 FPS`、`0` err/404、均分 `>= 7.0` | **已完成 (`v7_r2`)** |
| **M8** | **20F v8 扫描、GI 与画册终版** | CC0 Poly Haven 通道扫描 + 羽化植物图集 + `puresky_2k.hdr`；离线 2-Bounce GI 烘焙 + 懒加载 `LocalReflections` + 体积云穹顶；`2048` Texel-Snapped 阴影 + 窄滤波 `N8AO` + `HalfFloatType` / `SMAA`；交互分屏审阅台、`--flicker-check/--occlusion-check` 与 Stage 5 高清画册导出 | `0 P0`、全 20F `>= 55 FPS`、`0` err/404、闪烁/AO 洁净、均分 `>= 8.0` | **已完成 (`v8_r2`)** |

---

## M0 · 止损定型与 2D 比例校准（Workflow 1 & 6）

1. **确立文档唯一真相源**
   - 将 [DESIGN.md](./DESIGN.md) 设为项目唯一视觉宪法；在 `docs/COSMIC_ARCHITECTURE_GUIDE.md` 顶部标注“已归档（由根目录 `DESIGN.md` 替代）”，防止后续 Agent 读到旧的纯 `#0E1013` 设定造成方向漂移。
2. **生成 2D 工程比例蓝图（先锁比例，不动 3D）**
   - 输出 `design/proportions_blueprint.svg`（含米制网格标尺的 **俯视平面图** 与 **纵剖面图**），精确标定：
     - `floorHeight (13.5m)` vs `stairRadius (4.8m)` vs `specimenRadius (7.4m)` vs `ribbonRadius (9.6m)` vs `observatoryRadius (11.2m)` 的空间留白比；
     - 书架单格高宽比、书本厚度/高度范围、踏步宽度与厚度、黄铜扶手高度；
     - `1F`、`2F`、`10F` 三组英雄相机的 FOV、站位半径与注视仰角（避免拍成缩微玩具）。
   - 人类检查 SVG 比例无误后进入 M1。

---

## M1 · 干净视口截图与 2K Nano Banana 目标靶图（Workflow 5a）

1. **支持无 HUD 干净截图与确定性机位参数**
   - 在 `src/App.tsx` 与 `src/scene/SpiralCameraRig.tsx` 中增加 URL 查询参数支持：
     - `?clean=1`：彻底隐藏 `TopHUD`、`AltitudeRuler`、`FloorKnowledgeCard` 及所有浮层按钮（防止生图模型把 UI 当成漂浮标牌）。
     - `?cam=1f_hero|2f_hero|2f_closeup|10f_hero`：直接锁定 4 组确定性相机坐标与目标点，确保每一轮迭代在 `1440×900` 分辨率下像素级同机位对比。
2. **生成 2K 写实目标靶图（Target Plates）**
   - 截取当前基线版本图存入 `design/baseline/`。
   - 调用图像生成工具（Nano Banana）以 **2K 分辨率**对基线图做 1:1 同机位写实重绘，提示词模板：
     > *"Transform this 3D viewport screenshot into a photorealistic architectural render with physically accurate natural oak grain, honed porous travertine stone, brushed brass reflections, crisp chamfered edges, grounded soft shadows, and subtle atmospheric depth. Keep the exact same camera angle, spiral geometry, and layout 1:1 as a visual reference target."*
   - 输出至 `design/target_plates/`，经你确认这几张靶图的质感与光影方向后，正式开工改造 3D 代码。

---

## M2 · 导演实时调光面板与 `progress.html` 进度画廊（Workflow 4）

1. **开发态导演调光面板（`?debug=1` 专属）**
   - 仅当 URL 包含 `?debug=1` 时显示可折叠悬浮面板，暴露核心观感参数：
     - `Hemi / Dir / Rim` 光源强度与色温、`Environment` 强度、指数雾 `fogDensity`
     - 软阴影 `bias / normalBias / radius`
     - 后处理独立开关与数值：`N8AO (intensity/radius)`、`Bloom (threshold/intensity)`、`GodRays (weight/exposure)`、`DepthOfField (enabled/focusRange)`
     - 核心材质参数：`oakRoughness / oakNormalScale`、`travertineRoughness / travertineNormalScale`、`brassMetalness / brassRoughness`
     - 相机 `FOV` 微调
   - 面板内置 **“Copy Settings as JSON”** 按钮：你手动拉出最顺眼的光影与材质数值后，复制 JSON 贴回给 Agent，直接固化写入 `src/data/floors.ts` 与 `src/scene/visualTokens.ts`。
2. **静态对比画廊 `design/progress.html`**
   - 每完成一轮修改，自动将多机位截图写入 `design/progress.html`，按 **「Baseline | Round N | 2K Target Plate」** 三列并排展示并标注版本号与 Critic 得分，一目了然对比收敛情况。

---

## M3 · 并行 Subagents 根治「塑料感」与「模型简陋」（Workflow 2 & 5b）

由主 Agent 严格按文件所有权划分 **3 个并行 Subagent**（互不冲突文件），协同改造 3D 渲染与几何质量：

### Subagent A · 真实 PBR、HDRI 与物理光影管线（主治「塑料感重」）
- **负责文件**：`public/textures/*`、`public/hdri/*`、`src/scene/pbrTextures.ts`、`src/scene/FormaAssets.tsx`、`src/scene/CosmicLibraryScene.tsx`
- **具体任务**：
  1. 用真实无缝 CC0 PBR 贴图组（`albedo + normal + roughness + ao`，含 `Light Oak`、`Honed Travertine`、`Venetian Plaster`、`Brushed Brass`、`Abyssal Stone/Lunar Regolith`）替换 `pbrTextures.ts` 中的程序化 Canvas 条纹。
  2. 在 `FormaAssets.tsx` 与材质工厂中完整挂载 `map` / `normalMap` / `roughnessMap` / `aoMap`。
  3. 接入真实柔和天窗 HDRI，开启 `<Canvas shadows="soft">` 与动态跟随方向的软阴影摄像机。
  4. 收紧后处理：默认关闭糊屏的低分 `DepthOfField`，校准 `N8AO` 与 `Bloom`（阈值 `>= 1.1`），确保与 `design/target_plates/` 的明暗对比和材质哑光/金属质感对齐。

### Subagent B · 螺旋建筑骨架与英雄 `.glb` 资产精修（主治「模型简陋」）
- **负责文件**：`public/models/*.glb`、`src/scene/SpiralLibrarySpine.tsx`、`src/scene/CosmicSpecimen.tsx`
- **具体任务**：
  1. 重构 `SpiralLibrarySpine.tsx` 的螺旋断面生成器：给书架背板、层板、檐口与阶梯踏步增加真实 **Bevel 倒角与线脚**；添加**黄铜托架、立柱五金、阶梯底肋与内嵌暖白微光灯槽**；为 `InstancedMesh` 书脊与 72 本字典书增加高度/厚度错落与装帧脊线。
  2. 使用 **Forma MCP** 或 **Headless Blender Python 脚本**重制升级 `travertine_pavilion.glb`、`orbital_satellite.glb`、`armillary_specimen_a/b/c.glb`、`celestial_observatory.glb`、`heaven_sanctuary_dome.glb`，补齐大轮廓 + 次级结构 + 倒角刻线与规范材质槽命名。

### Subagent C · 样板层生态地标重塑（先做 `1F` / `2F` / `10F`）
- **负责文件**：`src/scene/BiomeProps.tsx`（仅改 `1F`, `2F`, `10F` 相关区块）、`src/scene/CosmicShaders.tsx`
- **具体任务**：
  1. **`1F 深海海床`**：用置换地形替代平板，优化沉没洞石柱廊破损断面与贴地锚固（零浮空），升级自然礁石与层级海藻，精细调整水下 RGB 焦散与 Snell 窗口水面透光。
  2. **`2F 大地广场`**：构建带台阶台基、石板接缝、高精洞石展亭/方尖碑的实体广场，建立清晰的地面投影与尺度对比。
  3. **`10F 天堂圣殿`**：精修肋拱穹顶藻井纵深、三环白金天窗与中心法典讲台，确保 27 个典籍基座与地面严谨咬合。

---

## M4 · 对抗式 Art Director Critic 视觉验收闭环（Workflow 3）

每轮 M3 修改完成后，强制执行以下自动检查，**禁止模型自我满意直接收工**：

1. **自动截取 4 组诊断视图**（无头浏览器在 `?clean=1` 下渲染，覆盖 `1F`、`2F`、`10F`）：
   - **视图 1 · 3/4 全景构图**：检查螺旋体量、生态与建筑融合度、尺度比例。
   - **视图 2 · 材质近景特写**：检查浅橡木纹理、洞石毛孔、黄铜反光、倒角高光是否仍有塑料感。
   - **视图 3 · 低角度贴地检查**：贴近地板/台阶/书架底面，检查柱廊、岩石、书本、展台是否浮空或穿模，检查阴影是否接地。
   - **视图 4 · 线框/性能核查视图**：确认几何拓扑干净、无破面，监控 Draw Call 与 FPS（稳住 55–60fps）。
2. **召唤独立 Critic Subagent 挑刺打分**
   - Critic 必须把这 4 组截图与 `design/target_plates/` 以及 `DESIGN.md` 并排对比。
   - **强制输出**：至少指出 **3 个具体可定位的视觉缺陷**（例如：“2F 阶梯边缘无倒角像纸片”、“1F 沉没柱基悬浮于海床 0.2m”、“橡木表面受强高光仍显油腻塑料感”等）并给出 `0–10` 严格评分。
3. **硬性退出条件**：
   - `1F`、`2F`、`10F` 全部达到 **≥ 9/10**，且 `npm run build` 零报错，方可进入 M5。

---

## M5 · 推广至 `3F–9F` 全量生态与收尾

1. **分批并行推广**：
   - **Batch 1（大气与城市层 `3F–5F`）**：升级摩天楼幕墙细部群、体积感积云、平流层地球弧线与极光光幕。
   - **Batch 2（深空与天体层 `6F–9F`）**：升级真实月坑地形与月面天文台、太阳系精密黄铜天体仪与土星环、银河星尘带、深空引力透镜。
2. **全 10 层复检与固化**：
   - 运行一轮全 10 层 Critic 抽检（重点查相邻楼层 `smoothstep` 过渡是否浑浊、2D Braun UI 在明暗背景下的可读性）。
   - 将最终定版参数固化进代码，`?debug=1` 默认关闭，更新 `design/progress.html` 终版对比记录。

---

## M6 · Route A 1.0 生产级打磨（Production Polish）

1. **资源与包体优化**：全量 PBR 贴图转无损/高质量 WebP、清理未引用纹理、共享 GLTF 模板缓存与分阶段预加载、Vite Vendor 分包与 9 层沙盒按需懒加载。
2. **场景精修与稳定性**：修复 8F 等楼层细节穿插、增加 `?clean=1` 兼容加载进度条与 WebGL context-loss 优雅降级、优化书脊悬停更新频率。
3. **移动端螺旋攀爬**：新增非响应式 `cameraTelemetry.requestedAltitudeY`、画布双指纵向拖曳升降、仅移动端显示的右侧垂直海拔滑块（保持桌面 `AltitudeRuler` 零回归）。
4. **弹窗无障碍与 HUD 细节**：`BraunConsoleModal`、`MasterCodexModal`、`AuditoriumModal`、`SpotlightSearch` 完整支持 `role="dialog"` / `aria-modal` / `aria-labelledby`、遮罩点击关闭与焦点捕获/恢复；底部操作提示可收起为轻量按钮；Row 2 新增「下一待校准」直达入口。
5. **学习闭环与法典导出**：扩展 `codexFmt` 至 `.cursorrules` / `CLAUDE.md` / `AGENTS.md` 三格式编译；新增 `flyToNextUncalibrated()` 与 `frontend-babel-progress.json` 严格校验导出/导入备份；安全化 Web Audio API 自动播放策略防护。
6. **文档卫生与零依赖自检**：归档 `ANTIGRAVITY_STARTUP_PROMPT.txt`、同步 `.cursorrules` §2 十层生态色板、校准 `DESIGN.md` `floorHeight = 10.5m` 基线说明，新增 `scripts/verify_logic.mjs` 校验核心数据不变量。

---

## M7 · 20F v7 终版精修与验收结果（`v7_final_20f` / `v7_r2`）

1. **10 件水密 Forma 英雄资产（`public/models/20f/*.glb`）**：总计 `723 KB`（单件 `32–158 KB`，`WT=ok NM=0`），已全部注册至 `FORMA_MODEL_PATHS` 并通过 `preloadActFormaModels` / `preloadFloorFormaModels` 按需懒加载接入 `1F / 5F / 8F / 10F / 12F / 14F / 17F` 与 4 座幕间门廊（`portalArchRelief`）。
2. **20F 导演与自动化验收工具链**：
   - `PilgrimCameraRig.tsx` 支持正则 `^(\d{1,2})f_(low|late)$` 与 `^portal_([1-4])_(before|after)$`；
   - `DirectorDebugPanel.tsx`（Refactoring UI 规范）升级为 5×4 `1F–20F` 网格、`Hero/Mid/Low/Late` 模式切换、4 座门廊、可折叠大气/风格/镜头滑块及 **Copy Floor Patch**；
   - `scripts/capture_shots.py` 新增 `--transition-check`、`--xr-check`、`--update-gallery`（输出 `design/progress.html` 三列对比画廊：`v6_baseline | Latest | 20F Target`）。
3. **目标靶图与 Critic 终审**：
   - `design/target_plates/20f/` 落地 **20 / 21** 张靶图（仅 `18f_hero_target.png` 因 `429 RESOURCE_EXHAUSTED` 配额上限回退至 `v6_final_20f/18f_hero.png` + `DESIGN.md`）；
   - `v7_r2` **PASS GATE CLEARED**（报告：`design/rounds/v7_final_20f/review.md`）：`0` console/page/404 错误、`0 P0`、全 20 层 `*_hero` 均帧 **`60.6 FPS`**（`60.4–61.5`，`14F` 从 `51.8` 升至 `60.6`）、Critic 均分 **`7.46 / 10`**（`v7_r1: 6.66 → v7_r2: 7.46`），HUD / Mobile `390×844` / WebXR 桌面回退全部通过。

---

## M8 · 20F v8 CC0 扫描、离线 GI 与画册终版（`v8_final_20f` / `v8_r2`）

1. **CC0 扫描与植物图集（`REFERENCES_CC0.md`）**：`scripts/fetch_cc0_scans.py` 输出 15 张 Poly Haven 通道扫描 WebP（`public/textures/scans/`）、修复版 `travertine_normal.webp`、`puresky_2k.hdr` 与 4 张羽化 RGBA 植物图集（`public/textures/botanical/`，`alphaToCoverage: true`）。
2. **光照、反射与防闪烁管线**：
   - `tools/bake_gi_probes.mjs` 烘焙 `public/baked/gi_probes.json`（24 KB），由 `src/scene/giProbes.ts` 驱动走廊与 20F 圣殿 2-Bounce 漫反射 GI；
   - `src/scene/LocalReflections.ts` 实现懒加载单次 `CubeCamera`（`64×64 HalfFloatType`）与防油污 Fresnel 水面；`src/scene/CosmicShaders.tsx` 提供 `createVolumetricCloudDomeMaterial()`；
   - `CosmicLibraryScene.tsx` 升级为 `2048×2048` 光源空间 texel 对齐阴影、窄滤波 `<N8AO>`（支持 `?n8ao=0`）、`<EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType}>` + `<SMAA />` 及 `litSanitize()` NaN/Inf 防黑屏护栏。
3. **审阅工作台与 Stage 5 高清画册**：
   - `scripts/capture_shots.py` 新增 `--flicker-check`、`--occlusion-check`、`--compare-round`、`--album`，将 `design/progress.html` 升级为带可拖动分割线、`Space` 按住对比、靶图透明度叠层（`0–100%`）与 `2×` 放大镜的离线 Refactoring-UI 审阅台；
   - 导出 `design/album/`：`18` 张 `2400×1600` (2:3) 横幅、`9` 张 `2400×3200` (3:4) 无缝双联画、联系表与 `design/album/index.html`。
4. **终审验收（`design/rounds/v8_final_20f/review.md`）**：**PASS GATE CLEARED** — **`0 P0`**、**`0` 错误/404**、`60.4–61.8 FPS`（全 20 `*_hero` / 9 `*_low` / 18 过渡与门廊）、Critic 均分 **`8.01 / 10`**（较 `v7_r2` `+0.55`）、`frozenAdjPct=0.000%`、`haloBleedClean: true`（`7F` `9.38×`、`10F` `1.68×`）；`18f_hero_target.png` 维持 429 配额回退说明。

---

## 附录：可直接复制运行的 `/goal` 启动指令

> **使用建议**：如果你想先和模型确认 `1F / 2F / 10F` 的具体美术风格再开跑，可以先发 `/grill-me 请先阅读 DESIGN.md 和 PLAN.md，带我完成 M0（SVG 比例图）与 M1（2K 目标靶图），先别改 3D 源码。`  
> 如果你想直接全自动跑通升级工作流，把下面这段 `/goal` 指令发给 Antigravity（Gemini 4 Argon / Neon）：

```text
/goal 请严格阅读 `frontend-babel-cosmic/DESIGN.md`（唯一视觉宪法）与 `frontend-babel-cosmic/PLAN.md`（6 步升级计划），在不破坏现有 27 展湾 / 72 本字典书 / 9 座观象台 / Braun UI 交互逻辑的前提下，重点解决「塑料感重」与「模型简陋」两大问题：

1. 先执行 M0 + M1：建立 `design/proportions_blueprint.svg` 校准尺度比例；在 `App.tsx` 与 `SpiralCameraRig.tsx` 加入 `?clean=1`（隐藏全部 HUD）与 `?cam=1f_hero|2f_hero|2f_closeup|10f_hero` 固定机位；截取 1F/2F/10F 干净基线图并用生图工具生成 2K 同机位写实目标靶图存至 `design/target_plates/`，同时搭建 `?debug=1` 导演调光面板（含 Copy Settings as JSON）与 `design/progress.html` 对比画廊。
2. 在 M3 阶段必须编排 3 个并行 Subagents（A：真实多通道 PBR 贴图 + HDRI + 软阴影 + 精简后处理；B：倒角螺旋书架/阶梯骨架 + Forma/Headless Blender 精修全套 `.glb` 英雄资产；C：重塑 1F/2F/10F 高精生态地标与零浮空锚固），逐项对齐 `design/target_plates/`。
3. 每轮迭代结束必须执行 M4：在 `?clean=1` 下自动渲染 1F/2F/10F 的 4 个视角截图（3/4 全景、材质特写、低角度贴地检查、线框/FPS 检查），更新 `design/progress.html`，并调用独立的 Adversarial Art Director Critic Subagent 对照 `DESIGN.md` 和 2K 靶图逐项挑刺（至少列出 3 条具体缺陷并打分）。
4. 不断循环修复，直到 Critic 对 1F、2F、10F 的评分全部 ≥ 9/10 且 `npm run build` 零报错后，再按 M5 分两批推广至 3F–9F 全量楼层并完成终版验收。
```
