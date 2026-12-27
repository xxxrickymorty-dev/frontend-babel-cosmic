# Round 17 验收评审报告（HEAD 基线 `53506cf`）

> 对比基准：`DESIGN.md`（唯一视觉宪法）+ `design/target_plates/{1f_hero,2f_hero,2f_closeup,10f_hero}.png` + `round15/capture_report.json`（`round16` 无 report 文件）  
> 测试命令：`npm run build` + `capture_shots.py`（15 机位 + `--hud-check`，1440×900，`http://localhost:4173`）

---

## 1. 门禁结果表

| 检查项 | 结果 | 详情 |
| :--- | :---: | :--- |
| `npm run build`（`tsc --noEmit && vite build`） | **通过** | 0 错，耗时 8.73s（产物体积 warning 为 Vite 默认提示） |
| `consoleErrors`（15 机位 + default） | **通过** | 全部为 `[]`（0 错） |
| `pageErrors`（15 机位 + default） | **通过** | 全部为 `[]`（0 错） |
| `failedUrls`（4xx/5xx） | **通过** | 全部为 `[]`（0 错） |
| `hudCheck.debugPanelVisibleInDefault` | **通过** | `false`（默认不显示导演面板） |
| FPS 相对 `round15` 回退检查（>10% 算缺陷） | **未通过** | 5/8 对比机位回退 >10%（详见下表，需排查） |

### FPS 对比表（vs `round15`）

| 机位 | round15 | round17 | 变化 | 状态 |
| :--- | ---: | ---: | ---: | :---: |
| `1f_hero` | 58.6 | 44.0 | -24.9% | 回退 >10% |
| `2f_hero` | 46.4 | 42.1 | -9.3% | 正常 |
| `2f_closeup` | 47.1 | 45.1 | -4.2% | 正常 |
| `10f_hero` | 53.9 | 38.7 | -28.2% | 回退 >10% |
| `1f_low` | 52.6 | 43.6 | -17.1% | 回退 >10% |
| `2f_low` | 43.1 | 38.2 | -11.4% | 回退 >10% |
| `10f_low` | 54.1 | 44.1 | -18.5% | 回退 >10% |
| `2f_wireframe` | 22.0 | 29.5 | +34.1% | 提升 |
| `3f_hero`..`9f_hero` | — | 38.7–49.0 | 基线 | 首测 |

*(注：`3f_hero`=43.5, `4f_hero`=48.2, `5f_hero`=48.5, `6f_hero`=44.3, `7f_hero`=38.7, `8f_hero`=42.2, `9f_hero`=49.0)*

**综合门禁判定**：构建/零报错/HUD 隐藏 **通过**；但因 FPS 相对 `round15` 出现 >10% 回退，且视觉综合分远低于 9.0 目标，本轮 **未通过（基线定标）**。

---

## 2. 五维评分（严格对标 2K 靶图）

| 维度 | 得分 (0–10) | 核心评价 |
| :--- | :---: | :--- |
| 材质真实度 | **6.0** | `2f_closeup` 洞石/黄铜有 PBR 基础，但默认跳过 `EffectComposer`（无 N8AO/Bloom），日间 `envIntensity=0.44` 偏低，1F 海床/4F 云/5F 地球/7F 太阳/10F 穹顶仍显塑料或平涂感 |
| 几何细节 | **5.3** | 2F 骨架与浑天仪结构清晰、线框干净；但 **9F 书墙/阶梯提前终止导致 3 座展台完全悬空**，3F/4F 摩天楼为裸盒无幕墙且底部悬空，10F 穹顶缺真深凹藻井，1F 海藻偏单薄 |
| 接地接触与阴影 | **5.8** | 2F/10F 地面接触良好；但 9F 展台悬空、3F/4F 楼底悬空、1F 上层大圆环硬阴影压暗整个海床，全局阴影图仅 `1024×1024`（低于规范 `2048×2048`） |
| 氛围与构图 | **4.8** | 2F/10F 构图接近靶图；但 **3F–9F 严重跨层穿帮**（8F 过曝白光斑银河炸屏、7F 纯白圆球太阳遮挡螺旋并穿模土星、6F 土星切入上层书架、4F/5F 跨层云楼互穿），1F 偏亮像泳池缺深海丁达尔光束，10F 天窗偏蓝缺纯白圣殿光感 |
| UI 可读性 | **7.8** | Braun 瑞士网格克制、墨水对比度佳、`tabular-nums`、无 Emoji、无套娃、默认隐藏导演面板；扣分项是 `hud_default` 顶栏与左下角卡片存在多处 `...` 文本截断，且左下角卡片略遮挡 1F 遗迹 |
| **综合分** | **5.9** | `(6.0 + 5.3 + 5.8 + 4.8 + 7.8) / 5 = 5.94 → 5.9` |

---

## 3. 逐层简评（1F–10F）

- **1F 深海海床 (`1f_hero`, `1f_low`)**：整体偏亮青绿（`#1E6A7D`），像明亮泳池而非 `DESIGN.md` 锁定的深海 `#092D3A`；海床缺少雕塑感沙波与礁石层叠，上层投下生硬大圆阴影遮蔽焦散；丁达尔体积光束极弱，海藻偏薄片。`1f_low` 书墙背面木纹偏重复平直，底部与海床过渡生硬。
- **2F 大地广场 (`2f_hero`, `2f_closeup`, `2f_low`, `2f_wireframe`)**：全 10 层完成度最高，构图与靶图高度一致；洞石纹理、浑天仪倒角环、黄铜托架已成型。不足：缺乏 N8AO 阴角微阴影与更细腻的黄铜反射（`envIntensity` 过低），书脊装饰细节单一（小圆点明显），阶梯底面结构肋可更立体，远空略显单调。
- **3F 摩天楼群 (`3f_hero`)**：**严重问题**。高层建筑为光秃无窗的矩形石膏方块，无幕墙分格/退台/玻璃反射，且底部直接悬空切断在画面半空；顶部已明显穿入 4F 蓝色球体云。
- **4F 对流层云海 (`4f_hero`)**：云朵呈现明显「阴影蓝灰球体串联」质感，缺少体积蓬松柔边与暖白逆光轮廓；右侧前景出现生硬多边形半透明光片切面；3F 裸盒摩天楼贯穿云层。
- **5F 平流层极光 (`5f_hero`)**：下半部地球球体过于平滑模糊且边缘有一条锐利蓝色硬环线；极光几乎不可见；4F 云朵与楼顶大面积穿帮到画面右侧。
- **6F 月球环形山 (`6f_hero`)**：几乎看不到月坑地形与月面天文台（视角或位置偏离）；背景出现巨型 7F 土星直接压在螺旋顶部，下方还漏出 5F 卫星与云朵，黑底对比生硬。
- **7F 太阳系轨道 (`7f_hero`)**：**严重问题**。中心太阳是一个纯白无纹理平光圆球（无日冕/米粒纹理/柔和光晕），死死挡住中央螺旋与书墙；后方土星与螺旋/太阳穿模叠压；背景 8F 银河大光斑已开始穿入。
- **8F 银河系悬臂 (`8f_hero`)**：**极严重问题**。银河粒子尺寸过大（光斑炸屏）导致中心与左侧过曝成一片刺眼白黄色，严重破坏可读性；下方仍清晰露出巨大的 7F 土星及土星环。
- **9F 深空引力透镜 (`9f_hero`)**：**极严重几何穿模/悬空**。书墙与阶梯在 `T_END` 处提前结束，导致 9F 全部 3 座浑天仪展台与悬臂桥孤零零飘在黑暗中；白色粗光环穿过展台底部且缺乏引力偏折透镜质感；下方 8F 过曝银河光斑刺眼；顶部穿入 10F 穹顶底面。
- **10F 天堂圣殿 (`10f_hero`, `10f_low`)**：对称构图与 27 座典籍基座接地感良好；但与靶图对比差距明显：穹顶只有贴在光滑灰壳上的十字扁肋，缺乏深凹方形藻井层次；天窗与拱窗外是普通蓝天而非纯白圣殿天光（`#FFFFFF`），且缺乏从天窗倾泻下来的柔白体积光；墙面石膏纹理略显平坦，窗框线条偏细黑铁感。

---

## 4. 缺陷清单（可定位、带归属）

### A. 归属 `@shader-artist-2`

1. **[1F 深海基调过亮，缺少深海压迫感与焦散对比]**
   - **机位**：`1f_hero`, `1f_low`
   - **文件**：`src/data/floors.ts`（`FLOORS[0]`，约 L30–50）
   - **现象**：`bg`/`fog`/`skyHorizon` 均为 `#1E6A7D`，`hemiSky: #58B6C8`，导致 1F 整体像明亮浅水泳池，与 `DESIGN.md §1` 要求的 `#092D3A` 及 `target_plates/1f_hero.png` 差距巨大。
   - **期望**：向深海蓝青 `#092D3A`–`#0D3E4D` 收敛，增强明暗反差、丁达尔顶部亮斑与焦散高光对比。

2. **[默认关闭 EffectComposer，N8AO/Bloom/Vignette 未生效且参数硬编码]**
   - **机位**：全局（尤以 `2f_hero`, `2f_closeup`, `10f_hero`, `1f_hero` 明显）
   - **文件**：`src/scene/CosmicLibraryScene.tsx`（L640–860，后处理区块；同步请 `@ui-director-2` 调整 `useDirectorStore.ts` 默认开关）
   - **现象**：`n8aoEnabled/bloomEnabled/godRaysEnabled` 默认为 `false` 导致整个 `EffectComposer` 被绕过；且 `N8AO` 硬编码 `aoRadius={0.75} intensity={1.15}`，未读取 `store` 数值，也未达到 `DESIGN.md §2.4` 建议的 `intensity: 1.2–1.5`。
   - **期望**：开启克制 `N8AO`（`aoRadius: 0.75–1.0`, `intensity: 1.2–1.5`）与严格收口的 `Bloom`（`luminanceThreshold >= 1.1`, `intensity <= 0.45`）和 `ToneMappingMode.ACES_FILMIC`，保持默认关闭 `DepthOfField`。

3. **[全局阴影图分辨率偏低且环境光强度低于规范]**
   - **机位**：`1f_hero`, `2f_hero`, `2f_closeup`, `10f_hero`
   - **文件**：`src/scene/CosmicLibraryScene.tsx`（L145–155, L700–730）
   - **现象**：`shadow-mapSize={[1024, 1024]}` 低于 `DESIGN.md §2.3` 要求的 `2048×2048`；`getEnvFloorScale` 乘以 `d.envIntensity=0.44` 后日间楼层仅 `0.44`（低于 `§2.2` 的 `0.65–0.90`），导致黄铜反射偏闷、暗部缺乏自然天光渐变；1F 上层投影过于生硬遮挡海床焦散。
   - **期望**：将主方向光 `shadow-mapSize` 升至 `[2048, 2048]` 并精调 `bias`/`normalBias`；提高日间层 `envMapIntensity` 至 `0.65–0.90`（深空/深海层维持 `0.25–0.45`）。

4. **[8F 银河星点光斑严重过曝炸屏]**
   - **机位**：`8f_hero`（并波及 `7f_hero`, `9f_hero`）
   - **文件**：`src/scene/CosmicShaders.tsx`（`createGalaxyPointsMaterial`，约 L320–345）
   - **现象**：星点尺寸与叠加亮度过高，银河中心彻底过曝成刺眼白黄光团，掩盖螺旋结构与书架。
   - **期望**：显著缩小 `gl_PointSize` 上限并降低透明度，呈现克制的暖香槟星尘带与暗尘埃带层次（对照 `DESIGN.md §1` 8F 描述）。

5. **[5F 地球大气边缘生硬截断 & 极光几乎不可见]**
   - **机位**：`5f_hero`
   - **文件**：`src/scene/CosmicShaders.tsx`（`createEarthAtmosphereHaloMaterial` ~L299、`createAuroraCurtainMaterial` ~L261）
   - **现象**：地球边缘出现一条锐利蓝环硬边；极光丝缕过暗几乎不可见；地球表面模糊平滑。
   - **期望**：柔和化大气边缘菲涅尔衰减（消除刀切边），适度提升 `#76D7C4` / `#5E9AD4` 极光丝缕可见度（避免紫蓝霓虹）。

6. **[4F 积云背光灰暗像塑料球]**
   - **机位**：`4f_hero`
   - **文件**：`src/scene/CosmicShaders.tsx`（`createCumulusCloudMaterial` ~L429）
   - **现象**：云团背光面偏灰蓝且球形明暗边界清晰，缺乏高空云海通透感与暖白逆光轮廓。
   - **期望**：抬高背光面明度偏暖白/淡天蓝，柔和 wrap 光照与边缘透明度。

7. **[10F 天窗与拱窗外为蓝天，缺纯白圣殿光辉]**
   - **机位**：`10f_hero`, `10f_low`
   - **文件**：`src/data/floors.ts`（`FLOORS[9]` 10F 天空/雾字段）及 `src/scene/CosmicShaders.tsx`
   - **现象**：10F 穹顶天窗与拱窗透出常规蓝天，未达到 `DESIGN.md §1` 的 `#FFFFFF` 天堂圣殿与 `target_plates/10f_hero.png` 的圣洁白金采光氛围。
   - **期望**：10F `skyZenith`/`skyHorizon` 过渡为高明度暖白/云端亮色，搭配柔和天窗光芒。

8. **[1F/2F 木纹背面与材质重复感明显，7F 太阳为纯白平球]**
   - **机位**：`1f_low`, `2f_low`, `7f_hero`
   - **文件**：`src/scene/pbrTextures.ts` & `src/scene/CosmicShaders.tsx`
   - **现象**：`2f_low`/`1f_low` 书墙背面大片橡木重复纹理清晰可见、缺乏自然板材色差；`7f_hero` 太阳球体无表面纹理与日冕衰减（协同 `@world-builder-2` 检查太阳网格材质）。
   - **期望**：优化橡木 repeat/色偏或背板法线粗糙度层次；为 7F 太阳提供暖金米粒表面与克制日冕着色器。

### B. 归属 `@world-builder-2`

9. **[9F 书墙/阶梯提前终止，3 座展台与悬臂桥完全悬空（致命）]**
   - **机位**：`9f_hero`
   - **文件**：`src/scene/SpiralLibrarySpine.tsx`（`T_END` 定义）
   - **现象**：螺旋书墙与阶梯在到达 9F 前终止，导致 9F 全部 3 座浑天仪底座及悬挑连接桥孤立悬浮在黑暗中，且一根白色圆环直接穿插展台底部。
   - **期望**：延伸 `T_END` 使 9F 书墙与阶梯完整承接 3 座展台并优雅收口于 10F 地面下方（同步在板上告知 `@shader-artist-2` 对齐 `floors.ts` 的 `getBookPlacement`）。

10. **[3F–9F 严重跨层穿帮，上下层巨型地标互相侵占画面]**
    - **机位**：`3f_hero`, `4f_hero`, `5f_hero`, `6f_hero`, `7f_hero`, `8f_hero`, `9f_hero`
    - **文件**：`src/scene/biomes/LowerBiomes.tsx`, `src/scene/biomes/UpperBiomes.tsx`, `src/scene/BiomeProps.tsx`
    - **现象**：3F 看到 4F 蓝球云；4F 穿透 3F 裸楼且右前景出现硬边多边形光片；5F 右侧穿入 4F 云和楼顶；6F 顶上压着巨大 7F 土星、底部露出 5F 卫星和云；7F 中心太阳遮挡主螺旋并与土星叠压；8F 下方巨大土星穿出；9F 顶部看到 10F 穹顶底面且底部漏出 8F 过曝银河。
    - **期望**：收紧各层生态的可见高度窗与垂直距离裁切（保持 `cullFloorRange <= 2` 性能红线前提下按 `cameraTelemetry.altitudeY` 平滑淡出/隐藏），确保每层 `hero` 镜头主题纯净无跨层穿帮。

11. **[3F 摩天楼为无细节裸矩形盒且底部悬空切断]**
    - **机位**：`3f_hero`, `4f_hero`, `5f_hero`
    - **文件**：`src/scene/biomes/LowerBiomes.tsx`
    - **现象**：摩天楼群仅由光秃石膏长方体构成，无玻璃幕墙分格、无顶部退台/天线、无底部雾化/基座落地，下半部直接切断悬浮空中。
    - **期望**：增加幕墙 mullions/玻璃反光条带与顶部退台结构，拉长底部至雾线以下或置于城市基座云雾中消除悬空切断感。

12. **[4F 积云原语球体串联感重 & 右侧硬边光片穿帮]**
    - **机位**：`4f_hero`
    - **文件**：`src/scene/biomes/LowerBiomes.tsx`
    - **现象**：云层肉眼可辨一颗颗拼接的球体几何边界；右侧前景出现巨大生硬半透明多边形光片。
    - **期望**：重构云簇比例/层次与交叉软化（减少单球边界感），移除或软化前景硬边光片几何。

13. **[6F 月球主场景缺失，未能展现月坑地形与月面天文台]**
    - **机位**：`6f_hero`
    - **文件**：`src/scene/biomes/UpperBiomes.tsx`（及核查 `SpiralCameraRig.tsx` 机位朝向）
    - **现象**：`6f_hero` 画面几乎全是黑空 + 螺旋 + 穿帮的 7F 土星，完全看不到 `DESIGN.md §1` 规定的「月球环形山与月面天文台」。
    - **期望**：在 6F 视野黄金位置布置带清晰环形山凹凸的高对比度月面地貌与月面天文台地标。

14. **[10F 穹顶缺真深凹藻井与拱窗石质厚度]**
    - **机位**：`10f_hero`, `10f_low`
    - **文件**：`src/scene/biomes/UpperBiomes.tsx` / `public/models/heaven_sanctuary_dome.glb`（及 `src/scene/FormaAssets.tsx`）
    - **现象**：穹顶仅是在光滑灰壳上贴了一层扁平十字肋条，缺乏 `target_plates/10f_hero.png` 中的多层深凹方形藻井与精致柱头/线脚；拱窗窗洞扁平、铁框略生硬。
    - **期望**：深化穹顶藻井凹凸纵深与三环白金天窗细节，加厚拱窗洞口石材进深与窗棂层次。

15. **[1F 海底沙波起伏弱、海藻偏单薄、礁石偏扁片]**
    - **机位**：`1f_hero`, `1f_low`
    - **文件**：`src/scene/biomes/LowerBiomes.tsx`
    - **现象**：海床平坦缺乏目标靶图中的深雕沙波纹；海藻为稀疏细长直片，岩石偏扁平暗盘；沉没柱廊倾角/破损与泥沙半埋融合感不足。
    - **期望**：强化海床波纹法线与位移起伏，增加层次化海藻群落与自然块状礁石，令柱廊底部自然半埋入沙脊。

16. **[2F 书脊装帧细节与 7F 太阳/行星尺度比例优化]**
    - **机位**：`2f_closeup`, `7f_hero`
    - **文件**：`src/scene/SpiralLibrarySpine.tsx` & `src/scene/biomes/UpperBiomes.tsx`
    - **现象**：`2f_closeup` 书脊上出现规则小白点/小黑点，书腰封与烫金脊线感弱；`7f_hero` 中心太阳球体过大挡住主螺旋，轨道构图拥挤。
    - **期望**：丰富书脊腰封/起伏与错落角度（消除重复圆点）；调整 7F 太阳半径与偏心距（或环绕半径），避免正挡中央螺旋楼梯。

17. **[Performance：FPS 相对 round15 出现 11–28% 回退]**
    - **机位**：`1f_hero`, `10f_hero`, `1f_low`, `2f_low`, `10f_low`
    - **文件**：全局几何/着色器/实例化排查（`SpiralLibrarySpine.tsx`, `BiomeProps.tsx`, `CosmicShaders.tsx`）
    - **现象**：多个核心机位 FPS 从 `round15` 的 46–58 降至 38–44（`10f_hero` -28.2%，`1f_hero` -24.9%）。
    - **期望**：排查新增 Draw Call / 高开销 Fragment Shader / `cullFloorRange` 休眠有效性，确保后续开启轻量化 `N8AO` 与 `2048` 阴影后仍保持稳定帧率。

### C. 归属 `@ui-director-2`

18. **[默认关闭后处理开关导致抗塑料感管线不生效]**
    - **机位**：全局
    - **文件**：`src/store/useDirectorStore.ts`（`DEFAULT_DIRECTOR_SETTINGS`, L59–92）
    - **现象**：`n8aoEnabled: false`、`bloomEnabled: false`、`envIntensity: 0.44`，导致默认视口完全没有 N8AO 阴角闭塞与克制天窗 Bloom，也低于 `DESIGN.md §2.2` 的日间 `envMapIntensity` 目标。
    - **期望**：与 `@shader-artist-2` 对齐默认启用参数（`dofEnabled` 保持 `false`；`envIntensity` 基准上调配合日/夜动态缩放；`n8aoEnabled: true`、`bloomEnabled: true` 并保持 `bloomThreshold >= 1.1`、`bloomIntensity <= 0.45`）。

19. **[`hud_default` 顶栏与左下角知识卡片文本截断且略遮挡 1F 遗迹]**
    - **机位**：`hud_default`（无 `?clean=1`）
    - **文件**：`src/components/TopHUD.tsx`, `src/components/FloorKnowledgeCard.tsx`
    - **现象**：顶部二级导航胶囊 `02`/`03` 截断为 `Drawer / Modal...`、`Loading / Empty /...`；左下角知识卡片正文和第 03 条标题截断为 `...`，卡片高度约占左下半屏 43%，遮挡了左侧 1F 沉没柱廊。
    - **期望**：按 `DESIGN.md §4` 文案极简原则精简标题长度消除 `...` 截断，适度收紧左下卡片内边距/默认折叠策略以释放 3D 视口呼吸感。

20. **[`2f_wireframe` 与 `6f_hero`/`7f_hero` 构图协同核查]**
    - **机位**：`6f_hero`, `7f_hero`, `10f_hero`
    - **文件**：`src/scene/SpiralCameraRig.tsx`（及 `src/data/floors.ts` 机位配合）
    - **现象**：`6f_hero` 视角无法展现月球环形山主体，更多拍到上方 7F 土星；`7f_hero` 机位正对巨大太阳球体造成中心堵塞。
    - **期望**：配合 `@world-builder-2` 重新定位后的 6F 月面地标与 7F 太阳系轨道，必要时微调俯仰角与方位角以获得最佳建筑+生态英雄构图。
