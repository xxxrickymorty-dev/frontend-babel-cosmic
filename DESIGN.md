# BABEL · 20F（二十位作家螺旋文学图书馆）— 视觉与工程设计宪法 (`DESIGN.md`)

> **文档权威声明（Single Source of Truth）**  
> 本文件以当前 `feat/babel-20f-world` 源码（`src/world/contracts.ts`、`src/world/literature20f.ts`、`src/scene/ModularSpiralSpine.tsx`、`src/scene/CosmicLibraryScene.tsx`、`src/components/LiteraryHUD.tsx`）为唯一真相源，记录 **20 层（5 幕 × 4 层）** 垂直文学螺旋图书馆的实际结构常量、楼层映射、画风/材质标准与性能红线。

---

## 1. 核心世界观锁定：20 层垂直文学螺旋图书馆（5 Acts × 4 Floors）

整个 3D 世界设定为**“二十位作家垂直螺旋文学图书馆（BABEL · 20F）”**：提灯朝圣者（`LanternPilgrim.tsx`）沿中央螺旋阶梯从爱琴深海一路攀升至博尔赫斯的巴别穹顶（`floorHeight = 10.5m` × 19 层间隔 = **`199.5m`**，`sanctuaryY = 199.5m`），跨越 **5 幕、4 座幕间门廊（Act Portals）、20 层作家生态、7 套文学画风与 60 本可交互典籍**。

### 贯穿全场的空间视觉锚点（对齐 `src/world/contracts.ts` & `src/scene/ModularSpiralSpine.tsx`）
- **低矮双层阅读矮书柜（O(1) 4-slot 滑动窗口）**：`ribbonRadius: 6.55m`、总高 `bookcaseHeight: 1.42m`，保留开阔视野让每层背景文学景观充分呈现；顶面哑光橡木檐梁经降饱和与边缘倒角压暗处理。
- **四类档案装帧书脊**：实例化拆分为 **旧亚麻布面 / 暗哑羊皮纸 / 做旧小牛皮烫金 / 褪色织物** 4 个独立材质桶，圆弧书脊 + 法式铰链 + 弧形烫金筋带腰封 + 高低/进深（`±1–3cm`）错落。
- **哑光洞石螺旋阶梯**：`stairRadius: 4.8m`、宽 `stairWidth: 1.56m`、`stepsPerFloor: 36`、`turnsPerFloor: 1.0`、`treadTopOffset: 0.14m`，搭配拉丝黄铜扶手（`#C6A96C`）与踏步防滑铜鼻梁。
- **4 座幕间门廊（Act Portals，`ThresholdArch.tsx`）**：位于 `4F→5F`、`8F→9F`、`12F→13F`、`16F→17F` 的文学幕间转场拱门。
- **提灯朝圣者（`LanternPilgrim.tsx`）**：解析式双骨 IK 确保皮靴严格贴合踏步顶面 `y = 0.000`，高哑光羊毛红斗篷（`roughness: 0.93`）与白肩披（`roughness: 0.94`）带顶窄底宽不等距竖向褶皱与织金卷边。
- **双模相机（`PilgrimCameraRig.tsx`）**：`pilgrim`（默认跟随旅人）与 `free`（自由环视）。

### 20 层作家生态与画风映射表（对齐 `src/world/literature20f.ts`）

| 楼层 | 幕次 (`Act`) | 作家与意象 (`title`) | 副标题 (`subtitle`) | 画风 (`artStyle`) | 背景色 (`bg`) | 雾色 (`fog`) | 明暗 (`isLightBg`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`1F`** | Act I 古典史诗与神曲 | **荷马 · 爱琴深海** | `Homer · Odyssey & Iliad` | `ink_blueprint` | `#0E1C2F` | `#13253D` | `false`（深海） |
| **`2F`** | Act I 古典史诗与神曲 | **索福克勒斯 · 剧场** | `Sophocles · Oedipus & Antigone` | `ink_blueprint` | `#E8E3D9` | `#EDE9E0` | `true` |
| **`3F`** | Act I 古典史诗与神曲 | **李白 · 蜀道云山** | `Li Bai · Tang Poetry & Mist` | `ink_blueprint` | `#EFEBE1` | `#ECE6DA` | `true` |
| **`4F`** | Act I 古典史诗与神曲 | **但丁 · 九重神曲** | `Dante · Divine Comedy` | `ink_blueprint` | `#1B1620` | `#20222E` | `false` |
| **`5F`** | Act II 东亚俳句与人文 | **松尾芭蕉 · 浮世道** | `Basho · Narrow Road & Haiku` | `ukiyoe` | `#DCE4EC` | `#DEE5EC` | `true` |
| **`6F`** | Act II 东亚俳句与人文 | **莎士比亚 · 环球幕** | `Shakespeare · The Globe` | `impressionist` | `#161B2E` | `#1A2338` | `false` |
| **`7F`** | Act II 东亚俳句与人文 | **普鲁斯特 · 花园** | `Proust · Swann’s Way` | `impressionist` | `#E8E3D6` | `#ECE6D8` | `true` |
| **`8F`** | Act II 东亚俳句与人文 | **雨果 · 暴风海岬** | `Hugo · Les Misérables & Sea` | `impressionist` | `#162130` | `#1D2A3C` | `false` |
| **`9F`** | Act III 都市现代与魔幻 | **狄更斯 · 雾都钟楼** | `Dickens · London Fog & Bells` | `bauhaus_halftone` | `#232B36` | `#2C3642` | `false` |
| **`10F`** | Act III 都市现代与魔幻 | **托尔斯泰 · 冬铁道** | `Tolstoy · Snow & Viaduct` | `bauhaus_halftone` | `#162133` | `#202E44` | `false` |
| **`11F`** | Act III 都市现代与魔幻 | **马尔克斯 · 马孔多** | `Márquez · Macondo & Butterflies` | `bauhaus_halftone` | `#E8D8C8` | `#ECDCCF` | `true` |
| **`12F`** | Act III 都市现代与魔幻 | **菲茨杰拉德 · 绿光** | `Fitzgerald · The Great Gatsby` | `bauhaus_halftone` | `#0E1828` | `#142238` | `false` |
| **`13F`** | Act IV 科幻黄金与三体 | **圣埃克苏佩里 · 玫瑰** | `Saint-Exupéry · B-612` | `cinematic_pbr` | `#0E1526` | `#141D32` | `false` |
| **`14F`** | Act IV 科幻黄金与三体 | **凡尔纳 · 飞向月球** | `Jules Verne · From Earth to Moon` | `cinematic_pbr` | `#080B12` | `#0B0F18` | `false` |
| **`15F`** | Act IV 科幻黄金与三体 | **阿西莫夫 · 银河基地** | `Asimov · Foundation & Prime Radiant` | `cinematic_pbr` | `#080C18` | `#0C1120` | `false` |
| **`16F`** | Act IV 科幻黄金与三体 | **刘慈欣 · 三体水滴** | `Liu Cixin · Three-Body & Droplet` | `cinematic_pbr` | `#060914` | `#090D1C` | `false` |
| **`17F`** | Act V 荒诞迷宫与巴别 | **卡夫卡 · 城堡迷宫** | `Kafka · The Castle & Stairs` | `cubist_prism` | `#181C26` | `#222735` | `false` |
| **`18F`** | Act V 荒诞迷宫与巴别 | **加缪 · 荒诞灯塔** | `Camus · Noon Sea & Sisyphus` | `cubist_prism` | `#163B66` | `#24588C` | `false` |
| **`19F`** | Act V 荒诞迷宫与巴别 | **卡尔维诺 · 宇宙奇趣** | `Calvino · Cosmicomics & Cities` | `cubist_prism` | `#090D18` | `#0E1324` | `false` |
| **`20F`** | Act V 荒诞迷宫与巴别 | **博尔赫斯 · 巴别穹顶** | `Borges · Library of Babel` | `pure_sanctuary` | `#F7F4EC` | `#F8F5EE` | `true` |

### 生态过渡规则（Plateau Blend Rule）
`evaluateWorldBlend()` 在每层高度 `[0.00 .. 0.72]` 区间严格保持本层纯正天空与雾效基调，仅在 `[0.72 .. 1.00]` 区间通过 `smoothstep` 平滑过渡至上一层。

---

## 2. 材质、光影与后处理标准

- **多通道 PBR 贴图与 CC0 扫描（`src/scene/pbrTextures.ts` · `REFERENCES_CC0.md`）**：核心建筑（浅橡木、洞石、威尼斯石膏、拉丝黄铜、玄武岩）统一使用 `public/textures/*.webp`（含 `uv1` AO 贴图与修复版 `travertine_normal.webp`）；叠加 `scripts/fetch_cc0_scans.py` 拉取的 **15 张 Poly Haven CC0 通道扫描 WebP**（`concrete_wall_009`、`granite_tile_03`、`leafy_grass`、`asphalt_floor`、`wool_boucle`、`rusty_metal_02`）保留文学配色同时提供物理微法线与粗糙度变化；植物采用 4 张羽化 RGBA 图集（`public/textures/botanical/`）配合硬件 `alphaToCoverage: true`。环境光照接入 `public/hdri/puresky_2k.hdr`（`studio_skylight.hdr` 回退）。
- **离线 2-Bounce GI 与局部反射**：`tools/bake_gi_probes.mjs` 生成 `public/baked/gi_probes.json`（24 KB，192 条走廊探针 + 720 条 20F 圣殿探针），由 `src/scene/giProbes.ts` 注入书架空腔与穹顶藻井着色器；`src/scene/LocalReflections.ts` 提供懒加载单次 `CubeCamera`（`64×64 HalfFloatType`）与防油污 4-tap 模糊 Fresnel 水面反射；`src/scene/CosmicShaders.tsx` 提供 `createVolumetricCloudDomeMaterial()` 体积云穹顶（`7f_morning` / `8f_storm` / `3f_cloud_sea` / `10f_twilight`）。
- **夜景分层光照与雾效（`src/scene/CosmicLibraryScene.tsx`）**：
  - `isNocturnalFloor` 仅对夜景/深空楼层（排除 `1F` 海底日光、`18F` 正午与全部浅底楼层）压低 `environmentIntensity` 与主方向光为低角度冷蓝侧月光，由朝圣者提灯近距暖光照明脚下踏步与邻近书脊，形成清晰冷暖对比；`20F` 压低环境均匀白光并强化暖斜射日光光池与藻井层次。
  - 夜景层启用 **线性分层雾（`near = 12m`）**，保持近景书架与踏步通透锐利，12m 外远景逐步溶入主题夜雾；浅底与 `1F`/`18F` 保留 `FogExp2`。
- **防闪烁软阴影与后处理**：启用 `2048×2048` 方向光软阴影并实施 **光源空间 texel 对齐（Shadow-Texel Snapping）** 消除移动闪烁；后处理管线为 `<EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType}>` + `<SMAA />` + 窄半径深度滤波 `<N8AO halfRes aoSamples={6} denoiseSamples={3} aoRadius={0.48} distanceFalloff={0.32} intensity={1.75} />`（支持 `?n8ao=0` 对照测试）+ 收口 `<Bloom />` + `<Vignette />` + `<LiteraryStyleEffect />`（内置 `litSanitize()` NaN/Inf 防黑屏护栏）+ `ToneMappingMode.ACES_FILMIC`。

---

## 3. 核心源码模块索引

- **世界契约与数据**：`src/world/contracts.ts`（`SPIRAL_CONFIG`、`evaluateWorldBlend`、`pilgrimTelemetry`）、`src/world/literature20f.ts`（20 层、5 幕、60 本典籍与多段原文）
- **状态管理**：`src/store/useWorldStore.ts`
- **主场景与渲染管线**：`src/scene/CosmicLibraryScene.tsx`、`src/scene/ModularSpiralSpine.tsx`、`src/scene/ThresholdArch.tsx`、`src/scene/LanternPilgrim.tsx`、`src/scene/PilgrimCameraRig.tsx`、`src/scene/FormaAssets.tsx`、`src/scene/NatureAssets.tsx`、`src/scene/ParallaxBackdrop.tsx`、`src/scene/LiteraryStyleEffect.tsx`、`src/scene/giProbes.ts`、`src/scene/LocalReflections.ts`、`src/scene/CosmicShaders.tsx`、`src/scene/pbrTextures.ts`
- **离线资产与烘焙工具**：`scripts/fetch_cc0_scans.py`（见 `REFERENCES_CC0.md`）、`tools/bake_gi_probes.mjs`（输出 `public/baked/gi_probes.json`）
- **五幕生态组件**：`src/scene/biomes/Act1ClassicalBiomes.tsx`、`Act2HumanistBiomes.tsx`、`Act3ModernistBiomes.tsx`、`Act4SciFiBiomes.tsx`、`Act5InfiniteBiomes.tsx`
- **无框博物馆 HUD 与导演工具**：`src/components/LiteraryHUD.tsx`、`src/components/LiteraryRuler.tsx`、`src/components/BookExcerptDrawer.tsx`、`src/components/DirectorDebugPanel.tsx`（仅 `?debug=1` 启用，含 5×4 `1F–20F` 机位网格、`Hero/Mid/Low/Late` 模式切换、4 座幕间门廊 `before/after`、可折叠大气/风格/镜头滑块及 **Copy Floor Patch**）
- **WebXR 空间体验**：`src/xr/xrStore.ts`、`src/xr/XRExperienceRig.tsx`（支持 Vision Pro `transientPointer` 与手柄，非 XR 桌面优雅回退提示）

### 3.1 水密 Forma 20F 英雄 `.glb` 资产清单（`public/models/20f/` · `FORMA_MODEL_PATHS`）
全部 10 件模型由 Forma CLI 严格水密导出（总计 **723 KB**，单件 **32–158 KB**，`WT=ok NM=0`，底部枢轴 `y=0`），通过 `preloadActFormaModels` / `preloadFloorFormaModels` 按需懒加载：
- **Act I–II & 幕间门廊**：`triremeHull1f`（`1f_trireme_hull.glb`, 37 KB）、`myojinTorii5f`（`5f_myojin_torii.glb`, 35 KB）、`lighthouseLantern8f`（`8f_lighthouse_lantern.glb`, 119 KB）、`portalArchRelief`（`portal_arch_relief.glb`, 44 KB）
- **Act III**：`locomotive10f`（`10f_locomotive.glb`, 158 KB）、`artdecoCrown12f`（`12f_artdeco_crown.glb`, 65 KB）、`greenLantern12f`（`12f_green_lantern.glb`, 121 KB）
- **Act IV–V**：`verneRocket14f`（`14f_verne_rocket.glb`, 68 KB）、`gothicTower17f`（`17f_gothic_tower.glb`, 69 KB）、`escherStair17f`（`17f_escher_stair.glb`, 32 KB）

---

## 4. 2D 博物馆无框 HUD 规范

- **无边框编辑排版**：左上角刊头与多段原文引文（支持 `I · II · III` 段落切换与逐字落下动画）、右上角纯文字导航（`跟随`/`环视`、`漫游`、`声景`、`目录`）、右侧海拔标尺（`20F → 01F`）。
- **浅底光学柔光遮罩**：禁止在主画面引文后加实线卡片框或圆角胶囊底板；在 `20F` 等亮白穹顶背景上，仅使用极轻无边界 `radial-gradient` 纸雾渐隐提升对比度，保持画廊呼吸感。
- **数字排版与图标**：全部数值与楼层编号开启 `tabular-nums`，严禁五彩 Emoji，仅使用克制的单色线性 SVG 与制图红/古铜金强调色。

---

## 5. 性能与安全红线

- `useFrame` 内严禁调用 React `setState`，高频动画通过 Three.js `ref` 与 `pilgrimTelemetry` / `useWorldStore.getState()` 驱动。
- 严格执行单层/邻近层裁剪（`<CulledFloor>` 与 `isFloorNear`），书本、踏步、护栏、建筑与植被全面使用 `InstancedMesh` 与 `mergeGeometries`。
- 校验脚本：`npm run build`（`tsc --noEmit && vite build`）与 `node scripts/verify_world.mjs`（确认 `totalFloors: 20`、`actsFound: 5`、`actPortals: 4`、`artStyles: 7/7`、`booksTotal: 60`）。
- 视觉与回归采集（`scripts/capture_shots.py`）：配合 `PilgrimCameraRig.tsx` 的正则机位（`^(\d{1,2})f_(hero|mid|low|late)$` 与 `^portal_([1-4])_(before|after)$`），支持 `--transition-check`、`--hud-check`、`--mobile-check`、`--xr-check`、`--flicker-check`（冻结/实帧/微移时序稳定性）、`--occlusion-check`（`N8AO` ON vs `?n8ao=0` 光晕溢色检测）、`--audit-crops`、`--update-gallery`（输出 `design/progress.html` 交互分屏审阅台：可拖动分割线、按住 `Space` 切换、靶图透明度叠层 `0–100%`、`2×` 放大镜、`?cam=` 实时链接）与 `--album`（导出 `design/album/` Stage 5 高清画册）。

---

## 6. `v7_final_20f` 终审认证摘要（`v7_r2` · 2026-12-30）

- **结论**：**PASS GATE CLEARED**（报告见 `design/rounds/v7_final_20f/review.md`，评分见 `design/rounds/v7_r2/critic_scores.json`）。
- **核心指标**：`0` 控制台/页面/404 错误、`0` clean 模式浮层、`0 P0`（20 层 + 4 座幕间门廊）；20 张 `*_hero` 均帧 **`60.6 FPS`**（`60.4–61.5`，`14F` 从 `51.8` 升至 `60.6`），9 张 `*_low` 均帧 `60.7 FPS`，4 张 1080p 特写裁剪均帧 `61.0 FPS`；Critic 均分 **`7.46 / 10`**（`v7_r1: 6.66 → v7_r2: 7.46`）。
- **专项检查**：桌面 HUD / `?debug=1` / `?clean=1`、移动端 `390×844`、非 XR 桌面 WebXR 回退提示均 **PASS**。
- **目标靶图**：`design/target_plates/20f/` 已落地 **`20 / 21`** 张（`1F–17F`、`19F–20F` + `7f_closeup_target.png`）；仅 `18f_hero_target.png` 触发 `429 RESOURCE_EXHAUSTED` 配额上限，按规范回退至 `v6_final_20f/18f_hero.png` + 本文件规范审校。

---

## 7. `v8_final_20f` 终审认证摘要（`v8_r2` · 2026-12-30）

- **结论**：**PASS GATE CLEARED**（报告见 `design/rounds/v8_final_20f/review.md`，评分见 `design/rounds/v8_r2/critic_scores.json`）。
- **核心指标**：**`0 P0`**、**`0` 控制台/页面/404 错误**（50+ 验收截图 + 18 张画册大片全绿）；Critic 均分 **`8.01 / 10`**（较 `v7_r2` `7.46` **`+0.55`**，较 `v8_r1` `6.87` `+1.14`）；全 20 层 `*_hero` **`60.4–61.7 FPS`**，9 张 `*_low` **`60.4–60.7 FPS`**，18 张过渡/门廊 **`60.4–61.8 FPS`**。
- **时序稳定性与遮蔽验证**：`--flicker-check` 冻结帧 `frozenAdjPct = 0.000%`（4/4，无静态/着色器抖动；`10F` `live=3.69%` 为飘雪与蒸汽动画）；`--occlusion-check` **`haloBleedClean: true`**（`7F` `9.38×`、`10F` `1.68×`）。
- **UI 与门廊检查**：`portal_1..4` 齐平无穿模；桌面 HUD / `?debug=1` / `?clean=1`、移动端 `390×844`、WebXR 桌面回退提示全部 **PASS**。
- **Stage 5 高清画册（`design/album/`）**：导出 `18` 张 **`2400×1600` (2:3)** 横幅（`landscape/01..18_*.png`，`err=0`）、`9` 张 **`2400×3200` (3:4)** 无缝竖向双联画（`portrait/d01..d09_*.png`）、联系表 `overview_landscape.jpg` / `overview_portrait.jpg`、`cameras.json` 及离线 Refactoring-UI 浏览页 `design/album/index.html`。
- **目标靶图回退说明**：`design/target_plates/20f/` 为 `20 / 21` 张；`18f_hero_target.png` 仍因 `429 RESOURCE_EXHAUSTED` 配额上限回退使用 `v7_r2/18f_hero.png` + 本文件规范审校。
