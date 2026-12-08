# Frontend Babel (Cosmic 10-Tier Edition) — 视觉与工程设计宪法 (`DESIGN.md`)

> **文档权威声明（Single Source of Truth）**  
> 本文件是 `frontend-babel-cosmic` 的**唯一视觉与结构真相源**，取代早期冲突文档（根目录 `frontend_babel_handoff.md` 的 6 层纯白室内图书馆规范，以及 `docs/COSMIC_ARCHITECTURE_GUIDE.md` 的纯 `#0E1013` 墨夜宇宙设定）。  
> **适用范围**：只定义**“做成什么样（What）”**——世界观、10 层生态色板、抗塑料感材质与光影宪法、英雄几何精度标准、2D Braun 瑞士网格 UI 规范与性能红线。具体施工步骤、Subagent 分工与 Critic 验收流程见 [PLAN.md](./PLAN.md)。

---

## 1. 核心世界观锁定：10 层垂直生态跃迁图书馆

整个 3D 世界设定为**“垂直海拔生态跃迁（10-Tier Vertical Biome Ascent）”**：用户沿中央螺旋攀升（M0 锁定目标跨度 `floorHeight = 10.5m` × 9 个间隔 = `94.5m`；当前基线原型为 `13.5m` × 9 = `121.5m`），环境从深海一路穿越地表、高空、平流层、月球与太阳系直抵云端圣殿。

### 贯穿全场的空间视觉锚点（Invariant Architectural Spine — M0 锁定量纲）
无论外部生态如何跃迁，中央螺旋图书馆主体始终保持统一、厚重、可触摸的实体建筑语言（**电影级建筑摄影写实**：Carlo Scarpa 洞石 + 自然浅橡木 + 拉丝黄铜 + 物理软阴影）：
- **3 层通高厚重浅橡木螺旋书墙**（`lightOakRibbon: #CFAF87`，M0 目标 `ribbonRadius: 9.2m`、总高 `3.80m`、进深 `0.95m`，含倒角檐口、3 排书架与底脚踢线）
- **哑光象牙白 / 洞石螺旋阶梯**（`ivoryStep: #F6F5F0`，`stairRadius: 4.8m`、宽 `1.40m`）
- **悬挑洞石/橡木连接桥与展台**（周期性连接 `r = 4.8m` 阶梯 ↔ `r = 7.2m` 标本底座 ↔ `r = 9.2m` 书墙，消除阶梯与书带孤立悬空感）
- **拉丝黄铜扶手与天文轨道圈**（`brushedBrass: #C6A96C`，扶手高 `0.98m`）
- **27 座浑天仪结构标本**（M0 目标 `specimenRadius: 7.2m`）与 **9 座天象观象台**（`observatoryRadius: 11.2m`）

### 10 层生态跃迁表（对齐 `src/data/floors.ts`）

| 楼层 | 星环主题 | 生态地貌 (`biomeTitle`) | 英文标识 (`biomeSubtitle`) | 主背景/基调色 (`bg`) | 光照与氛围性格 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`1F`** | 地基星环 | **深海海床** | `Abyssal Seabed` | `#092D3A` | 水下丁达尔光束、RGB 色散焦散、沉没洞石柱廊、幽暗深海折射 |
| **`2F`** | 秩序星环 | **大地广场** | `Travertine Ground` | `#E6E2D8` | 暖白日光、清晰建筑投影、哑光洞石广场与方尖碑/柱廊基准 |
| **`3F`** | 祛魅星环 | **摩天楼群** | `High-Rise Skyline` | `#DCE4EC` | 晨雾天际线、高层幕墙剪影与冷暖日照对比 |
| **`4F`** | 工艺星环 | **对流层云海** | `Troposphere Clouds` | `#8FAEC9` | 高空漫射日光、体积感积云层与暖白逆光轮廓 |
| **`5F`** | 心智星环 | **平流层极光** | `Stratosphere Horizon` | `#122038` | 地球弧线大气散射、极光薄幕与冷色调星穹过渡 |
| **`6F`** | 行为星环 | **月球环形山** | `Lunar Observatory` | `#0A0C10` | 无大气硬朗斜射日光、高反差月壤坑洼凹凸与深空黑底 |
| **`7F`** | 洞察星环 | **太阳系轨道** | `Solar System Orrery` | `#0A0B0F` | 暖金主阳侧逆光、行星环纹理（土星环卡西尼缝）与黄铜天体仪 |
| **`8F`** | 叙事星环 | **银河系悬臂** | `Milky Way Galaxy` | `#090A0E` | 暖香槟星尘带、暗尘埃带体积纵深与克制星云层次 |
| **`9F`** | 光影星环 | **深空引力透镜** | `Deep Space Singularity` | `#080A0D` | 高对比度引力偏折光环、冷白精密几何与空间静谧感 |
| **`10F`** | 天堂圣殿 | **云端穹顶** | `Heaven Sanctuary` | `#FFFFFF` | 纯白肋拱采光穹顶、三环白金天窗与 27 卷飞升法典展台 |

### 生态过渡规则（Plateau Blend Rule）
沿用并锁定 `evaluateBiomeBlend()` 的高原平台曲线：每层高度的 `[0 .. 0.72]` 区间严格保持本层纯正天空与雾效基调，仅在 `[0.72 .. 1.0]` 区间通过 `smoothstep` 过渡到上一层，严禁低层深海或高层宇宙在攀爬中途混成浑浊灰色。

---

## 2. 根治「塑料感重」：材质、光影与后处理宪法

以下 4 条为导致当前画面塑料感的直接病灶，后续所有修改必须逐条消除：

### 2.1 禁用 Canvas 线条程序纹理充当核心建筑 PBR
- **现状问题**：`src/scene/pbrTextures.ts` 目前用 `Math.sin` 和 `fillRect` 绘制 512×256 的橡木、洞石与黄铜条纹，缺乏真实法线微起伏与高光粗糙度变化，贴到大面建筑上必然呈现廉价塑料玩具感。
- **硬性规范**：
  - 核心建筑材质（**浅橡木**、**哑光洞石**、**威尼斯石膏**、**拉丝黄铜**、**月壤/玄武岩**）必须使用 **真实 1K/2K 无缝多通道 PBR 贴图组（Albedo + Normal + Roughness + AO）**（来源：Poly Haven / ambientCG CC0 资产或 Nano Banana 无缝纹理配合法线/粗糙度贴图）。
  - 在 `src/scene/FormaAssets.tsx` 与 `src/scene/SpiralLibrarySpine.tsx` 中必须同步绑定 `map`、`normalMap`（合理 `normalScale`）、`roughnessMap` 与 `aoMap`（带 `uv2` 或复用 UV），**严禁只用纯色 + 单一 `roughness` 常数覆盖整块模型**。
  - `roughness` 区间参考：哑光石膏/洞石 `0.82–0.94`（带微孔粗糙变化），自然浅橡木 `0.68–0.82`（顺纹微高光），拉丝黄铜 `0.24–0.40` + `metalness: 0.85`（依赖真实环境反射）。

### 2.2 接入真实 HDRI 环境贴图，淘汰纯拼凑 `<Lightformer>`
- **现状问题**：`src/scene/CosmicLibraryScene.tsx` 目前仅靠几个矩形 `<Lightformer>` 生成环境贴图，金属与半哑光表面反射单调、缺乏自然天光渐变。
- **硬性规范**：
  - 引入真实柔和室内/天窗 HDRI（如 `public/hdri/studio_warm_overcast.hdr` 或同级 CC0 HDRI）作为 `<Environment>` 基础反射源，按当前楼层日/夜属性动态调制 `envMapIntensity`（日间层 `0.65–0.90`，深空/深海层 `0.25–0.45`）。

### 2.3 开启真实投影与接地接触感（Ground Contact）
- **现状问题**：`<Canvas shadows={false}>` 关闭了全部阴影，导致阶梯踏步、书架隔板、标本底座与生态地标全部“飘在背景里”，失去物理重量。
- **硬性规范**：
  - 开启渲染器软阴影（`<Canvas shadows="soft">`），在主方向光上配置**随相机海拔移动的 Shadow Camera 跟随盒**（覆盖当前可视 2 层范围，2048×2048 分辨率，精细调校 `shadow-bias` 与 `shadow-normalBias` 消除阴影痤疮与悬浮缝）。
  - 关键底座与广场地面配合接地暗影（Contact Shadow 或实测 AO 凹槽阴影），确保每根柱子、每块岩石、每座展台视觉上“死死压在地面上”。

### 2.4 后处理做减法（禁止低分糊屏与过曝泛光）
- **现状问题**：`CosmicLibraryScene.tsx` 堆叠了全套 6 联后处理（`N8AO` + `GodRays` + `DepthOfField` + `Bloom` + `Noise` + `Vignette`），尤其是 `DepthOfField`（`height={360}`）把远处和斜侧面的木纹/石纹直接模糊成塑料色块。
- **硬性规范**：
  - **默认关闭全局低分 `DepthOfField`**（或仅在特定特写机位/高分辨率下极克制开启，绝不允许糊掉主体建筑材质纹理）。
  - **`Bloom` 严格收口**：保持 `luminanceThreshold >= 1.1`、`intensity <= 0.45`，仅允许 `10F` 天穹光环、太阳日冕与极少数高亮信标触发泛光；橡木、洞石、书本、云层**绝对禁止泛白光**。
  - **克制 `N8AO`**：调低 `intensity` 与 `aoRadius`（如 `aoRadius: 0.75–1.0`, `intensity: 1.2–1.5`），避免建筑转角出现脏黑轮廓线；保留 `ToneMappingMode.ACES_FILMIC`。

---

## 3. 根治「模型简陋」：建筑骨架与英雄资产几何标准

### 3.1 螺旋建筑骨架（`src/scene/SpiralLibrarySpine.tsx`）
- **禁止直角火柴盒拉伸**：淘汰零倒角的矩形断面 `buildRectangularHelixGeometry`。
- **建筑级细部要求**：
  - 书架背板、层板、檐口、阶梯踏步边缘必须有**物理倒角（Bevel / Chamfer）与层次线脚（Trim / Moulding）**，让高光能自然卡在边缘倒角上。
  - 增加结构说服力：书架外缘/底面配置**拉丝黄铜托架、立柱连接件、阶梯底面结构肋板**，以及隔板内侧暗藏的**极细暖白洗墙灯槽**（不触发 Bloom，仅提供局部暖光层次）。
  - 书脊丰富度：无论是静态装饰书脊（`InstancedMesh`）还是 72 本交互字典书，都需具有**厚度/高度/微进深错落**与**真实书脊腰封/装帧凸起**，禁止等高齐平色块排列。

### 3.2 英雄 `.glb` 资产分级标准（`public/models/*.glb`）
现有模型中 `travertine_pavilion.glb` (~21KB)、`orbital_satellite.glb` (~46KB)、`armillary_specimen_c.glb` (~53KB) 过于简陋，必须通过 **Forma MCP** 或 **Headless Blender Python 脚本**重制升级，满足**“三层细节法则”**：
1. **一级大轮廓（Primary Silhouette）**：剪影辨识度高，有明确建筑/精密仪器比例，无粗暴基本体拼接感。
2. **二级次结构（Secondary Forms）**：包含柱础/柱头、基座台阶、齿轮咬合环、悬臂支架、镂空肋拱等过渡结构。
3. **三级微倒角与刻线（Tertiary Micro-Detail）**：所有棱角必须有 Chamfer/Bevel，包含黄铜刻度环、铆钉/螺栓、凹槽嵌线与独立材质槽命名（`oak` / `travertine` / `brass` / `glass` / `oculus_glow`），以便 `FormaAssets.tsx` 精准挂载对应多通道 PBR 贴图。

### 3.3 生态地标去“原语拼接感”（`src/scene/BiomeProps.tsx`）
- **严禁裸基本体**：不得使用直接缩放的 `BoxGeometry`、`CylinderGeometry`、`SphereGeometry` 充当岩石、海带、摩天楼、云团或遗址。
- **样板地标要求**：每层生态至少具备 **1–2 组高精英雄地标**，且严格落地不浮空：
  - `1F 深海海床`：高精度多层起伏海底地形（带真实法线）、倒塌并半埋于泥沙中的古典洞石柱廊与拱门残垣、层次化摇曳海藻群与自然礁石。
  - `2F 大地广场`：带台阶台基、铺地拼缝、倒角方尖碑/古典展亭与尺度对照地标的洞石广场。
  - `10F 天堂圣殿`：带深凹藻井（Coffered Ribs）、三层白金采光天窗、中心讲台与 27 座可点亮精装典籍基座的圣殿穹顶。
  - `3F–9F`：在 1F/2F/10F 验收通过后，按同一英雄资产标准逐批升级摩天楼幕墙细节、体积云层、极光幕布、真实月坑地形、精密太阳系天体仪、银河星尘带与深空透镜结构。

### 3.4 2D 比例前置锁定原则
所有核心半径与层高比例调整（包括相机 FOV 与追尾/环绕距离）必须先体现在 [design/proportions_blueprint.svg](./design/proportions_blueprint.svg)（2D 俯视 + 纵剖面标尺图）中验证尺度感（`floorHeight: 10.5m`、书墙高 `3.80m`、实空比从 ~17% 提升至 ~36%+、`stairRadius: 4.8m`、`specimenRadius: 7.2m`、`ribbonRadius: 9.2m`、`observatoryRadius: 11.2m`），再同步至 `src/scene/visualTokens.ts` 与 `src/scene/SpiralCameraRig.tsx`。

---

## 4. 2D Braun 外壳与 UI 规范（不可妥协）

当打开标本调音台、抽书字典、观象台问答、全局搜索或 `10F` 法典导出时，2D 界面必须严格遵守 **Braun 硬件仪表 + 瑞士印刷网格** 与 **Refactoring UI 七项原则**：
- **色彩与表面**：画廊纸底 `#F5F4F0`、纯白卡片 `#FFFFFF`；优先利用底色明暗差、分块间距（Chunking）与垂直向下偏移的柔和阴影区分层级，**减少冗余实线边框，严禁多层 Card-in-Card 套娃**。
- **三级无衬线墨水**：主 `#18181B` / 次 `#52525B` / 弱 `#A1A1AA`；**彩色背景/徽标上禁止使用中性灰字**（浅语义底配同色系深字）。
- **单强调色纪律**：仅使用 **制图红 `#DC2626`**（未校准/X 光红笔批注，面积 `<5%`）与 **森林绿 `#15803D`**（已校准/通过状态）；可用 `3–4px` 语义强调边条标定视觉锚点。
- **图标与排版**：小尺寸线性 SVG 保持 `18–22px` 原生笔画（严禁强行放大拉伸）；**严禁五彩 Emoji**；全局使用系统无衬线体（Sans-serif），所有数值指标与编号开启 `tabular-nums` 右对齐。
- **X 光防压字 & 文案极简**：所有制图红标尺与批注外置在独立留白槽位，严禁骑压正文；去掉冗余副标签与解释性废话（*Let the layout do the explaining*）。

---

## 5. 性能与安全红线

- **帧率守恒**：目标 60fps；`useFrame` 内严禁调用 React `setState`，所有高频动画通过 Three.js `ref` 与 `useLibraryStore.getState()` 驱动。
- **距离休眠与实例化**：严格保持 `cullFloorRange <= 2` 邻近层计算范围；书本、飘页、泡泡、星尘、碎石统一使用 `InstancedMesh`。
- **AI Slop 隔离铁律**：未校准标本的紫蓝（`#7C3AED` / `#3B82F6`）半透明与臃肿几何仅限存在于 `CosmicSpecimen.tsx` 的 `slopGroup` 内部，校准后平滑坍缩归零，严禁污染主生态光影。
