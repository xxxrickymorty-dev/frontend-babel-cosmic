# 「艺术史漫游」3D 绘画传送门技术调研 & 本项目 Swarm 自我迭代实战手册

> **文档目的**：完整拆解 Alex Zerntev（`@alexyz`）在 2026 年 12 月刷屏的 *"A Walk Through Art History"*（又称 *Portal into the Artist's Mind*，展示于 `anysims.net`）背后的实时 3D 渲染技术栈，并结合当前工程 **`frontend-babel-cosmic`（v4.0.0：Vite + React 18 + TypeScript + Three.js + R3F + Drei + Postprocessing + Zustand）** 给出一套可直接执行的 **Antigravity `/swarm` 持续自我迭代手册**。

---

## 目录

1. [第一部分：参考案例拆解——「艺术史漫游」为什么惊艳？](#第一部分参考案例拆解艺术史漫游为什么惊艳)
2. [第二部分：核心技术架构调研——如何用 Three.js / R3F 做成这样？](#第二部分核心技术架构调研如何用-threejs--r3f-做成这样)
3. [第三部分：本项目如何开启 Antigravity `/swarm` 进行持续自我迭代](#第三部分本项目如何开启-antigravity-swarm-进行持续自我迭代)
4. [第四部分：开箱即用——两套可直接复制的 `/swarm` 启动指令模板](#第四部分开箱即用两套可直接复制的-swarm-启动指令模板)
5. [第五部分：常见踩坑与排查速查表](#第五部分常见踩坑与排查速查表)

---

## 第一部分：参考案例拆解——「艺术史漫游」为什么惊艳？

该作品并非视频生成模型渲染的离线短片，而是由 **Claude Opus 5.6** 在单次/迭代编码工作流中直接生成的 **100% 实时可交互 3D WebGL 程序**。浏览器打开即可沿路径漫游，实时渲染不同艺术流派的笔触、配色与空间转场。

### 对照截图的画面五要素拆解

| 要素 | 截图表现 | 技术本质与作用 |
| :--- | :--- | :--- |
| **1. 印象派主世界（框外）** | 柔和粉金黄昏天空、地中海山坡别墅与柏树剪影、海湾白帆、冷紫阴影与暖黄高光、随风摆动的笔触草地与花丛 | 3D 低/中模程序化场景 + 世界空间笔触贴片 + 印象派色调偏移 + 各向异性 Kuwahara 滤波 |
| **2. 跨流派画框传送门（画面中央）** | 外框本身带点彩马赛克厚涂肌理；框内小径、地平线与框外 **像素级透视连续**，但画风骤变为高饱和度点彩派 / 后印象派（亮黄、钴蓝、朱红） | 双 `WebGLRenderTarget`（或 Stencil Mask 分流）+ 斜近裁剪面 + 屏幕空间 UV 投影，各自跑不同的 NPR Shader |
| **3. 情感与尺度锚点（前景小径）** | 一只领路的金毛犬（同类演示中亦有橘猫）沿小径在前跑动 | 程序化分层几何 + 正弦步态与前瞻朝向插值；提供天然比例尺、景深参照与叙事引导 |
| **4. 笔触纸条流派标牌（左下角）** | 带手绘油画白底撕边质感的 `Impressionism` 浮标 | SVG/CSS 滤镜或带噪点 Alpha 遮罩的轻量 UI 叠加层，随当前 `activeEra` 平滑切换 |
| **5. 连续路径漫游体验** | 沿路径走向画框并穿过它，瞬间进入框内艺术时代，前方继续出现通往下一时代（印象派 → 点彩派 → 后印象派 → 浮世绘 → 立体主义 → 波普艺术）的新画框 | `THREE.CatmullRomCurve3` 样条导轨 + 有符号平面距离翻转检测，实现零黑屏无缝换世界 |

---

## 第二部分：核心技术架构调研——如何用 Three.js / R3F 做成这样？

### 整体渲染管线

```mermaid
flowchart TD
    Cam["Main Camera (CatmullRom 漫游轨)"] --> WorldA["World A: 当前时代场景 (Era N)"]
    Cam --> PCalc["Portal Camera 姿态对齐 + 斜近裁剪面"]
    PCalc --> WorldB["World B: 下一时代场景 (Era N+1)"]

    WorldA --> RTA["WebGLRenderTarget A"]
    WorldB --> RTB["WebGLRenderTarget B"]

    RTA --> NPRA["Era N NPR 后处理 (Kuwahara / 色彩偏移 / 画布纹)"]
    RTB --> NPRB["Era N+1 NPR 后处理 (点彩 / 旋涡笔触 / 网点)"]

    NPRA --> Comp["Portal Surface 合成 (Screen-Space UV 采样 RT B)"]
    NPRB --> Comp
    Frame["厚涂马赛克画框网格 + 领路宠物"] --> Comp
    Comp --> UI["流派纸条标牌 + ?clean=1 / ?debug=1 调试外壳"]
```

---

### 支柱一：非真实感绘画着色器管线（NPR Painterly Pipeline）

#### 为什么单纯叠一层全屏滤镜会失败？
如果只在最终画面套一层静态屏幕滤镜（或噪声贴图），相机移动时会出现严重的 **「淋浴门效应（Shower-Door Effect）」**：笔触像贴在镜头玻璃上的静态油污，物体在玻璃后面滑动，彻底丧失油画的体积感与沉浸感。

#### 四层协同解法

1. **几何 / 世界空间笔触层（根治淋浴门效应）**
   - 树冠、草丛、花簇、云团使用 `InstancedMesh` 批量渲染朝向相机（或半公告牌）的油画笔触贴片（Brushstroke Cards）。
   - 在顶点着色器中叠加低频风场正弦摆动，使每一笔颜料**锚定在 3D 物体表面**并随视角产生真实视差。
2. **各向异性 Kuwahara 滤波（Anisotropic Kuwahara Filter）**
   - **传统方形 Kuwahara** 按固定水平/垂直四象限取均值与方差，容易在斜边产生锯齿方块感。
   - **各向异性版本**先用 Sobel 算子计算图像梯度并构造 **结构张量（Structure Tensor）** $J$，提取局部主方向角 $\phi$ 与各向异性度 $A$；再将 8 个扇形采样核沿边缘切线方向拉长并旋转，在抹平琐碎细节、形成油画块面的同时死死保住建筑屋檐、树干和道路的清晰轮廓。
   - 在 `@react-three/postprocessing` 中继承 `postprocessing` 的 `Effect` 封装自定义 Pass，核心 GLSL 骨架如下：

```glsl
// 概念骨架：Structure Tensor -> 拉伸椭圆核 -> 8 扇区方差加权均值
uniform float uRadius;      // 笔刷半径，例如 4.0 ~ 6.0
uniform float uHardness;    // 方差权重锐度，例如 8.0
uniform float uAlpha;       // 各向异性拉伸控制，例如 1.0

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 texel = texelSize;
  // 1) Sobel 梯度构造结构张量 (Jxx, Jyy, Jxy) 并做小核高斯平滑
  vec3 t = sampleSmoothedStructureTensor(inputBuffer, uv, texel);
  float lambda1 = 0.5 * (t.x + t.y + sqrt(pow(t.x - t.y, 2.0) + 4.0 * t.z * t.z));
  float lambda2 = 0.5 * (t.x + t.y - sqrt(pow(t.x - t.y, 2.0) + 4.0 * t.z * t.z));
  vec2 dir = normalize(vec2(lambda1 - t.x, -t.z) + 1e-5);
  float phi = atan(dir.y, dir.x);
  float anisotropy = (lambda1 + lambda2 > 1e-5) ? (lambda1 - lambda2) / (lambda1 + lambda2) : 0.0;

  // 2) 计算旋转与拉伸矩阵，使采样椭圆沿边缘切线延展
  float a = uRadius * clamp((uAlpha + anisotropy) / uAlpha, 0.2, 2.5);
  float b = uRadius * clamp(uAlpha / (uAlpha + anisotropy), 0.2, 2.5);
  mat2 SR = mat2(cos(phi) / a, -sin(phi) / b, sin(phi) / a, cos(phi) / b);

  // 3) 累加 8 个扇区的均值 m[k] 与方差 s[k]
  //    使用 w[k] = 1.0 / (1.0 + pow(uHardness * variance[k], 4.0)) 加权混合
  vec3 painterly = computeEightSectorWeightedMean(inputBuffer, uv, texel, SR, uHardness);
  outputColor = vec4(painterly, inputColor.a);
}
```

3. **印象派色彩理论偏移与阴影重构**
   - 印象派拒绝纯黑阴影，依赖**同时对比（Simultaneous Contrast）**。
   - 在着色器末尾计算亮度 `luma = dot(col, vec3(0.299, 0.587, 0.114))`：将暗部（低 `luma`）推向冷蓝/薰衣草紫（如 `#4A4E7A`），将亮部（高 `luma`）推向暖黄/珊瑚橙（如 `#FFD28A`），阴影自然通透。
4. **亚麻画布与厚涂肌理（Canvas Grain & Impasto Bump）**
   - 采样无缝高频亚麻画布法线/高度图，微扰 UV（幅度 `0.0008 ~ 0.0015`）并做轻量 `overlay` 叠乘，赋予大面积天空与墙面可触摸的颜料肌理。

#### 多艺术流派 Shader 预设矩阵

| 流派 | 核心着色器 / 滤波策略 | 笔触形态 | 色板与阴影规则 | 代表性场景元素 |
| :--- | :--- | :--- | :--- | :--- |
| **Impressionism（印象派）** | 各向异性 Kuwahara + 暖高光/冷紫阴影 + 轻微色相抖动 | 短斜向平头笔触 | 禁用纯黑；暗部偏紫蓝，亮部偏暖金 | 别墅、柏树、花海小径、海湾白帆 |
| **Pointillism（点彩派）** | Voronoi / 抖动网格圆点采样 + 纯色并置光学混合 | 密集圆点/短矩形点 | 极高饱和度，原色相邻不混调 | 公园草坪、阳伞、点彩马赛克画框 |
| **Post-Impressionism（后印象派）** | Flow Field（旋涡流场）驱动 UV 扭曲 + 强对比 Kuwahara | 长弧形厚涂旋涡 | 普鲁士蓝、铬黄、橙红强烈互补 | 旋转星空、火焰状柏树、麦田小路 |
| **Ukiyo-e（浮世绘）** | 阶梯色带量化（Posterize）+ 深度/法线 Sobel 墨线描边 + 宣纸纹 | 平涂木版色块 | 靛蓝、朱砂、米黄、低饱和留白 | 巨浪、远山剪影、鸟居、樱花飘片 |
| **Cubism（立体主义）** | 多平面视差切片 / Voronoi 晶面法线量化 + 视角错位 | 锋利多边形切面 | 赭石、灰蓝、橄榄绿、炭褐 | 拆解重建的建筑立面与悬浮乐器 |
| **Pop Art（波普艺术）** | 45° Ben-Day 半色调网点 + 粗黑轮廓线 + 高阈值色阶映射 | 网点与硬边色块 | 霓虹洋红、荧光黄、青蓝、纯黑 | 漫画式对话泡、几何重复地标 |

---

### 支柱二：无缝跨流派画框传送门（Seamless Cross-Style Portal）

#### 方案 A（推荐）：双 `WebGLRenderTarget` + 斜近裁剪面 + 屏幕空间 UV 投影

最适合“框外印象派、框内点彩派”这种**着色器差异极大**的跨画风传送门：
1. **主世界渲染**：`mainCamera` 渲染 `World A` 至 `rtA`，应用 `Era N` 的 NPR 后处理。
2. **传送门视角对齐**：`portalCamera` 同步主相机姿态（或按相对矩阵变换到 `World B` 对应坐标）。
3. **斜近裁剪面（Oblique Near-Plane Clipping）**：修改 `portalCamera.projectionMatrix` 的第 3 行，把近裁剪面精准贴合在画框平面上，彻底剔除位于画框“背面”却挡在镜头前的树枝或山体。
4. **屏幕空间 UV 合成**：画框内部面片的 `ShaderMaterial` 不使用模型自身 UV，而是把裁剪空间坐标转换成屏幕 UV 采样 `rtB`——无论玩家左右探头还是走近走远，框内外小径与地平线始终 **100% 透视严丝合缝**。

```ts
// TypeScript：将 portalCamera 的近裁剪面强制贴合目标画框平面
export function applyObliqueNearClipPlane(
  portalCamera: THREE.PerspectiveCamera,
  portalNormalWorld: THREE.Vector3,
  portalPointWorld: THREE.Vector3
): void {
  const clipPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    portalNormalWorld.clone().normalize(),
    portalPointWorld
  );
  clipPlane.applyMatrix4(portalCamera.matrixWorldInverse);
  if (clipPlane.constant >= 0) return; // 相机在画框背面时跳过

  const proj = portalCamera.projectionMatrix.clone();
  const q = new THREE.Vector4(
    (Math.sign(clipPlane.normal.x) + proj.elements[8]) / proj.elements[0],
    (Math.sign(clipPlane.normal.y) + proj.elements[9]) / proj.elements[5],
    -1.0,
    (1.0 + proj.elements[10]) / proj.elements[14]
  );
  const c = new THREE.Vector4(
    clipPlane.normal.x,
    clipPlane.normal.y,
    clipPlane.normal.z,
    clipPlane.constant
  );
  c.multiplyScalar(2.0 / c.dot(q));

  proj.elements[2] = c.x;
  proj.elements[6] = c.y;
  proj.elements[10] = c.z + 1.0;
  proj.elements[14] = c.w;
  portalCamera.projectionMatrix.copy(proj);
}
```

```glsl
// Vertex Shader：输出裁剪空间坐标
varying vec4 vClipPos;
void main() {
  vClipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vClipPos;
}

// Fragment Shader：用屏幕空间 UV 采样已做过 Era N+1 后处理的 rtB
uniform sampler2D uPortalTex;
varying vec4 vClipPos;
void main() {
  vec2 screenUV = (vClipPos.xy / vClipPos.w) * 0.5 + 0.5;
  gl_FragColor = texture2D(uPortalTex, screenUV);
}
```

#### 方案对比：双 RenderTarget vs Stencil Buffer + Mask

| 对比维度 | 方案 A：双 `WebGLRenderTarget` + 斜裁剪 | 方案 B：Stencil Buffer + Portal Mask Buffer |
| :--- | :--- | :--- |
| **跨流派画风差异上限** | **极高**（框内外可运行完全独立的材质、光照、粒子与多 Pass 后处理） | 中（通常共享一个主后处理 Pass，在 Shader 内按 `mask` 值分支） |
| **GPU / 显存开销** | 较高（需要 2 张全屏 RT，可对框内 `rtB` 降采样到 `0.75x` 省算力） | 较低（仅多 1 张低开销 Mask 通道） |
| **防穿帮难度** | 中（需正确处理斜近裁剪面与深度精度 `near/far` 收紧） | 较低（模板缓冲天然按像素裁剪，适合纯几何/统一着色器场景） |
| **推荐场景** | **「艺术史漫游」主推**（印象派/点彩/浮世绘/立体主义强对比） | 轻量同画风建筑传送门 / 镜面窗口 |

#### 无感穿越与防穿帮细节
- **零卡顿穿越检测**：每帧计算相机相对于画框平面的有符号距离 `d = dot(camPos - portalPos, portalNormal)`。当上一帧 `d > 0` 而当前帧 `d <= 0` 且相机位于画框矩形投影内时，瞬间交换 `activeEra` 与 `nextEra` 引用并预加载 `Era N+2`。
- **近裁剪面防穿透**：当相机距画框 `< camera.near * 2.5` 时，临时给画框内表面加一个微小的向后厚度（Portal Box Volume）或微调渲染剔除策略，防止穿越瞬间露出一帧框外原世界背景。

---

### 支柱三：路径漫游、程序化领路宠物与资产装配

1. **样条导轨漫游（Spline Rail）**
   - 使用 `THREE.CatmullRomCurve3` 串联各时代地标与画框中心，滚轮或方向键控制归一化进度 `u`（`0..1`），仅叠加小范围鼠标视差偏角（例如 `±8°`）。
   - **好处**：玩家始终处于美术最佳取景框内，既能自由张望，又彻底避免走到场景边缘看到穿帮背面。
2. **程序化领路宠物（Golden Dog / Orange Cat）**
   - 无需导入复杂 FBX 骨骼动画，仅用分层圆角胶囊/低模几何（躯干、头部、垂耳、四肢、多节尾巴）组合：
     - `pos = curve.getPointAt(clamp(u + 0.035, 0, 1))`，始终领跑在玩家前方约 `3~4m`；
     - 四肢与尾巴在 `useFrame` 中用错相位 `Math.sin(t * speed)` 驱动轻快小跑；
     - 玩家停步超过 1.5s 时，状态机切至 `idle_lookback`，头部通过 `Quaternion.slerp` 转回望向相机。
3. **与本项目 `frontend-babel-cosmic` 的技术栈复用映射**

| 现有文件 / 模块 | 已有能力 | 落地「艺术史漫游」时如何复用 |
| :--- | :--- | :--- |
| [package.json](../package.json) | 已安装 `three@^0.169.0`、`@react-three/fiber`、`@react-three/drei`、`@react-three/postprocessing`、`postprocessing`、`zustand` | **零新增核心依赖**即可实现双 RT 传送门、自定义 Kuwahara Effect 与样条漫游 |
| [src/scene/CosmicShaders.tsx](../src/scene/CosmicShaders.tsx) | 已有自定义 GLSL 天穹、RGB 焦散、水面 Snell 窗口着色器模式 | 沿用相同 `ShaderMaterial` / `useFrame` 零 `setState` 规范，新增 `PainterlyEffects.tsx` |
| [src/scene/SpiralCameraRig.tsx](../src/scene/SpiralCameraRig.tsx) | 已有 `?cam=` 确定性机位预设与平滑插值体系 | 复刻相同 URL 参数机制，用于固定机位截图与跨轮次像素级对比 |
| [src/components/DirectorDebugPanel.tsx](../src/components/DirectorDebugPanel.tsx) | 已有 `?debug=1` 实时调参面板 + JSON 导出 | 扩展暴露 `kuwaharaRadius`、`hardness`、`brushScale`、`shadowTint`、`portalOffset` 实时微调 |
| [scripts/capture_shots.py](../scripts/capture_shots.py) & [design/progress.html](../design/progress.html) | 已有 Playwright 无头 WebGL 多机位截图、600ms 预热测 FPS、Console/404 采集与三列对比画廊 | **直接复用整套自动视觉验收闭环**，作为 Swarm 迭代的核心门禁 |

#### 两条落地演进路线
- **路线 A（融合现有 10 层图书馆）**：在 `frontend-babel-cosmic` 的楼层跃迁节点或 2F/10F 展湾中，把现有“生态切换”增强为可穿越的「艺术史画框传送门 / 绘画滤镜模式」，保留 27 展湾与 Braun UI 主体。
- **路线 B（独立分支/新路由，推荐先验证效果）**：从当前干净提交 `bdbee0b` 切出新分支 `feat/art-history-walk`（或增加 `?mode=artwalk` 路由），复用现有依赖、调试面板与 `scripts/capture_shots.py` 基建，独立打造高完成度的「印象派 → 点彩派 → 后印象派 → 浮世绘」漫游 Demo。

---

## 第三部分：本项目如何开启 Antigravity `/swarm` 进行持续自我迭代

### 1. 为什么单次生成达不到截图效果？——「视觉闭环」才是关键

单靠一条 Prompt 一次性盲写 3D WebGL 场景，几乎必然遭遇四个顽疾：**浮空穿模、颜色发灰像塑料、Shader 报错或眩光过曝、帧率崩溃**。真正让 3D 作品跨过“Demo 感”门槛的，是 **闭环自迭代**：

> **编码修改 → `npm run build` 校验 → 无头浏览器渲染 `?clean=1` 多机位截图 → 独立评审 Agent 盲审打分并挑刺 → 定向派单返工**

好消息是，**`frontend-babel-cosmic` 目前已具备极佳的 Swarm 自治基础**：
- 已初始化 Git 仓库（基线提交 `bdbee0b`），支持隔离工作区并行开发；
- 已确立唯一视觉宪法 [DESIGN.md](../DESIGN.md) 与分阶段计划 [PLAN.md](../PLAN.md)；
- 已备齐自动化截图与性能探针脚本 [scripts/capture_shots.py](../scripts/capture_shots.py)（支持 `1f_hero`..`10f_hero`、`2f_closeup`、`1f_low`、`2f_low`、`10f_low`、`2f_wireframe` 及 `--hud-check`）；
- 已沉淀 `design/target_plates/` 目标靶图、`design/baseline/` 基线、`design/rounds/round1` ~ `round16` 历史快照与可视化对比画廊 [design/progress.html](../design/progress.html)。

---

### 2. Antigravity 四种多 Agent / 自治模式选型对比

| 模式 | 核心特点 | 通信与工作区 | 最适合本项目的场景 |
| :--- | :--- | :--- | :--- |
| **Subagents** | 单次后台委派（调研、单文件改造、审查），完成后回报主对话 | 点对点消息；默认共享工作区 | 临时调研、单模块修复、查文档（几秒~几分钟） |
| **`/goal`** | 单主循环自治执行（原 [PLAN.md](../PLAN.md) 附录方式），不中断确认直至达标 | 单上下文或少量 Subagent | 串行里程碑推进、规则清晰的自动化收尾 |
| **`/swarm`（最推荐）** | **多角色并行 + 共有消息板（Shared Board）+ 独立 `@verifier` 审查循环**；`waiting` 成员零 Token 消耗 | 追加式 Board `@name` 通信；作者可用 `share` / `branch` 隔离工作区 | **同时推进 Shader / 建模 / UI 并以视觉截图闭环持续自迭代** |
| **`/teamwork`** | 长期跨天仓库级工程框架，含 Sentinel 与多级审计门禁（Critic/Challenger/Auditor） | 独立项目目录 + 里程碑文档交接 | 数十文件重构、跨天多阶段大型仿真工程 |

---

### 3. `/swarm` 在本项目的推荐角色拓扑与闭环流程

```mermaid
sequenceDiagram
    participant C as Coordinator (主对话统筹)
    participant S as "@shader-artist" (share/branch)
    participant W as "@world-builder" (share/branch)
    participant U as "@ui-director" (share/branch)
    participant V as "@verifier" (inherit 只读验收)
    participant M as "@monitor" (防停滞守望)

    C->>S: brief (负责 PBR/NPR Shader、光照雾效与后处理)
    C->>W: brief (负责 3D 骨架、地标、传送门/宠物与 GLB)
    C->>U: brief (负责相机轨、?clean=1/?cam=/?debug=1 与标牌 UI)
    par 并行开发
        S-->>C: 提交着色器分支改动
        W-->>C: 提交几何与资产分支改动
        U-->>C: 提交相机与 UI 分支改动
    end
    C->>C: 按文件所有权合入当前迭代分支
    C->>V: 触发 Round N 验收 (build + capture_shots.py)
    V->>V: 读取截图/FPS/报错，对照 DESIGN.md & target_plates
    alt 未达标 (任一维度 < 9.0 或有报错/浮空)
        V-->>C: 在 Board 输出分数 + ≥3 条可定位缺陷并 @对应Worker
        C->>S: 定向返工指令（仅派给有缺陷的角色）
    else 全部达标 或 触发熔断 (maxRounds=6 / 连续2轮涨幅<0.3)
        V-->>C: 输出终版评分报告与 progress.html 总结
        C-->>M: 结束巡检，清理临时工作区并交付用户
    end
```

#### 实时观测与人工干预方式
- **Swarm UI 面板**：在 Antigravity 应用中通过 Overview / Board / Graph 视图实时查看每个 Worker 的状态（`working` / `waiting` / `stopped`）和消息流。
- **CLI 快捷键**：使用 `/swarm board` 或 `Alt + S` 打开共享消息板。
- **零成本待机与随时纠偏**：处于 `waiting` 状态的 Worker 不会消耗 Token，只有被 `@mention` 唤醒时才执行；人类随时可以在 Board 上直接留言叫停方向或补充审美意见。

---

### 4. 启动 `/swarm` 前的 5 项必做准备清单

1. **Git 分支保护（必须）**
   ```powershell
   cd "c:\Users\damn\Desktop\前端学习\frontend-babel-cosmic"
   git status
   # 若继续优化 10 层宇宙图书馆：
   git checkout -b swarm/polish-all-tiers
   # 若新开艺术史漫游 Demo：
   # git checkout -b feat/art-history-walk
   ```
   确保启动前工作树干净，避免 `workspace: "share"` 或 `"branch"` 拉出脏基线。

2. **锁定唯一视觉真相源与目标靶图**
   - 精修宇宙图书馆：直接使用 [DESIGN.md](../DESIGN.md) 与 `design/target_plates/*.png` 作为硬基准；
   - 打造艺术史漫游：建议先用 `/grill-me` 或生图工具生成 2~4 张 2K 风格参考图放入 `design/target_plates/artwalk_*.png`，防止 Swarm 在审美上左右摇摆。

3. **固化严格的文件所有权矩阵（杜绝合并冲突）**

   | 角色 | 工作区模式 | 独占可写路径（宇宙图书馆 / 艺术史漫游） | 严禁修改 |
   | :--- | :--- | :--- | :--- |
   | **Coordinator** | `inherit` | `package.json`、`src/data/types.ts`、`src/scene/visualTokens.ts`、`design/progress.html`（及分支合并） | 具体业务 Shader 细节（只发 Brief 和做集成） |
   | **`@shader-artist`** | `share` | `src/scene/CosmicShaders.tsx`、`src/scene/pbrTextures.ts`、`src/scene/CosmicLibraryScene.tsx`（灯光/后处理区）、新增 `src/scene/PainterlyEffects.tsx` | `BiomeProps.tsx`、`components/*` |
   | **`@world-builder`** | `share` | `src/scene/SpiralLibrarySpine.tsx`、`src/scene/BiomeProps.tsx`、`src/scene/biomes/*`、`src/scene/CosmicSpecimen.tsx`、`src/scene/FormaAssets.tsx`、`public/models/*`、新增 `PortalFrame.tsx` / `GuidePet.tsx` | `CosmicShaders.tsx`、`components/*` |
   | **`@ui-director`** | `share` | `src/scene/SpiralCameraRig.tsx`、`src/components/*`、`src/store/useDirectorStore.ts`、`scripts/capture_shots.py` | 3D 材质与几何文件 |
   | **`@verifier`** | `inherit` | 仅写验收报告至 `design/rounds/roundN/` | **严禁修改 `src/` 下任何业务代码**（保持评审独立性） |

4. **扩展确定性验收机位（`scripts/capture_shots.py`）**
   - 现有宇宙图书馆已支持：`1f_hero`、`2f_hero`、`2f_closeup`、`10f_hero`、`1f_low`、`2f_low`、`10f_low`、`2f_wireframe` 及 `3f_hero`..`9f_hero`。
   - 若做艺术史漫游，在 `SpiralCameraRig.tsx` 与 `scripts/capture_shots.py` 中新增 5 个固定机位：
     - `era_impressionism_hero`（全景构图 + 画框透视对齐检查）
     - `portal_threshold`（距画框 1.2m 近距检查斜裁剪面与框边接缝）
     - `era_pointillism_hero`（穿越后主世界色彩与笔触检查）
     - `pet_closeup`（前景领路宠物接地阴影与几何细节检查）
     - `wireframe_perf`（拓扑密度 + FPS 检查）
   - **硬性自动化门禁**：`npm run build`（含 `tsc --noEmit`）零报错、`consoleErrors == 0`、`pageErrors == 0`、`failedUrls == 0`、`fps >= 55`（注意无头软件 WebGL 会偏低，需以相对基线或 GPU 加速环境判定）。

5. **配置收敛条件与防烧 Token 熔断护栏**
   - **成功退出**：硬性工程门禁全绿 **且** `@verifier` 对所有目标机位的评分均 **≥ 9.0 / 10**。
   - **熔断停机**：达到 `maxRounds = 6` **或** 连续 2 轮综合分增幅 `< 0.3`，立即停止循环，向人类汇报最佳轮次、得分曲线与卡点。
   - **收尾清理**：先确认所有有用改动已合并到当前分支并 `npm run build` 通过，再通知 Coordinator 结束 Worker，避免未合并分支被销毁。

---

## 第四部分：开箱即用——两套可直接复制的 `/swarm` 启动指令模板

> **使用提示**：在 Antigravity 对话框中直接粘贴整段文本发送即可启动。

### 模板 A：继续推进 `frontend-babel-cosmic` 全 10 层 9.0+ 画质自迭代

```text
/swarm 请基于当前仓库 `frontend-babel-cosmic`（先切出分支 `swarm/polish-all-tiers`），以根目录 `DESIGN.md` 为唯一视觉宪法、`design/target_plates/` 为 2K 靶图基准，接力当前 `design/rounds/round16` 的进度，启动并行多 Agent 闭环自我迭代，直到全 10 层视觉质感与工程性能达标。

### 角色与文件所有权（严禁越界修改）
1. `@shader-artist`（workspace: share）：只改 `src/scene/CosmicShaders.tsx`、`src/scene/pbrTextures.ts`、`src/scene/CosmicLibraryScene.tsx`（仅灯光/HDRI/雾/后处理区块），主攻消除塑料感、校准软阴影与 N8AO/Bloom 阈值、保证相邻楼层 smoothstep 过渡干净。
2. `@world-builder`（workspace: share）：只改 `src/scene/SpiralLibrarySpine.tsx`、`src/scene/BiomeProps.tsx`、`src/scene/biomes/*`、`src/scene/CosmicSpecimen.tsx`、`src/scene/FormaAssets.tsx`、`public/models/*`，主攻倒角线脚细节、零浮空锚固与 3F–9F 生态地标精细度。
3. `@ui-director`（workspace: share）：只改 `src/scene/SpiralCameraRig.tsx`、`src/components/*`、`src/store/useDirectorStore.ts`、`scripts/capture_shots.py`，主攻 `?clean=1` / `?cam=` / `?debug=1` 稳定可用与 Braun UI 在明暗背景下的高对比可读性。
4. `@verifier`（workspace: inherit，只读验收，绝不改 `src/` 代码）：每轮由 Coordinator 合并后执行：
   - 运行 `npm run build`（必须 0 报错）
   - 启动本地预览服务并运行 `python scripts/capture_shots.py --round roundN --out design/rounds/roundN --presets 1f_hero,2f_hero,2f_closeup,3f_hero,4f_hero,5f_hero,6f_hero,7f_hero,8f_hero,9f_hero,10f_hero,1f_low,2f_low,10f_low,2f_wireframe --hud-check`
   - 检查 `capture_report.json`（consoleErrors / pageErrors / failedUrls / fps）并逐张视觉审查截图，对照 `DESIGN.md` 与 `design/target_plates/` 按「材质真实度 / 几何细节 / 接地接触与阴影 / 氛围与构图 / UI 可读性」打 0–10 分，**每轮必须列出至少 3 条可定位到文件与机位的具体缺陷**，并在 Board 上 `@` 对应 Worker 定向返工。
5. `@monitor`：巡检整个 Swarm，防止任务停滞或漏认领。

### 协调与熔断规则
- Coordinator 独占 `package.json`、`src/data/types.ts`、`src/scene/visualTokens.ts` 与 `design/progress.html` 更新。
- 每轮验收完成后将新旧对比写入 `design/progress.html`。
- 退出条件：所有硬性门禁通过（build 0 错、console/page/404 错误均为 0、hudCheck 默认不显示导演面板）且 `@verifier` 综合评分 ≥ 9.0/10。
- 熔断保护：`maxRounds = 6`，或连续 2 轮综合分增幅 < 0.3 时立即停止并输出总结与下一步建议。
```

### 模板 B：基于本项目脚手架，从 0 自迭代打造「艺术史漫游 · 跨流派画框传送门」Demo

```text
/swarm 请在 `frontend-babel-cosmic` 中切出新分支 `feat/art-history-walk`（保留现有 10 层图书馆不受破坏，通过 `?mode=artwalk` 路由入口加载新体验），复用现有 Three.js + R3F + Drei + Postprocessing + Zustand 依赖与 `scripts/capture_shots.py` 自动截图基建，迭代打造一个类似 Alex Zerntev "A Walk Through Art History" 的实时 3D 艺术史漫游 Demo：
第一批实现 3 个连续艺术时代：**Impressionism（印象派地中海山坡别墅与花海小径）→ Pointillism（高饱和点彩派花园）→ Post-Impressionism（梵高风格旋涡星空麦田）**，各时代之间通过**可穿过的厚涂画框传送门**无缝连接，并由一只**程序化领路金毛犬**沿小径奔跑引导。

### 角色与文件所有权
1. `@shader-artist`（workspace: share）：负责 `src/artwalk/shaders/*`（各向异性 Kuwahara 滤波 Effect、Impressionism/Pointillism/Post-Impressionism 三套预设、暖高光/冷紫阴影偏移、亚麻画布纹理、世界空间笔触卡片着色器）。
2. `@world-builder`（workspace: share）：负责 `src/artwalk/worlds/*`、`src/artwalk/PortalFrame.tsx`（双 `WebGLRenderTarget` + 斜近裁剪面 + 屏幕空间 UV 合成 + 有符号平面距离无感穿越）与 `src/artwalk/GuidePet.tsx`（分层几何 + 正弦步态 + 停步回望状态机）。
3. `@ui-director`（workspace: share）：负责 `src/artwalk/ArtWalkScene.tsx`（`CatmullRomCurve3` 滚轮/按键漫游与鼠标微视差）、`src/artwalk/EraBadge.tsx`（左下角手绘油画纸条流派标牌）、`?clean=1` / `?cam=`  presets 与 `scripts/capture_shots.py` 扩展。
4. `@verifier`（workspace: inherit，只读验收）：每轮合并后运行 `npm run build` + Playwright 抓取 `era_impressionism_hero`、`portal_threshold`、`era_pointillism_hero`、`pet_closeup`、`wireframe_perf` 五机位；严查 **淋浴门效应、框内外透视错位、穿越瞬间闪屏、宠物/树干浮空、色彩脏灰与报错**，输出 0–10 评分及 ≥ 3 条具体缺陷并 `@` 对应 Worker 返工。

### 退出与熔断规则
- 退出条件：`npm run build` 0 错、console/404 0 错、穿越无黑屏错位，且 `@verifier` 综合评分 ≥ 9.0/10。
- 熔断保护：`maxRounds = 6`，或连续 2 轮增幅 < 0.3 时停止并汇总当前最佳截图与优化建议。
```

---

## 第五部分：常见踩坑与排查速查表

| 症状 / 风险 | 根因定位 | 解决方案 |
| :--- | :--- | :--- |
| **WebGL 上下文丢失 / 显存飙升** | 双 `WebGLRenderTarget` + 全屏 Kuwahara + `EffectComposer` 叠加导致高 DPR 下显存翻倍 | `dpr` 限制在 `[1, 1.5]`；画框内 `rtB` 降采样至主屏幕分辨率 `0.75x`；组件卸载时显式调用 `.dispose()` |
| **斜近裁剪面出现 Z-Fighting 或画面裁空** | `portalCamera` 的 `near` / `far` 跨度过大，或相机在画框背面时仍执行了矩阵替换 | 执行前检查 `clipPlane.constant < 0`；收紧 `near = 0.1`、`far = 160` |
| **画框穿越瞬间闪出一帧旧世界** | `camera.near` 球面先于相机中心点穿过画框平面，露出了背面背景 | 距画框 `< near * 2.5` 时启用带厚度的 Portal Box Volume 或提前触发 `activeEra` 切换 |
| **相机一动笔触像贴在玻璃上（淋浴门效应）** | 只用了屏幕空间滤镜，未在 3D 世界空间绑定笔触方向与纹理 | 草丛/树冠/花海采用 `InstancedMesh` 笔触卡片 + 适当调低屏幕画布纹 UV 扰动幅度 |
| **Swarm 多 Worker 合并冲突不断** | 多个 Worker 同时编辑了 `CosmicLibraryScene.tsx`、`package.json` 或 `types.ts` | 严格执行文件所有权矩阵；公共契约文件只允许 Coordinator 修改并在派发 Brief 前锁定 |
| **`@verifier` 放水、每轮都自夸 9.5 分** | 让写代码的 Worker 顺便给自己打分，或 Prompt 没强制要求列缺陷 | `@verifier` 必须独立且只读 `src/`；Prompt 硬性规定**“至少列出 3 条具体缺陷 + 对照 `target_plates/` 盲比”** |
| **无头浏览器测出的 FPS 极低** | Playwright 首次加载冷编译 Shader 或无 GPU 加速导致读数失真 | 保持 [scripts/capture_shots.py](../scripts/capture_shots.py) 已有的 `600ms warm-up` 机制，并以同环境前后轮次的**相对变化**判断性能回归 |
