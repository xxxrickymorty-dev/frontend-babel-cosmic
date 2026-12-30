# BABEL 20F Target Plates Suite (`design/target_plates/20f/`)

> **目的**：为 20 层螺旋文学图书馆（Act I–V）提供 **1:1 机位锁定的美术目标靶图**，供 `scripts/capture_shots.py --update-gallery` 生成 `design/progress.html` 交互式分屏审阅台（**`--compare-round` 拖动分割线 / `Space` 按住对比 / `0–100%` 靶图透明度叠层 / `2×` 放大镜**）及 Critic 逐像素审查。

## 目录规范
- **目标靶图路径**：`frontend-babel-cosmic/design/target_plates/20f/<id>.png`
- **参考底图路径**：`frontend-babel-cosmic/design/rounds/v6_final_20f/<Nf>_hero.png`（锁定螺旋楼梯、低橡木书架、黄铜扶手与红衣提灯旅人 1:1 构图）
- **历史 M1 归档**：旧版 10F 时代提示词仍保存在本目录根目录 `1f_hero.png` / `2f_hero.png` / `10f_hero.png` 等文件旁边，不参与 20F 画廊自动匹配。

## 1. 全量 20F 目标靶图状态清单

| 楼层 | 幕次 | 目标文件名 | 状态 | 文学主题 / 画风 |
|---|---|---|---|---|
| 01F | Act I | `20f/1f_hero_target.png` | ✅ 已生成 | 荷马 · 爱琴深海（水墨蓝图 `ink_blueprint`） |
| 02F | Act I | `20f/2f_hero_target.png` | ✅ 已生成 | 索福克勒斯 · 剧场（水墨蓝图 `ink_blueprint`） |
| 03F | Act I | `20f/3f_hero_target.png` | ✅ 已生成 | 但丁 · 神曲地狱/星河（水墨蓝图 `ink_blueprint`） |
| 04F | Act I | `20f/4f_hero_target.png` | ✅ 已生成 | 屈原 · 楚辞天问（水墨蓝图 `ink_blueprint`） |
| 05F | Act II | `20f/5f_hero_target.png` | ✅ 已生成 | 松尾芭蕉 · 浮世绘鸟居与富士（浮世绘 `ukiyoe`） |
| 06F | Act II | `20f/6f_hero_target.png` | ✅ 已生成 | 莎士比亚 · 环球剧场（浮世绘/戏剧光影） |
| 07F | Act II | `20f/7f_hero_target.png` | ✅ 已生成 | 普鲁斯特 · 吉维尼睡莲花园（印象派 `impressionist`） |
| 07F 特写 | Act II | `20f/7f_closeup_target.png` | ✅ 已生成 | 普鲁斯特书脊、垂柳紫藤与旅人材质特写 |
| 08F | Act II | `20f/8f_hero_target.png` | ✅ 已生成 | 伍尔夫 · 灯塔与风暴海岸（印象派 `impressionist`） |
| 09F | Act III | `20f/9f_hero_target.png` | ✅ 已生成 | 狄更斯 · 维多利亚雾都伦敦（现代主义网点 `bauhaus_halftone`） |
| 10F | Act III | `20f/10f_hero_target.png` | ✅ 已生成 | 托尔斯泰 · 蒸汽列车与雪原（现代主义网点 `bauhaus_halftone`） |
| 11F | Act III | `20f/11f_hero_target.png` | ✅ 已生成 | 马尔克斯 · 马孔多与金蝶薄雾（现代主义网点） |
| 12F | Act III | `20f/12f_hero_target.png` | ✅ 已生成 | 菲茨杰拉德 · 装饰艺术绿灯长湾（现代主义网点） |
| 13F | Act IV | `20f/13f_hero_target.png` | ✅ 已生成 | 圣埃克苏佩里 · B-612 小行星与玫瑰（电影写实 `cinematic_pbr`） |
| 14F | Act IV | `20f/14f_hero_target.png` | ✅ 已生成 | 凡尔纳 · 月球天文台与铆接火箭（电影写实 `cinematic_pbr`） |
| 15F | Act IV | `20f/15f_hero_target.png` | ✅ 已生成 | 阿西莫夫 · 银河基地与土星光环（电影写实 `cinematic_pbr`） |
| 16F | Act IV | `20f/16f_hero_target.png` | ✅ 已生成 | 刘慈欣 · 三体乱纪元与水滴（电影写实 `cinematic_pbr`） |
| 17F | Act V | `20f/17f_hero_target.png` | ✅ 已生成 | 卡夫卡 · 哥特城堡与错位石阶（立体棱镜 `cubist_prism`） |
| 18F | Act V | `20f/18f_hero_target.png` | ⚠️ 429 配额上限（回退 `v6_final_20f/18f_hero.png` + `DESIGN.md`） | 加缪 · 地中海正午石灰岩悬崖与灯塔（立体棱镜） |
| 19F | Act V | `20f/19f_hero_target.png` | ✅ 已生成 | 卡尔维诺 · 巨月与金色轨道梯（立体棱镜） |
| 20F | Act V | `20f/20f_hero_target.png` | ✅ 已生成 | 博尔赫斯 · 巴别纯白穹顶圣殿（纯白圣殿 `pure_sanctuary`） |

> 统计：**20 / 21 已落地**（19 个 Hero + `7f_closeup_target.png`）；仅 `18f_hero_target.png` 触发 `429 RESOURCE_EXHAUSTED`（配额约 5h 后重置），当前回退使用 `design/rounds/v6_final_20f/18f_hero.png` + `DESIGN.md` 规范审校。

---

## 2. 通用构图锁定约束（所有 20F 目标板必须遵循）

```text
Preserve the exact camera angle, spiral staircase sweep, low quarter-sawn oak bookcase, brushed brass handrail, and the red-cloaked Pilgrim holding a glowing warm lantern 1:1 from the reference screenshot (design/rounds/v6_final_20f/<Nf>_hero.png). Zero UI buttons, text overlays, watermarks, or neon plastic gloss.
```

---

## 3. 待补齐的 10 张 20F 目标靶图提示词

### 07F · `20f/7f_hero_target.png`（普鲁斯特 · 吉维尼睡莲）
- 参考底图：`design/rounds/v6_final_20f/7f_hero.png`
```text
Edit the reference screenshot (7f_hero.png) into an Impressionist painted architectural showcase target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Transform the right-hand foreground water basin into a clear Giverny lily pond reflecting willow fronds and warm sunlit clouds (zero flat beige disc), crossed by a delicate sage-green arched wooden bridge. Surround the terrace with lush weeping willows, overhanging violet wisteria clusters, and dappled Renoir/Monet sunlight with crisp cool-violet shadows.
```

### 09F · `20f/9f_hero_target.png`（狄更斯 · 雾都伦敦）
- 参考底图：`design/rounds/v6_final_20f/9f_hero.png`
```text
Edit the reference screenshot (9f_hero.png) into a cinematic Victorian architectural illustration target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Fill the horizon with atmospheric golden-amber Thames fog, wrought-iron gas streetlamps casting soft halos, the silhouetted Gothic spire of Big Ben glowing softly in the mist, and cool slate-blue river reflections. Tasteful subtle halftone print texture in deep shadow bands only.
```

### 11F · `20f/11f_hero_target.png`（马尔克斯 · 马孔多）
- 参考底图：`design/rounds/v6_final_20f/11f_hero.png`
```text
Edit the reference screenshot (11f_hero.png) into a magical-realist sunset architectural target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Stage warm terracotta-roofed Macondo village silhouettes drifting through golden tropical twilight mist, streams of luminous amber butterflies curving gracefully across the air, palm silhouettes, and rich ochre-to-indigo dusk atmospheric depth.
```

### 13F · `20f/13f_hero_target.png`（圣埃克苏佩里 · B-612）
- 参考底图：`design/rounds/v6_final_20f/13f_hero.png`
```text
Edit the reference screenshot (13f_hero.png) into a poetic cinematic PBR nightscape target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Place a sculpted miniature volcanic asteroid B-612 floating beside the helix, crowned with a glowing red rose beneath a delicate glass cloche dome, a small antique brass lamplighter post, and deep velvet-indigo cosmos dusted with crisp pinprick stars and subtle Milky Way glow.
```

### 14F · `20f/14f_hero_target.png`（凡尔纳 · 月球天文台）
- 参考底图：`design/rounds/v6_final_20f/14f_hero.png`
```text
Edit the reference screenshot (14f_hero.png) into a cinematic hard-surface sci-fi PBR target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Render weathered dark lunar basalt crater ridges, a cast-iron and aged-brass Victorian lunar observatory dome (no glossy white plastic drum), and a retro Jules Verne riveted cannon-shell moonship with circular brass portholes silhouetted sharply against a glowing blue-white crescent Earth hanging in ink-black space.
```

### 15F · `20f/15f_hero_target.png`（阿西莫夫 · 银河基地）
- 参考底图：`design/rounds/v6_final_20f/15f_hero.png`
```text
Edit the reference screenshot (15f_hero.png) into a cinematic deep-space architectural target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Display a luminous golden geometric Prime Radiant hologram hovering in crisp orbital symmetry beside the terrace, backed by a majestic high-contrast ringed Saturn catching crisp directional rim light against a clean, non-muddy starfield.
```

### 16F · `20f/16f_hero_target.png`（刘慈欣 · 三体与水滴）
- 参考底图：`design/rounds/v6_final_20f/16f_hero.png`
```text
Edit the reference screenshot (16f_hero.png) into an awe-inspiring cinematic sci-fi PBR target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Frame three chaotic suns at staggered distances with fiery layered plasma corona shaders, illuminating a flawless mirror-chrome teardrop probe ("Droplet") streaking past with a feathered volumetric cyan-white plasma wake (no hard-edged cone).
```

### 18F · `20f/18f_hero_target.png`（加缪 · 地中海悬崖）
- 参考底图：`design/rounds/v6_final_20f/18f_hero.png`
```text
Edit the reference screenshot (18f_hero.png) into a sunlit Mediterranean architectural target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Sculpt rugged, striated pale-ochre limestone cliffs (not smooth flat grey polygons) overlooking a glittering azure sea under a stark zenith noon sun, accented by a crisp whitewashed coastal lighthouse and restrained crystalline prism highlights along sharp shadow edges.
```

### 19F · `20f/19f_hero_target.png`（卡尔维诺 · 宇宙奇趣）
- 参考底图：`design/rounds/v6_final_20f/19f_hero.png`
```text
Edit the reference screenshot (19f_hero.png) into a surreal nocturnal architectural target plate (16:9). Preserve the spiral staircase, oak bookcase, brass rail, and lantern Pilgrim 1:1. Suspend an enormous pearl-cratered silver moon dominating the deep indigo night sky, crossed by delicate gilded brass orbital rings and a slender ascending wooden-and-brass ladder reaching toward the lunar rim.
```

### 20F · `20f/20f_hero_target.png`（博尔赫斯 · 巴别圣殿）
- 参考底图：`design/rounds/v6_final_20f/20f_hero.png`
```text
Edit the reference screenshot (20f_hero.png) into a luminous museum-grade architectural photography target plate (16:9). Preserve the exact inside-rotunda camera angle, Pilgrim with glowing lantern, foreground brass rail, and central lectern 1:1. Sculpt a crisp white travertine & Venetian plaster coffered dome with 64 recessed coffers, triple luminous oculus rings casting restrained warm diagonal volumetric god-rays across the floor, and firmly grounded stone codex plinths with soft ambient occlusion and subtle shadow contrast (zero blown-out flat white).
```

---

## 4. `v8_final_20f` 验收与回退说明（2026-12-30）

- **审校结果**：`v8_r2` **PASS GATE CLEARED**（报告见 `design/rounds/v8_final_20f/review.md`）：`0 P0`、`0` 错误/404、`60.4–61.8 FPS`、Critic 均分 **`8.01 / 10`**、`frozenAdjPct = 0.000%`、`haloBleedClean: true`（`7F` `9.38×`、`10F` `1.68×`）。
- **靶图回退说明**：`design/target_plates/20f/` 维持 **`20 / 21`** 张；`18f_hero_target.png` 因 `429 RESOURCE_EXHAUSTED` 配额上限仍回退参照 `design/rounds/v7_r2/18f_hero.png` + `DESIGN.md` 规范审校。
- **Stage 5 高清画册**：`design/album/` 已导出 `18` 张 `2400×1600` (2:3) 横幅、`9` 张 `2400×3200` (3:4) 无缝竖向双联画、`overview_landscape.jpg` / `overview_portrait.jpg`、`cameras.json` 与离线浏览页 `design/album/index.html`。
