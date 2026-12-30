import argparse
import html
import io
import json
import os
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

DEFAULT_PRESETS = [
    "1f_hero",
    "3f_hero",
    "5f_hero",
    "7f_hero",
    "7f_closeup",
    "11f_hero",
    "15f_hero",
    "19f_hero",
    "20f_hero",
    "portal_arch",
    "1f_low",
    "7f_low",
    "20f_low",
    "7f_wireframe",
]

TRANSITION_PRESETS = [
    "1f_mid",
    "3f_late",
    "5f_mid",
    "7f_late",
    "9f_mid",
    "11f_late",
    "13f_mid",
    "15f_late",
    "17f_mid",
    "19f_late",
    "portal_1_before",
    "portal_1_after",
    "portal_2_before",
    "portal_2_after",
    "portal_3_before",
    "portal_3_after",
    "portal_4_before",
    "portal_4_after",
]

FLICKER_DEFAULT_PRESETS = [
    "2f_hero",
    "7f_hero",
    "10f_hero",
    "20f_hero",
]

OCCLUSION_DEFAULT_PRESETS = [
    "7f_closeup",
    "10f_hero",
]

# Normalized bounding boxes (x0, y0, x1, y1) for AO halo-bleed audit:
# background sky/water patches vs foreground contact geometry.
OCCLUSION_REGIONS = {
    "7f_closeup": {
        "bg": {
            "sky_top_right": (0.68, 0.04, 0.96, 0.24),
            "water_right": (0.72, 0.56, 0.96, 0.78),
        },
        "fg": {
            "bookcase_contact": (0.04, 0.36, 0.35, 0.76),
            "pilgrim_feet": (0.38, 0.58, 0.62, 0.88),
        },
    },
    "10f_hero": {
        "bg": {
            "sky_upper": (0.10, 0.04, 0.88, 0.20),
            "sky_right": (0.70, 0.16, 0.96, 0.36),
        },
        "fg": {
            "stair_contact": (0.18, 0.58, 0.56, 0.92),
            "bookcase_contact": (0.58, 0.55, 0.92, 0.90),
        },
    },
}

# 18 curated 2:3 landscape views (2400x1600) paired into 9 seamless 3:4 portrait diptychs (2400x3200).
ALBUM_DIPTYCHS = [
    {
        "id": "d01_classical_sea_peaks",
        "title": "Classical Sea & Peaks",
        "act": 1,
        "actLabel": "Act I · 古典",
        "top": {"cam": "1f_hero", "floor": "01F", "title": "荷马 · 爱琴深海", "style": "ink_blueprint"},
        "bottom": {"cam": "3f_hero", "floor": "03F", "title": "但丁 · 神曲", "style": "ink_blueprint"},
    },
    {
        "id": "d02_threshold_ukiyoe",
        "title": "Threshold & Ukiyo-e",
        "act": 2,
        "actLabel": "Act I→II",
        "top": {"cam": "portal_1_before", "floor": "P1", "title": "第一幕拱门 · 古典至人文", "style": "threshold_arch"},
        "bottom": {"cam": "5f_hero", "floor": "05F", "title": "松尾芭蕉 · 浮世绘", "style": "ukiyoe"},
    },
    {
        "id": "d03_theater_giverny",
        "title": "Globe & Giverny",
        "act": 2,
        "actLabel": "Act II · 人文",
        "top": {"cam": "6f_hero", "floor": "06F", "title": "莎士比亚 · 环球剧场", "style": "ukiyoe"},
        "bottom": {"cam": "7f_hero", "floor": "07F", "title": "普鲁斯特 · 吉维尼", "style": "impressionist"},
    },
    {
        "id": "d04_craft_storm",
        "title": "Pilgrim Craft & Storm",
        "act": 2,
        "actLabel": "Act II · 人文",
        "top": {"cam": "7f_closeup", "floor": "07F", "title": "旅人提灯与紫藤特写", "style": "impressionist"},
        "bottom": {"cam": "8f_hero", "floor": "08F", "title": "伍尔夫 · 灯塔海岸", "style": "impressionist"},
    },
    {
        "id": "d05_fog_steam",
        "title": "Thames Fog & Steam Rail",
        "act": 3,
        "actLabel": "Act III · 现代",
        "top": {"cam": "9f_hero", "floor": "09F", "title": "狄更斯 · 雾都伦敦", "style": "bauhaus_halftone"},
        "bottom": {"cam": "10f_hero", "floor": "10F", "title": "托尔斯泰 · 蒸汽列车", "style": "bauhaus_halftone"},
    },
    {
        "id": "d06_macondo_emerald",
        "title": "Macondo & Emerald Bay",
        "act": 3,
        "actLabel": "Act III · 现代",
        "top": {"cam": "11f_hero", "floor": "11F", "title": "马尔克斯 · 马孔多", "style": "bauhaus_halftone"},
        "bottom": {"cam": "12f_hero", "floor": "12F", "title": "菲茨杰拉德 · 绿灯长湾", "style": "bauhaus_halftone"},
    },
    {
        "id": "d07_lunar_saturn",
        "title": "Lunar & Saturn",
        "act": 4,
        "actLabel": "Act IV · 科幻",
        "top": {"cam": "14f_hero", "floor": "14F", "title": "凡尔纳 · 月球天文台", "style": "cinematic_pbr"},
        "bottom": {"cam": "15f_hero", "floor": "15F", "title": "阿西莫夫 · 银河基地", "style": "cinematic_pbr"},
    },
    {
        "id": "d08_droplet_castle",
        "title": "Droplet & Gothic Keep",
        "act": 4,
        "actLabel": "Act IV→V",
        "top": {"cam": "16f_hero", "floor": "16F", "title": "刘慈欣 · 三体水滴", "style": "cinematic_pbr"},
        "bottom": {"cam": "17f_hero", "floor": "17F", "title": "卡夫卡 · 哥特城堡", "style": "cubist_prism"},
    },
    {
        "id": "d09_moon_sanctuary",
        "title": "Cosmic Moon & Sanctuary",
        "act": 5,
        "actLabel": "Act V · 无限",
        "top": {"cam": "19f_hero", "floor": "19F", "title": "卡尔维诺 · 宇宙奇趣", "style": "cubist_prism"},
        "bottom": {"cam": "20f_hero", "floor": "20F", "title": "博尔赫斯 · 巴别圣殿", "style": "pure_sanctuary"},
    },
]

FLOOR_IDS = {f"{i}f" for i in range(1, 21)}

FLOOR_META = [
    (1, 1, "Act I · 古典", "荷马 · 爱琴深海", "ink_blueprint"),
    (2, 1, "Act I · 古典", "索福克勒斯 · 剧场", "ink_blueprint"),
    (3, 1, "Act I · 古典", "但丁 · 神曲", "ink_blueprint"),
    (4, 1, "Act I · 古典", "屈原 · 楚辞", "ink_blueprint"),
    (5, 2, "Act II · 人文", "松尾芭蕉 · 浮世绘", "ukiyoe"),
    (6, 2, "Act II · 人文", "莎士比亚 · 环球剧场", "ukiyoe"),
    (7, 2, "Act II · 人文", "普鲁斯特 · 吉维尼", "impressionist"),
    (8, 2, "Act II · 人文", "伍尔夫 · 灯塔海岸", "impressionist"),
    (9, 3, "Act III · 现代", "狄更斯 · 雾都伦敦", "bauhaus_halftone"),
    (10, 3, "Act III · 现代", "托尔斯泰 · 蒸汽列车", "bauhaus_halftone"),
    (11, 3, "Act III · 现代", "马尔克斯 · 马孔多", "bauhaus_halftone"),
    (12, 3, "Act III · 现代", "菲茨杰拉德 · 绿灯长湾", "bauhaus_halftone"),
    (13, 4, "Act IV · 科幻", "圣埃克苏佩里 · B-612", "cinematic_pbr"),
    (14, 4, "Act IV · 科幻", "凡尔纳 · 月球天文台", "cinematic_pbr"),
    (15, 4, "Act IV · 科幻", "阿西莫夫 · 银河基地", "cinematic_pbr"),
    (16, 4, "Act IV · 科幻", "刘慈欣 · 三体水滴", "cinematic_pbr"),
    (17, 5, "Act V · 无限", "卡夫卡 · 哥特城堡", "cubist_prism"),
    (18, 5, "Act V · 无限", "加缪 · 地中海悬崖", "cubist_prism"),
    (19, 5, "Act V · 无限", "卡尔维诺 · 宇宙奇趣", "cubist_prism"),
    (20, 5, "Act V · 无限", "博尔赫斯 · 巴别圣殿", "pure_sanctuary"),
]

ACT_ACCENT = {
    1: "#1D4ED8",
    2: "#0F766E",
    3: "#B45309",
    4: "#6D28D9",
    5: "#991B1B",
}


def resolve_cam_id(preset: str) -> tuple[str, bool]:
    if preset.endswith("_wireframe"):
        base = preset[: -len("_wireframe")]
        if base in FLOOR_IDS:
            return f"{base}_hero", True
        return base, True
    return preset, False


def wait_for_webgl_settle(page, settle_ms: int = 3000) -> None:
    page.wait_for_selector("canvas", timeout=20000)
    try:
        page.wait_for_load_state("networkidle", timeout=10000)
    except Exception:
        pass
    page.evaluate(
        """() => new Promise((resolve) => {
            let count = 0;
            function step() {
                count++;
                if (count >= 6) resolve();
                else requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
        })"""
    )
    page.wait_for_timeout(settle_ms)


def wait_raf_frames(page, count: int = 2) -> None:
    page.evaluate(
        """(n) => new Promise((resolve) => {
            let i = 0;
            function tick() {
                i++;
                if (i >= n) resolve();
                else requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
        })""",
        count,
    )


def count_debug_panels(page) -> int:
    return page.locator(
        '[aria-label="Director Control Panel"], :text("Director Console"), :text("01 · Camera Presets")'
    ).count()


def measure_fps(page, duration_ms: int = 900) -> float:
    return page.evaluate(
        """(ms) => new Promise((resolve) => {
            const warmEnd = performance.now() + 600;
            function warmup(now) {
                if (now >= warmEnd) {
                    let frames = 0;
                    const start = performance.now();
                    function tick(t) {
                        frames++;
                        if (t - start >= ms) {
                            resolve(Number(((frames * 1000) / Math.max(1, t - start)).toFixed(1)));
                        } else {
                            requestAnimationFrame(tick);
                        }
                    }
                    requestAnimationFrame(tick);
                } else {
                    requestAnimationFrame(warmup);
                }
            }
            requestAnimationFrame(warmup);
        })""",
        duration_ms,
    )


def launch_browser(p):
    launch_args = [
        "--enable-webgl",
        "--ignore-gpu-blocklist",
    ]
    for kwargs in (
        {"channel": "chrome"},
        {"channel": "msedge"},
        {"executable_path": r"C:\Program Files\Google\Chrome\Application\chrome.exe"},
        {"executable_path": r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"},
        {},
    ):
        try:
            return p.chromium.launch(headless=True, args=launch_args, **kwargs)
        except Exception:
            continue
    raise RuntimeError("Could not launch Chrome, Edge, or Playwright Chromium")


def _rel_uri(target: Path, base_dir: Path) -> str:
    try:
        rel = os.path.relpath(target.resolve(), base_dir.resolve())
    except Exception:
        rel = str(target)
    return rel.replace("\\", "/")


def _resolve_round_dir(raw: str) -> Path:
    p = Path(raw)
    if p.exists():
        return p
    alt = Path("design/rounds") / raw
    if alt.exists():
        return alt
    return p


def _fps_badge(fps: float | None) -> tuple[str, str]:
    if fps is None:
        return "—", "badge-muted"
    if fps >= 58.0:
        return f"{fps:.1f} FPS", "badge-ok"
    if fps >= 45.0:
        return f"{fps:.1f} FPS", "badge-warn"
    return f"{fps:.1f} FPS", "badge-err"


def _score_badge(score: float | None) -> tuple[str, str]:
    if score is None:
        return "—", "badge-muted"
    if score >= 8.0:
        return f"{score:.1f}/10", "badge-ok"
    if score >= 7.0:
        return f"{score:.1f}/10", "badge-warn"
    return f"{score:.1f}/10", "badge-err"


def _load_json_safe(path: Path) -> dict | None:
    if not path.exists():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        return raw if isinstance(raw, dict) else None
    except Exception:
        return None


def _load_critic_scores(out_dir: Path, critic_arg: str) -> dict:
    candidates = []
    if critic_arg:
        candidates.append(Path(critic_arg))
    candidates.extend([out_dir / "critic_scores.json", out_dir / "critic.json"])
    for cand in candidates:
        raw = _load_json_safe(cand)
        if raw is not None:
            return raw.get("floors", raw)
    return {}


def _diff_metrics_rgb(img_a_bytes: bytes, img_b_bytes: bytes, threshold: int = 12):
    import numpy as np
    from PIL import Image

    arr_a = np.asarray(Image.open(io.BytesIO(img_a_bytes)).convert("RGB"), dtype=np.int16)
    arr_b = np.asarray(Image.open(io.BytesIO(img_b_bytes)).convert("RGB"), dtype=np.int16)
    if arr_a.shape != arr_b.shape:
        h, w = arr_a.shape[:2]
        im_b = Image.open(io.BytesIO(img_b_bytes)).convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
        arr_b = np.asarray(im_b, dtype=np.int16)
    abs_delta = np.abs(arr_a - arr_b)
    max_ch = abs_delta.max(axis=2)
    pct_gt = float((max_ch > threshold).mean() * 100.0)
    mean_abs = float(abs_delta.mean())
    p99 = float(np.percentile(max_ch, 99))
    return pct_gt, mean_abs, p99, abs_delta


def _save_diff_heatmap(abs_delta, dest_path: Path, gain: float = 6.0) -> None:
    import numpy as np
    from PIL import Image

    dest_path.parent.mkdir(parents=True, exist_ok=True)
    mag = np.clip(abs_delta.max(axis=2).astype(np.float32) * gain, 0, 255).astype(np.uint8)
    # Dark slate -> amber -> crimson heatmap
    r = np.clip(mag * 1.45, 0, 255).astype(np.uint8)
    g = np.clip((mag.astype(np.float32) - 40.0) * 1.2, 0, 255).astype(np.uint8)
    b = np.clip((80.0 - mag.astype(np.float32)) * 0.55, 0, 48).astype(np.uint8)
    rgb = np.stack([r, g, b], axis=2)
    Image.fromarray(rgb, mode="RGB").save(dest_path)


def run_flicker_check(browser, base_url: str, out_dir: Path, round_name: str, presets: list[str]) -> dict:
    """GAFA-style temporal stability check:
    1) Frozen stationary adjacent frames (rAF paused between readbacks, expect 0.0%).
    2) Live stationary adjacent frames (2 rAF apart, catches shimmering / shadow crawl).
    3) Subtle camera micro-shift (+3px, +2px mouse drag) vs baseline (catches subpixel aliasing / texel crawl).
    """
    flicker_dir = out_dir / "flicker"
    flicker_dir.mkdir(parents=True, exist_ok=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    threshold = 12
    results = {}

    for preset in presets:
        page = ctx.new_page()
        c_errs = []
        page.on("console", lambda msg: c_errs.append(msg.text) if msg.type == "error" else None)
        cam_id, _ = resolve_cam_id(preset)
        target_url = f"{base_url}/?clean=1&cam={cam_id}"
        page.goto(target_url, wait_until="domcontentloaded", timeout=30000)
        wait_for_webgl_settle(page, 2600)

        # 1. Frozen adjacent frames (pause rAF temporarily so compositor/MSAA stability is isolated)
        page.evaluate(
            """() => {
                window.__origRAF = window.requestAnimationFrame;
                window.__frozenRAFs = [];
                window.requestAnimationFrame = (cb) => { window.__frozenRAFs.push(cb); return window.__frozenRAFs.length; };
            }"""
        )
        frozen_a = page.screenshot()
        page.wait_for_timeout(80)
        frozen_b = page.screenshot()
        page.evaluate(
            """() => {
                if (window.__origRAF) {
                    const orig = window.__origRAF;
                    window.requestAnimationFrame = orig;
                    const q = window.__frozenRAFs || [];
                    window.__frozenRAFs = [];
                    q.forEach((cb) => orig(cb));
                }
            }"""
        )

        # 2. Live stationary adjacent frames (camera untouched, ~2 rAF frames apart)
        wait_raf_frames(page, 3)
        live_a = page.screenshot()
        wait_raf_frames(page, 2)
        live_b = page.screenshot()

        # 3. Subtle camera micro-shift (+3px, +2px pointer drag on canvas center)
        page.mouse.move(720, 450)
        page.mouse.down(button="left")
        page.mouse.move(723, 452, steps=3)
        page.mouse.up(button="left")
        wait_raf_frames(page, 4)
        shift_a = page.screenshot()

        frozen_pct, frozen_mean, frozen_p99, _ = _diff_metrics_rgb(frozen_a, frozen_b, threshold)
        live_pct, live_mean, live_p99, live_delta = _diff_metrics_rgb(live_a, live_b, threshold)
        shift_pct, shift_mean, shift_p99, shift_delta = _diff_metrics_rgb(live_a, shift_a, threshold)

        diff_live_path = flicker_dir / f"{preset}_live_diff.png"
        diff_shift_path = flicker_dir / f"{preset}_microshift_diff.png"
        _save_diff_heatmap(live_delta, diff_live_path, gain=6.0)
        _save_diff_heatmap(shift_delta, diff_shift_path, gain=5.0)

        passed = (frozen_pct <= 0.05) and (live_pct <= 2.5) and (len(c_errs) == 0)
        results[preset] = {
            "url": target_url,
            "threshold": threshold,
            "frozenAdjPct": round(frozen_pct, 4),
            "frozenMeanAbs": round(frozen_mean, 4),
            "frozenP99": round(frozen_p99, 2),
            "liveAdjPct": round(live_pct, 4),
            "liveMeanAbs": round(live_mean, 4),
            "liveP99": round(live_p99, 2),
            "microShiftPct": round(shift_pct, 4),
            "microShiftMeanAbs": round(shift_mean, 4),
            "microShiftP99": round(shift_p99, 2),
            "liveDiffImage": str(diff_live_path),
            "microShiftDiffImage": str(diff_shift_path),
            "consoleErrors": c_errs,
            "pass": passed,
        }
        print(
            f"[flicker {preset}] frozen={frozen_pct:.3f}% live={live_pct:.3f}% microShift={shift_pct:.3f}% pass={passed}"
        )
        page.close()

    ctx.close()
    vals = list(results.values())
    avg_frozen = sum(v["frozenAdjPct"] for v in vals) / max(1, len(vals))
    avg_live = sum(v["liveAdjPct"] for v in vals) / max(1, len(vals))
    avg_shift = sum(v["microShiftPct"] for v in vals) / max(1, len(vals))
    report = {
        "round": round_name,
        "url": base_url,
        "threshold": threshold,
        "measuredAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "summary": {
            "avgFrozenDiffPct": round(avg_frozen, 4),
            "avgLiveAdjDiffPct": round(avg_live, 4),
            "avgMicroShiftDiffPct": round(avg_shift, 4),
            "maxLiveAdjDiffPct": round(max((v["liveAdjPct"] for v in vals), default=0.0), 4),
            "maxMicroShiftDiffPct": round(max((v["microShiftPct"] for v in vals), default=0.0), 4),
            "pass": all(v["pass"] for v in vals),
        },
        "presets": results,
    }
    report_path = out_dir / "flicker_report.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[flicker] saved {report_path}")
    return report


def run_occlusion_check(browser, base_url: str, out_dir: Path, round_name: str, presets: list[str]) -> dict:
    """GAFA-style AO halo bleed check: N8AO ON vs OFF (?n8ao=0) comparing
    mean abs green-channel delta on background sky/water patches vs foreground contact region.
    """
    import numpy as np
    from PIL import Image, ImageDraw

    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    results = {}

    for preset in presets:
        cam_id, _ = resolve_cam_id(preset)
        p_on = ctx.new_page()
        c_errs_on = []
        p_on.on("console", lambda msg: c_errs_on.append(msg.text) if msg.type == "error" else None)
        p_on.goto(f"{base_url}/?clean=1&cam={cam_id}", wait_until="domcontentloaded", timeout=30000)
        wait_for_webgl_settle(p_on, 2600)
        on_path = out_dir / f"{preset}_n8ao_on.png"
        on_bytes = p_on.screenshot(path=str(on_path))
        p_on.close()

        p_off = ctx.new_page()
        c_errs_off = []
        p_off.on("console", lambda msg: c_errs_off.append(msg.text) if msg.type == "error" else None)
        p_off.goto(f"{base_url}/?clean=1&n8ao=0&cam={cam_id}", wait_until="domcontentloaded", timeout=30000)
        wait_for_webgl_settle(p_off, 2600)
        off_path = out_dir / f"{preset}_n8ao_off.png"
        off_bytes = p_off.screenshot(path=str(off_path))
        p_off.close()

        arr_on = np.asarray(Image.open(io.BytesIO(on_bytes)).convert("RGB"), dtype=np.float32)
        arr_off = np.asarray(Image.open(io.BytesIO(off_bytes)).convert("RGB"), dtype=np.float32)
        h, w = arr_on.shape[:2]
        green_delta = np.abs(arr_on[:, :, 1] - arr_off[:, :, 1])
        rgb_mean_delta = float(np.abs(arr_on - arr_off).mean())

        spec = OCCLUSION_REGIONS.get(
            preset,
            {
                "bg": {"sky_top": (0.10, 0.03, 0.90, 0.18)},
                "fg": {"fg_contact": (0.20, 0.58, 0.80, 0.90)},
            },
        )

        def patch_stats(boxes: dict[str, tuple[float, float, float, float]]) -> tuple[dict, float]:
            detail = {}
            vals = []
            for name, (x0, y0, x1, y1) in boxes.items():
                px0, py0, px1, py1 = int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)
                sub = green_delta[py0:py1, px0:px1]
                m = float(sub.mean()) if sub.size else 0.0
                detail[name] = {
                    "box": [px0, py0, px1, py1],
                    "meanAbsGreenDelta": round(m, 4),
                    "p95AbsGreenDelta": round(float(np.percentile(sub, 95)) if sub.size else 0.0, 4),
                }
                vals.append(m)
            return detail, float(sum(vals) / max(1, len(vals)))

        bg_detail, bg_mean = patch_stats(spec["bg"])
        fg_detail, fg_mean = patch_stats(spec["fg"])
        ratio = fg_mean / max(0.05, bg_mean)
        # Clean AO shows noticeable contact darkening on foreground while background sky/water stays clean.
        halo_clean = bg_mean <= 4.5 and (fg_mean >= bg_mean or bg_mean <= 1.2)

        # Save side-by-side ON | OFF | Amplified green-delta heatmap
        thumb_w, thumb_h = 640, 400
        im_on = Image.open(on_path).convert("RGB").resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
        im_off = Image.open(off_path).convert("RGB").resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
        gd_u8 = np.clip(green_delta * 6.0, 0, 255).astype(np.uint8)
        hm_rgb = np.stack(
            [
                np.clip(gd_u8.astype(np.float32) * 0.4, 0, 255).astype(np.uint8),
                gd_u8,
                np.clip(gd_u8.astype(np.float32) * 0.75, 0, 255).astype(np.uint8),
            ],
            axis=2,
        )
        im_hm = Image.fromarray(hm_rgb, mode="RGB").resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
        draw_hm = ImageDraw.Draw(im_hm)
        for info in bg_detail.values():
            bx0, by0, bx1, by1 = info["box"]
            draw_hm.rectangle(
                [bx0 * thumb_w / w, by0 * thumb_h / h, bx1 * thumb_w / w, by1 * thumb_h / h],
                outline=(56, 189, 248),
                width=2,
            )
        for info in fg_detail.values():
            bx0, by0, bx1, by1 = info["box"]
            draw_hm.rectangle(
                [bx0 * thumb_w / w, by0 * thumb_h / h, bx1 * thumb_w / w, by1 * thumb_h / h],
                outline=(251, 146, 60),
                width=2,
            )

        bar_h = 30
        gap = 6
        comp = Image.new("RGB", (thumb_w * 3 + gap * 2, thumb_h + bar_h), (15, 23, 42))
        cd = ImageDraw.Draw(comp)
        cd.text((12, 8), f"{preset} · N8AO ON", fill=(241, 245, 249))
        cd.text((thumb_w + gap + 12, 8), f"{preset} · N8AO OFF (?n8ao=0)", fill=(241, 245, 249))
        cd.text((thumb_w * 2 + gap * 2 + 12, 8), f"Green Delta x6 (bg={bg_mean:.2f} fg={fg_mean:.2f})", fill=(134, 239, 172))
        comp.paste(im_on, (0, bar_h))
        comp.paste(im_off, (thumb_w + gap, bar_h))
        comp.paste(im_hm, (thumb_w * 2 + gap * 2, bar_h))
        delta_path = out_dir / f"occlusion_{preset}_delta.png"
        comp.save(delta_path)

        results[preset] = {
            "n8aoOnPath": str(on_path),
            "n8aoOffPath": str(off_path),
            "deltaImage": str(delta_path),
            "frameRgbMeanDelta": round(rgb_mean_delta, 4),
            "bgMeanGreenDelta": round(bg_mean, 4),
            "fgMeanGreenDelta": round(fg_mean, 4),
            "fgToBgRatio": round(ratio, 3),
            "bgPatches": bg_detail,
            "fgPatches": fg_detail,
            "haloBleedClean": halo_clean,
            "consoleErrors": c_errs_on + c_errs_off,
        }
        print(
            f"[occlusion {preset}] bgG={bg_mean:.3f} fgG={fg_mean:.3f} ratio={ratio:.2f}x clean={halo_clean} -> {delta_path}"
        )

    ctx.close()
    vals = list(results.values())
    report = {
        "round": round_name,
        "url": base_url,
        "measuredAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "summary": {
            "maxBgMeanGreenDelta": round(max((v["bgMeanGreenDelta"] for v in vals), default=0.0), 4),
            "avgFgMeanGreenDelta": round(sum(v["fgMeanGreenDelta"] for v in vals) / max(1, len(vals)), 4),
            "haloBleedClean": all(v["haloBleedClean"] for v in vals),
            "pass": all(v["haloBleedClean"] and len(v["consoleErrors"]) == 0 for v in vals),
        },
        "presets": results,
    }
    report_path = out_dir / "occlusion_report.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[occlusion] saved {report_path}")
    return report


def generate_album_html(album_dir: Path, manifest: dict, preview_url: str) -> Path:
    diptychs = manifest.get("diptychs", [])
    landscape = manifest.get("landscape", [])
    round_name = manifest.get("round", "album")
    generated_at = manifest.get("generatedAt", "")
    preview_base = preview_url.rstrip("/")

    diptych_cards = []
    for idx, d in enumerate(diptychs, start=1):
        act_num = d.get("act", 1)
        accent = ACT_ACCENT.get(act_num, "#0F172A")
        p_uri = html.escape(_rel_uri(album_dir / d["portraitPath"], album_dir))
        cam_top = html.escape(d["top"]["cam"])
        cam_bot = html.escape(d["bottom"]["cam"])
        diptych_cards.append(
            f'<article class="dip-card" data-act="{act_num}" style="--act-accent:{accent}">'
            f'<button type="button" class="dip-img-btn" data-lb-group="diptych" data-lb-idx="{idx - 1}"'
            f' data-src="{p_uri}" data-title="D{idx:02d} · {html.escape(d["title"])}"'
            f' data-meta="{html.escape(d["actLabel"])} · {d["top"]["floor"]} + {d["bottom"]["floor"]} · 2400×3200"'
            f' data-live="{preview_base}/?cam={cam_top}">'
            f'<img src="{p_uri}" alt="{html.escape(d["title"])}" loading="lazy" />'
            f'</button>'
            f'<div class="card-foot">'
            f'<div class="foot-main">'
            f'<span class="idx-pill">D{idx:02d}</span>'
            f'<h3>{html.escape(d["title"])}</h3>'
            f'</div>'
            f'<div class="foot-meta">'
            f'<span>{html.escape(d["actLabel"])}</span>'
            f'<div class="foot-links">'
            f'<a href="{preview_base}/?cam={cam_top}" target="_blank" rel="noopener">{d["top"]["floor"]} ↗</a>'
            f'<a href="{preview_base}/?cam={cam_bot}" target="_blank" rel="noopener">{d["bottom"]["floor"]} ↗</a>'
            f'</div>'
            f'</div>'
            f'</div>'
            f'</article>'
        )

    land_cards = []
    for idx, item in enumerate(landscape, start=1):
        act_num = item.get("act", 1)
        accent = ACT_ACCENT.get(act_num, "#0F172A")
        l_uri = html.escape(_rel_uri(album_dir / item["path"], album_dir))
        cam_id = html.escape(item["cam"])
        land_cards.append(
            f'<article class="land-card" data-act="{act_num}" style="--act-accent:{accent}">'
            f'<button type="button" class="land-img-btn" data-lb-group="landscape" data-lb-idx="{idx - 1}"'
            f' data-src="{l_uri}" data-title="{idx:02d} · {html.escape(item["floor"])} · {html.escape(item["title"])}"'
            f' data-meta="{html.escape(item["style"])} · {cam_id} · 2400×1600"'
            f' data-live="{preview_base}/?cam={cam_id}">'
            f'<img src="{l_uri}" alt="{html.escape(item["title"])}" loading="lazy" />'
            f'</button>'
            f'<div class="card-foot">'
            f'<div class="foot-main">'
            f'<span class="idx-pill">{html.escape(item["floor"])}</span>'
            f'<h3>{html.escape(item["title"])}</h3>'
            f'</div>'
            f'<div class="foot-meta">'
            f'<code>{html.escape(item["style"])}</code>'
            f'<a href="{preview_base}/?cam={cam_id}" target="_blank" rel="noopener">Live ↗</a>'
            f'</div>'
            f'</div>'
            f'</article>'
        )

    ov_land_uri = html.escape("overview_landscape.jpg")
    ov_port_uri = html.escape("overview_portrait.jpg")

    doc = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>BABEL 20F Photo Album · {html.escape(round_name)}</title>
<style>
  :root {{
    --bg: #F1F5F9;
    --surface: #FFFFFF;
    --ink-1: #0F172A;
    --ink-2: #475569;
    --ink-3: #64748B;
    --accent: #DC2626;
    --shadow: 0 4px 12px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04);
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    background: var(--bg);
    color: var(--ink-1);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }}
  .wrap {{ max-width: 1520px; margin: 0 auto; padding: 24px 24px 64px; }}
  .hero {{
    background: var(--surface);
    border-top: 4px solid var(--accent);
    border-radius: 12px;
    box-shadow: var(--shadow);
    padding: 20px 24px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
  }}
  .eyebrow {{
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #991B1B;
  }}
  h1 {{ margin: 4px 0 0; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }}
  .meta-line {{ margin-top: 4px; font-size: 12px; color: var(--ink-3); }}
  .kpis {{
    display: grid;
    grid-template-columns: repeat(3, minmax(110px, 1fr));
    gap: 12px;
  }}
  .kpi {{
    background: #F8FAFC;
    border-radius: 8px;
    padding: 10px 14px;
    text-align: right;
  }}
  .kpi-anchor {{ background: #FEF2F2; color: #991B1B; }}
  .kpi-lbl {{ font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.85; }}
  .kpi-val {{ font-size: 20px; font-weight: 700; margin-top: 2px; }}
  .toolbar {{
    margin-top: 18px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }}
  .seg {{
    display: inline-flex;
    background: var(--surface);
    padding: 4px;
    border-radius: 10px;
    box-shadow: var(--shadow);
    gap: 4px;
  }}
  .seg-btn, .act-btn {{
    border: 0;
    border-radius: 7px;
    padding: 7px 14px;
    font-size: 12px;
    font-weight: 600;
    background: transparent;
    color: var(--ink-2);
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }}
  .seg-btn.active {{ background: var(--ink-1); color: #FFFFFF; }}
  .act-chips {{ display: flex; flex-wrap: wrap; gap: 6px; }}
  .act-btn {{ background: var(--surface); box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05); }}
  .act-btn.active {{ background: var(--ink-1); color: #FFFFFF; }}
  .view-panel {{ margin-top: 18px; }}
  .view-panel[hidden] {{ display: none; }}
  .dip-grid {{
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
  }}
  .land-grid {{
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }}
  .dip-card, .land-card, .ov-card {{
    background: var(--surface);
    border-left: 4px solid var(--act-accent, #0F172A);
    border-radius: 10px;
    overflow: hidden;
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
  }}
  .ov-card {{ border-left: 0; border-top: 4px solid var(--ink-1); padding: 16px; gap: 12px; }}
  .dip-img-btn, .land-img-btn {{
    border: 0;
    padding: 0;
    margin: 0;
    background: #0F172A;
    cursor: zoom-in;
    display: block;
    width: 100%;
    overflow: hidden;
  }}
  .dip-img-btn img {{
    width: 100%;
    aspect-ratio: 3 / 4;
    object-fit: cover;
    display: block;
  }}
  .land-img-btn img {{
    width: 100%;
    aspect-ratio: 3 / 2;
    object-fit: cover;
    display: block;
  }}
  .card-foot {{
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }}
  .foot-main {{ display: flex; align-items: center; gap: 8px; }}
  .idx-pill {{
    font-size: 11px;
    font-weight: 800;
    color: var(--act-accent, #0F172A);
    background: #F1F5F9;
    padding: 3px 7px;
    border-radius: 5px;
    flex-shrink: 0;
  }}
  .foot-main h3 {{
    margin: 0;
    font-size: 13.5px;
    font-weight: 700;
    color: var(--ink-1);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }}
  .foot-meta {{
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11.5px;
    color: var(--ink-3);
  }}
  .foot-meta code {{
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 10.5px;
    color: var(--ink-2);
  }}
  .foot-links {{ display: inline-flex; gap: 10px; }}
  .foot-meta a {{
    color: #1D4ED8;
    font-weight: 600;
    text-decoration: none;
  }}
  .foot-meta a:hover {{ text-decoration: underline; }}
  .ov-stack {{ display: flex; flex-direction: column; gap: 20px; }}
  .ov-card h2 {{ margin: 0; font-size: 15px; font-weight: 700; color: var(--ink-1); }}
  .ov-card img {{ width: 100%; border-radius: 6px; display: block; background: #0F172A; }}
  dialog.lb {{
    border: 0;
    padding: 0;
    background: transparent;
    max-width: 96vw;
    max-height: 95vh;
  }}
  dialog.lb::backdrop {{ background: rgba(15, 23, 42, 0.88); }}
  .lb-shell {{
    background: #0F172A;
    border-radius: 10px;
    overflow: hidden;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
  }}
  .lb-bar {{
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    color: #F8FAFC;
  }}
  .lb-title {{ font-size: 13px; font-weight: 700; }}
  .lb-meta {{ font-size: 11px; color: #CBD5E1; margin-left: 10px; }}
  .lb-actions {{ display: inline-flex; align-items: center; gap: 8px; }}
  .lb-btn {{
    border: 0;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.14);
    color: #FFFFFF;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
  }}
  .lb-btn:hover {{ background: rgba(255, 255, 255, 0.24); }}
  .lb-img {{
    display: block;
    max-width: 94vw;
    max-height: 84vh;
    margin: 0 auto;
    background: #020617;
  }}
  @media (max-width: 960px) {{
    .dip-grid, .land-grid {{ grid-template-columns: repeat(2, minmax(0, 1fr)); }}
  }}
  @media (max-width: 640px) {{
    .dip-grid, .land-grid {{ grid-template-columns: 1fr; }}
    .kpis {{ width: 100%; }}
  }}
</style>
</head>
<body>
<div class="wrap">
  <section class="hero">
    <div>
      <div class="eyebrow">BABEL 20F Photo Album</div>
      <h1>{html.escape(round_name)} · Curated Plates &amp; Diptychs</h1>
      <div class="meta-line">Exported {html.escape(generated_at)} · Offline high-res archive</div>
    </div>
    <div class="kpis">
      <div class="kpi kpi-anchor">
        <div class="kpi-lbl">Diptychs 3:4</div>
        <div class="kpi-val">{len(diptychs)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Plates 2:3</div>
        <div class="kpi-val">{len(landscape)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Resolution</div>
        <div class="kpi-val">2400px</div>
      </div>
    </div>
  </section>

  <nav class="toolbar" aria-label="Album controls">
    <div class="seg" role="tablist">
      <button type="button" class="seg-btn active" data-view="diptych">9 Diptychs (3:4)</button>
      <button type="button" class="seg-btn" data-view="landscape">18 Plates (2:3)</button>
      <button type="button" class="seg-btn" data-view="overview">Contact Sheets</button>
    </div>
    <div class="act-chips">
      <button type="button" class="act-btn active" data-act="all">All</button>
      <button type="button" class="act-btn" data-act="1">Act I</button>
      <button type="button" class="act-btn" data-act="2">Act II</button>
      <button type="button" class="act-btn" data-act="3">Act III</button>
      <button type="button" class="act-btn" data-act="4">Act IV</button>
      <button type="button" class="act-btn" data-act="5">Act V</button>
    </div>
  </nav>

  <section class="view-panel" id="panel-diptych">
    <div class="dip-grid">{"".join(diptych_cards)}</div>
  </section>

  <section class="view-panel" id="panel-landscape" hidden>
    <div class="land-grid">{"".join(land_cards)}</div>
  </section>

  <section class="view-panel" id="panel-overview" hidden>
    <div class="ov-stack">
      <article class="ov-card">
        <h2>Landscape Contact Sheet (18 × 2:3)</h2>
        <img src="{ov_land_uri}" alt="Overview Landscape" />
      </article>
      <article class="ov-card">
        <h2>Portrait Diptych Contact Sheet (9 × 3:4)</h2>
        <img src="{ov_port_uri}" alt="Overview Portrait" />
      </article>
    </div>
  </section>
</div>

<dialog class="lb" id="lb">
  <div class="lb-shell">
    <div class="lb-bar">
      <div><span class="lb-title" id="lb-title"></span><span class="lb-meta" id="lb-meta"></span></div>
      <div class="lb-actions">
        <a class="lb-btn" id="lb-live" href="#" target="_blank" rel="noopener">Live ↗</a>
        <button type="button" class="lb-btn" id="lb-prev">←</button>
        <button type="button" class="lb-btn" id="lb-next">→</button>
        <button type="button" class="lb-btn" id="lb-close">Close</button>
      </div>
    </div>
    <img class="lb-img" id="lb-img" alt="" />
  </div>
</dialog>

<script>
  const viewBtns = document.querySelectorAll('.seg-btn');
  const panels = {{
    diptych: document.getElementById('panel-diptych'),
    landscape: document.getElementById('panel-landscape'),
    overview: document.getElementById('panel-overview'),
  }};
  viewBtns.forEach((b) => {{
    b.addEventListener('click', () => {{
      viewBtns.forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      Object.entries(panels).forEach(([k, el]) => {{ el.hidden = k !== b.dataset.view; }});
    }});
  }});

  const actBtns = document.querySelectorAll('.act-btn');
  actBtns.forEach((b) => {{
    b.addEventListener('click', () => {{
      actBtns.forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      const a = b.dataset.act;
      document.querySelectorAll('.dip-card, .land-card').forEach((card) => {{
        card.style.display = (a === 'all' || card.dataset.act === a) ? '' : 'none';
      }});
    }});
  }});

  const lb = document.getElementById('lb');
  const lbImg = document.getElementById('lb-img');
  const lbTitle = document.getElementById('lb-title');
  const lbMeta = document.getElementById('lb-meta');
  const lbLive = document.getElementById('lb-live');
  let activeList = [];
  let activeIdx = 0;

  function showLb(idx) {{
    if (!activeList.length) return;
    activeIdx = (idx + activeList.length) % activeList.length;
    const el = activeList[activeIdx];
    lbImg.src = el.dataset.src;
    lbTitle.textContent = el.dataset.title || '';
    lbMeta.textContent = el.dataset.meta || '';
    lbLive.href = el.dataset.live || '#';
    if (!lb.open) lb.showModal();
  }}

  document.querySelectorAll('[data-lb-group]').forEach((el) => {{
    el.addEventListener('click', () => {{
      const g = el.dataset.lbGroup;
      activeList = Array.from(document.querySelectorAll(`[data-lb-group="${{g}}"]`));
      showLb(Number(el.dataset.lbIdx || 0));
    }});
  }});
  document.getElementById('lb-prev').addEventListener('click', () => showLb(activeIdx - 1));
  document.getElementById('lb-next').addEventListener('click', () => showLb(activeIdx + 1));
  document.getElementById('lb-close').addEventListener('click', () => lb.close());
  lb.addEventListener('click', (e) => {{ if (e.target === lb) lb.close(); }});
  window.addEventListener('keydown', (e) => {{
    if (!lb.open) return;
    if (e.key === 'ArrowLeft') showLb(activeIdx - 1);
    if (e.key === 'ArrowRight') showLb(activeIdx + 1);
  }});
</script>
</body>
</html>
"""
    html_path = album_dir / "index.html"
    html_path.write_text(doc, encoding="utf-8")
    return html_path


def run_album_export(browser, base_url: str, album_dir: Path, round_name: str, preview_url: str) -> dict:
    """Stage 5 Photo Album exporter:
    - 18 curated 2:3 landscape shots (2400x1600) in design/album/landscape/
    - 9 seamless 3:4 portrait vertical diptychs (2400x3200) in design/album/portrait/
    - Contact sheets: overview_landscape.jpg & overview_portrait.jpg
    - Manifest: cameras.json
    - Offline Refactoring-UI viewer: index.html
    """
    from PIL import Image, ImageDraw

    land_dir = album_dir / "landscape"
    port_dir = album_dir / "portrait"
    land_dir.mkdir(parents=True, exist_ok=True)
    port_dir.mkdir(parents=True, exist_ok=True)

    # 1200x800 @ DPR=2 yields exact 2400x1600 (2:3 landscape) cleanly while matching crisp DPR-2 WebGL rendering.
    ctx = browser.new_context(viewport={"width": 1200, "height": 800}, device_scale_factor=2)

    landscape_manifest = []
    diptych_manifest = []
    captured_imgs: dict[str, Path] = {}

    shot_idx = 0
    for d in ALBUM_DIPTYCHS:
        pair_paths = {}
        for slot in ("top", "bottom"):
            meta = d[slot]
            cam_id = meta["cam"]
            shot_idx += 1
            fname = f"{shot_idx:02d}_{cam_id}.png"
            dest = land_dir / fname

            page = ctx.new_page()
            c_errs = []
            page.on("console", lambda msg: c_errs.append(msg.text) if msg.type == "error" else None)
            target_url = f"{base_url}/?clean=1&cam={cam_id}"
            page.goto(target_url, wait_until="domcontentloaded", timeout=30000)
            wait_for_webgl_settle(page, 2800)
            page.screenshot(path=str(dest), timeout=45000)
            page.close()

            # Guarantee exact 2400x1600
            im = Image.open(dest).convert("RGB")
            if im.size != (2400, 1600):
                im = im.resize((2400, 1600), Image.Resampling.LANCZOS)
                im.save(dest)

            captured_imgs[cam_id] = dest
            pair_paths[slot] = dest
            landscape_manifest.append(
                {
                    "index": shot_idx,
                    "cam": cam_id,
                    "floor": meta["floor"],
                    "title": meta["title"],
                    "style": meta["style"],
                    "act": d["act"],
                    "width": 2400,
                    "height": 1600,
                    "path": f"landscape/{fname}",
                    "consoleErrors": c_errs,
                }
            )
            print(f"[album {shot_idx:02d}/18] {cam_id} (2400x1600) err={len(c_errs)} -> {dest}")

        # Seamless vertical 3:4 portrait diptych (2400x3200)
        top_im = Image.open(pair_paths["top"]).convert("RGB")
        bot_im = Image.open(pair_paths["bottom"]).convert("RGB")
        dip = Image.new("RGB", (2400, 3200), (15, 23, 42))
        dip.paste(top_im, (0, 0))
        dip.paste(bot_im, (0, 1600))
        dip_fname = f"{d['id']}.png"
        dip_path = port_dir / dip_fname
        dip.save(dip_path)
        diptych_manifest.append(
            {
                "id": d["id"],
                "title": d["title"],
                "act": d["act"],
                "actLabel": d["actLabel"],
                "width": 2400,
                "height": 3200,
                "portraitPath": f"portrait/{dip_fname}",
                "top": d["top"],
                "bottom": d["bottom"],
            }
        )
        print(f"[album diptych] {dip_fname} (2400x3200) -> {dip_path}")

    ctx.close()

    # Contact sheet: overview_landscape.jpg (3x6 grid)
    cols_l, rows_l = 3, 6
    tw_l, th_l = 660, 440
    pad, cap_h = 18, 28
    ov_l = Image.new(
        "RGB",
        (pad + cols_l * (tw_l + pad), pad + 42 + rows_l * (th_l + cap_h + pad)),
        (15, 23, 42),
    )
    dl = ImageDraw.Draw(ov_l)
    dl.text((pad, 16), f"BABEL 20F ALBUM · 18 LANDSCAPE PLATES (2:3 · 2400x1600) · {round_name}", fill=(241, 245, 249))
    for i, item in enumerate(landscape_manifest):
        r, c = divmod(i, cols_l)
        x = pad + c * (tw_l + pad)
        y = pad + 42 + r * (th_l + cap_h + pad)
        thumb = Image.open(album_dir / item["path"]).convert("RGB").resize((tw_l, th_l), Image.Resampling.LANCZOS)
        ov_l.paste(thumb, (x, y))
        dl.rectangle([x, y + th_l, x + tw_l, y + th_l + cap_h], fill=(30, 41, 59))
        dl.text((x + 10, y + th_l + 8), f"{item['index']:02d}  {item['floor']}  {item['cam']}  ({item['style']})", fill=(226, 232, 240))
    ov_land_path = album_dir / "overview_landscape.jpg"
    ov_l.save(ov_land_path, format="JPEG", quality=90, optimize=True)

    # Contact sheet: overview_portrait.jpg (3x3 grid)
    cols_p, rows_p = 3, 3
    tw_p, th_p = 600, 800
    ov_p = Image.new(
        "RGB",
        (pad + cols_p * (tw_p + pad), pad + 42 + rows_p * (th_p + cap_h + pad)),
        (15, 23, 42),
    )
    dp = ImageDraw.Draw(ov_p)
    dp.text((pad, 16), f"BABEL 20F ALBUM · 9 PORTRAIT DIPTYCHS (3:4 · 2400x3200) · {round_name}", fill=(241, 245, 249))
    for i, d in enumerate(diptych_manifest):
        r, c = divmod(i, cols_p)
        x = pad + c * (tw_p + pad)
        y = pad + 42 + r * (th_p + cap_h + pad)
        thumb = Image.open(album_dir / d["portraitPath"]).convert("RGB").resize((tw_p, th_p), Image.Resampling.LANCZOS)
        ov_p.paste(thumb, (x, y))
        dp.rectangle([x, y + th_p, x + tw_p, y + th_p + cap_h], fill=(30, 41, 59))
        dp.text((x + 10, y + th_p + 8), f"D{i + 1:02d}  {d['title']}  [{d['top']['floor']} + {d['bottom']['floor']}]", fill=(226, 232, 240))
    ov_port_path = album_dir / "overview_portrait.jpg"
    ov_p.save(ov_port_path, format="JPEG", quality=90, optimize=True)

    manifest = {
        "round": round_name,
        "url": base_url,
        "generatedAt": time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime()),
        "landscapeSize": [2400, 1600],
        "portraitSize": [2400, 3200],
        "overviewLandscape": "overview_landscape.jpg",
        "overviewPortrait": "overview_portrait.jpg",
        "landscape": landscape_manifest,
        "diptychs": diptych_manifest,
    }
    cameras_path = album_dir / "cameras.json"
    cameras_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    index_path = generate_album_html(album_dir, manifest, preview_url)
    print(f"[album] saved {cameras_path}, {ov_land_path}, {ov_port_path}, {index_path}")
    return manifest


def generate_progress_gallery(
    out_dir: Path,
    round_name: str,
    report: dict,
    compare_dir: Path,
    targets_dir: Path,
    gallery_path: Path,
    critic_scores: dict,
    preview_url: str = "http://localhost:5173",
) -> Path:
    """Generate GAFA + Appendix 09 Interactive Review Desk (offline, Refactoring UI)."""
    gallery_dir = gallery_path.parent
    gallery_dir.mkdir(parents=True, exist_ok=True)
    shots = report.get("shots", {}) if isinstance(report, dict) else {}
    transitions = report.get("transitionCheck", {}) if isinstance(report, dict) else {}
    compare_name = compare_dir.name if compare_dir.name else "before"
    preview_base = preview_url.rstrip("/")

    flicker_report = report.get("flickerCheck") or _load_json_safe(out_dir / "flicker_report.json")
    occlusion_report = report.get("occlusionCheck") or _load_json_safe(out_dir / "occlusion_report.json")

    fps_vals = []
    critic_vals = []
    open_p0 = 0
    ok_fps_count = 0
    total_console_errs = 0
    total_failed_urls = 0
    target_hits = 0

    rows_html = []
    for floor_num, act_num, act_label, title, art_style in FLOOR_META:
        shot_id = f"{floor_num}f_hero"
        floor_key = f"{floor_num}f"
        shot_info = shots.get(shot_id, {})
        fps = shot_info.get("fps")
        c_errs = len(shot_info.get("consoleErrors", [])) + len(shot_info.get("pageErrors", []))
        f_urls = len(shot_info.get("failedUrls", []))
        total_console_errs += c_errs
        total_failed_urls += f_urls
        if isinstance(fps, (int, float)):
            fps_vals.append(float(fps))
            if float(fps) >= 58.0:
                ok_fps_count += 1

        before_img = compare_dir / f"{shot_id}.png"
        latest_img = out_dir / f"{shot_id}.png"
        target_img = targets_dir / f"{shot_id}_target.png"
        has_target = target_img.exists()
        if has_target:
            target_hits += 1

        c_entry = (
            critic_scores.get(floor_key)
            or critic_scores.get(f"{floor_num}F")
            or critic_scores.get(shot_id)
            or {}
        )
        score_val = (
            c_entry.get("score")
            if isinstance(c_entry, dict)
            else (c_entry if isinstance(c_entry, (int, float)) else None)
        )
        p0_val = int(c_entry.get("p0", 0)) if isinstance(c_entry, dict) else 0
        open_p0 += p0_val
        notes = (c_entry.get("notes") or c_entry.get("note") or "") if isinstance(c_entry, dict) else ""
        if isinstance(score_val, (int, float)):
            critic_vals.append(float(score_val))

        fps_txt, fps_cls = _fps_badge(float(fps) if isinstance(fps, (int, float)) else None)
        score_txt, score_cls = _score_badge(float(score_val) if isinstance(score_val, (int, float)) else None)
        err_cls = "badge-ok" if (c_errs == 0 and f_urls == 0) else "badge-err"
        err_txt = "0 err" if (c_errs == 0 and f_urls == 0) else f"{c_errs} err / {f_urls} 404"
        accent = ACT_ACCENT.get(act_num, "#0F172A")
        is_issue = (
            p0_val > 0
            or (isinstance(fps, (int, float)) and float(fps) < 58.0)
            or c_errs > 0
            or f_urls > 0
            or (isinstance(score_val, (int, float)) and float(score_val) < 7.0)
        )

        before_uri = _rel_uri(before_img, gallery_dir) if before_img.exists() else ""
        latest_uri = _rel_uri(latest_img, gallery_dir) if latest_img.exists() else ""
        target_uri = _rel_uri(target_img, gallery_dir) if has_target else ""
        live_href = f"{preview_base}/?cam={shot_id}"

        if latest_uri or before_uri:
            primary_uri = latest_uri or before_uri
            has_split = bool(before_uri and latest_uri)
            before_layer = (
                f'<img class="layer layer-before" src="{html.escape(before_uri)}" alt="{floor_num:02d}F {html.escape(compare_name)}" loading="lazy" />'
                if has_split
                else ""
            )
            target_layer = (
                f'<img class="layer layer-target" src="{html.escape(target_uri)}" alt="{floor_num:02d}F Target" loading="lazy" />'
                if target_uri
                else ""
            )
            divider_html = (
                '<div class="split-line" role="slider" tabindex="0" aria-label="Compare split position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">'
                '<span class="split-grip" aria-hidden="true">↔</span></div>'
                if has_split
                else ""
            )
            left_tag = f'<span class="stage-tag tag-left">{html.escape(compare_name)}</span>' if has_split else ""
            right_tag = f'<span class="stage-tag tag-right">{html.escape(round_name)}</span>'
            target_badge = '<span class="stage-tag tag-target" hidden></span>' if has_target else ""
            stage_html = (
                f'<div class="compare-stage"'
                f' data-before="{html.escape(before_uri)}"'
                f' data-after="{html.escape(primary_uri)}"'
                f' data-target="{html.escape(target_uri)}"'
                f' data-split="50"'
                f' data-title="{floor_num:02d}F · {html.escape(title)}"'
                f' data-live="{html.escape(live_href)}"'
                f' style="--split:50%">'
                f'<img class="layer layer-after" src="{html.escape(primary_uri)}" alt="{floor_num:02d}F {html.escape(round_name)}" loading="lazy" />'
                f'{before_layer}'
                f'{target_layer}'
                f'{divider_html}'
                f'{left_tag}'
                f'{right_tag}'
                f'{target_badge}'
                f'<div class="loupe" aria-hidden="true"><div class="loupe-target"></div></div>'
                f'</div>'
            )
        else:
            stage_html = '<div class="img-empty"><span>Missing Renders</span></div>'

        target_thumb = ""
        if target_uri:
            target_thumb = (
                f'<button type="button" class="ref-thumb" data-src="{html.escape(target_uri)}"'
                f' data-title="{floor_num:02d}F · Target Plate" data-live="{html.escape(live_href)}">'
                f'<img src="{html.escape(target_uri)}" alt="{floor_num:02d}F Target" loading="lazy" />'
                f'<span>Target Plate</span>'
                f'</button>'
            )
        else:
            target_thumb = '<div class="ref-thumb ref-empty"><span>No Target Plate</span></div>'

        p0_badge = f'<span class="badge badge-err">P0: {p0_val}</span>' if p0_val > 0 else ""
        notes_html = f'<div class="critic-note">{html.escape(str(notes))}</div>' if notes else ""
        expand_btn = (
            f'<button type="button" class="chip-btn expand-btn"'
            f' data-open-compare="{floor_num}"'
            f' title="Fullscreen split viewer">Expand</button>'
            if (latest_uri or before_uri)
            else ""
        )

        rows_html.append(
            f'<article class="floor-card" id="floor-{floor_num}" data-act="{act_num}" data-issue="{str(is_issue).lower()}" style="--act-accent:{accent}">'
            f'<header class="card-head">'
            f'<div class="head-left">'
            f'<span class="floor-num">{floor_num:02d}F</span>'
            f'<div class="floor-meta">'
            f'<h3>{html.escape(title)}</h3>'
            f'<div class="sub-line">{html.escape(act_label)} · <code>{html.escape(art_style)}</code></div>'
            f'</div>'
            f'</div>'
            f'<div class="head-right">'
            f'<div class="badges">'
            f'<span class="badge {fps_cls}">{fps_txt}</span>'
            f'<span class="badge {err_cls}">{err_txt}</span>'
            + (f'<span class="badge {score_cls}">Critic {score_txt}</span>' if score_val is not None else "")
            + p0_badge
            + f'</div>'
            f'<div class="actions">'
            f'{expand_btn}'
            f'<a class="chip-btn chip-link" href="{html.escape(live_href)}" target="_blank" rel="noopener">Live ↗</a>'
            f'</div>'
            f'</div>'
            f'</header>'
            f'<div class="desk-grid">'
            f'{stage_html}'
            f'<div class="ref-col">{target_thumb}{notes_html}</div>'
            f'</div>'
            f'</article>'
        )

    # Extra appendix: 7F closeup, low grounding, transitions, portals, HUD/Mobile/XR, flicker/occlusion visual diffs
    extra_tiles = []
    for label, img_p in (
        ("7F Closeup · Latest", out_dir / "7f_closeup.png"),
        ("7F Closeup · Target", targets_dir / "7f_closeup_target.png"),
    ):
        if img_p.exists():
            uri = html.escape(_rel_uri(img_p, gallery_dir))
            extra_tiles.append(
                f'<button type="button" class="mini-tile" data-src="{uri}" data-title="{html.escape(label)}" data-live="{preview_base}/?cam=7f_closeup">'
                f'<img src="{uri}" alt="{html.escape(label)}" loading="lazy" />'
                f'<span>{html.escape(label)}</span></button>'
            )

    for occ_p in sorted(out_dir.glob("occlusion_*_delta.png")):
        uri = html.escape(_rel_uri(occ_p, gallery_dir))
        extra_tiles.append(
            f'<button type="button" class="mini-tile" data-src="{uri}" data-title="{html.escape(occ_p.stem)}">'
            f'<img src="{uri}" alt="{html.escape(occ_p.stem)}" loading="lazy" />'
            f'<span>{html.escape(occ_p.stem)}</span></button>'
        )

    for tid in TRANSITION_PRESETS:
        tp = out_dir / f"{tid}.png"
        if tp.exists():
            tinfo = transitions.get(tid, {})
            tfps = tinfo.get("fps")
            ft, _ = _fps_badge(float(tfps) if isinstance(tfps, (int, float)) else None)
            uri = html.escape(_rel_uri(tp, gallery_dir))
            extra_tiles.append(
                f'<button type="button" class="mini-tile" data-src="{uri}" data-title="{html.escape(tid)} ({ft})" data-live="{preview_base}/?cam={html.escape(tid)}">'
                f'<img src="{uri}" alt="{html.escape(tid)}" loading="lazy" />'
                f'<span>{html.escape(tid)} · {ft}</span></button>'
            )

    for fname, flabel in (
        ("hud_default.png", "Desktop HUD"),
        ("mobile_390x844.png", "Mobile 390×844"),
        ("xr_check.png", "WebXR Desktop State"),
    ):
        fp = out_dir / fname
        if fp.exists():
            uri = html.escape(_rel_uri(fp, gallery_dir))
            extra_tiles.append(
                f'<button type="button" class="mini-tile" data-src="{uri}" data-title="{html.escape(flabel)}">'
                f'<img src="{uri}" alt="{html.escape(flabel)}" loading="lazy" />'
                f'<span>{html.escape(flabel)}</span></button>'
            )

    avg_fps = sum(fps_vals) / len(fps_vals) if fps_vals else None
    avg_fps_str = f"{avg_fps:.1f}" if avg_fps is not None else "—"
    fps_kpi_cls = "kpi-ok" if (avg_fps is not None and avg_fps >= 58.0) else ("kpi-warn" if (avg_fps is not None and avg_fps >= 50.0) else "kpi-neutral")

    mean_critic = sum(critic_vals) / len(critic_vals) if critic_vals else None
    mean_critic_str = f"{mean_critic:.2f}" if mean_critic is not None else "—"
    critic_kpi_cls = "kpi-ok" if (mean_critic is not None and mean_critic >= 8.0) else ("kpi-warn" if (mean_critic is not None and mean_critic >= 7.0) else "kpi-neutral")

    p0_kpi_cls = "kpi-ok" if open_p0 == 0 else "kpi-err"
    health_cls = "kpi-ok" if (total_console_errs == 0 and total_failed_urls == 0) else "kpi-err"

    flicker_str = "—"
    flicker_kpi_cls = "kpi-neutral"
    if flicker_report and isinstance(flicker_report.get("summary"), dict):
        fl_live = flicker_report["summary"].get("avgLiveAdjDiffPct")
        if isinstance(fl_live, (int, float)):
            flicker_str = f"{fl_live:.2f}%"
            flicker_kpi_cls = "kpi-ok" if fl_live <= 1.0 else ("kpi-warn" if fl_live <= 2.5 else "kpi-err")

    generated_at = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())

    # Checks strip
    status_items = []
    if "hudCheck" in report:
        hc = report["hudCheck"]
        ok = hc.get("hudVisibleInDefault") and not hc.get("debugPanelVisibleInDefault") and hc.get("debugPanelVisibleInDebug") and hc.get("cleanModeOverlayCount", 1) == 0
        status_items.append(("HUD / Debug / Clean", "PASS" if ok else "CHECK", "badge-ok" if ok else "badge-warn"))
    if "mobileCheck" in report:
        mc = report["mobileCheck"]
        ok = mc.get("scrubberVisible") and not mc.get("headerOverflow")
        status_items.append(("Mobile 390×844", "PASS" if ok else "CHECK", "badge-ok" if ok else "badge-warn"))
    if "xrCheck" in report:
        xc = report["xrCheck"]
        ok = xc.get("vrButtonVisible") and xc.get("gracefulFallback") and len(xc.get("consoleErrors", [])) == 0
        status_items.append(("WebXR Fallback", "PASS" if ok else "CHECK", "badge-ok" if ok else "badge-err"))
    if flicker_report and isinstance(flicker_report.get("summary"), dict):
        fs = flicker_report["summary"]
        f_ok = bool(fs.get("pass"))
        status_items.append((f"Flicker (frozen {fs.get('avgFrozenDiffPct', 0):.2f}% / live {fs.get('avgLiveAdjDiffPct', 0):.2f}%)", "PASS" if f_ok else "CHECK", "badge-ok" if f_ok else "badge-warn"))
    if occlusion_report and isinstance(occlusion_report.get("summary"), dict):
        os_sum = occlusion_report["summary"]
        o_ok = bool(os_sum.get("pass"))
        status_items.append((f"N8AO Halo (bgG {os_sum.get('maxBgMeanGreenDelta', 0):.2f} / fgG {os_sum.get('avgFgMeanGreenDelta', 0):.2f})", "PASS" if o_ok else "CHECK", "badge-ok" if o_ok else "badge-warn"))

    checks_bar = ""
    if status_items:
        pills = "".join(
            f'<div class="check-item"><span class="check-lbl">{html.escape(k)}</span><span class="badge {cls}">{v}</span></div>'
            for k, v, cls in status_items
        )
        checks_bar = f'<section class="checks-strip">{pills}</section>'

    appendix_html = ""
    if extra_tiles:
        appendix_html = (
            '<section class="appendix">'
            '<h2>Transitions, Portals &amp; Diagnostics</h2>'
            f'<div class="mini-grid">{"".join(extra_tiles)}</div>'
            '</section>'
        )

    doc = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>BABEL 20F Review Desk · {html.escape(round_name)}</title>
<style>
  :root {{
    --bg: #F1F5F9;
    --surface: #FFFFFF;
    --ink-1: #0F172A;
    --ink-2: #475569;
    --ink-3: #64748B;
    --accent: #DC2626;
    --shadow: 0 4px 12px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04);
    --target-opacity: 0;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    background: var(--bg);
    color: var(--ink-1);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }}
  .wrap {{ max-width: 1520px; margin: 0 auto; padding: 24px 24px 64px; }}
  .hero {{
    background: var(--surface);
    border-top: 4px solid var(--accent);
    border-radius: 12px;
    box-shadow: var(--shadow);
    padding: 20px 24px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
  }}
  .eyebrow {{
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #991B1B;
  }}
  h1 {{ margin: 4px 0 0; font-size: 23px; font-weight: 700; letter-spacing: -0.02em; }}
  .meta-line {{ margin-top: 4px; font-size: 12px; color: var(--ink-3); }}
  .meta-line code {{ font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11px; color: var(--ink-2); }}
  .kpis {{
    display: grid;
    grid-template-columns: repeat(6, minmax(98px, 1fr));
    gap: 10px;
  }}
  .kpi {{
    background: #F8FAFC;
    border-radius: 8px;
    padding: 10px 12px;
    text-align: right;
  }}
  .kpi-neutral {{ background: #F8FAFC; color: var(--ink-1); }}
  .kpi-ok {{ background: #ECFDF5; color: #065F46; }}
  .kpi-warn {{ background: #FFFBEB; color: #92400E; }}
  .kpi-err {{ background: #FEF2F2; color: #991B1B; }}
  .kpi-lbl {{
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    opacity: 0.85;
  }}
  .kpi-val {{ font-size: 19px; font-weight: 700; margin-top: 2px; }}
  .checks-strip {{ margin-top: 12px; display: flex; flex-wrap: wrap; gap: 8px; }}
  .check-item {{
    background: var(--surface);
    border-radius: 8px;
    padding: 7px 12px;
    box-shadow: var(--shadow);
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
  }}
  .check-lbl {{ font-weight: 600; color: var(--ink-2); }}
  .desk-toolbar {{
    position: sticky;
    top: 10px;
    z-index: 20;
    margin-top: 16px;
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: blur(8px);
    border-radius: 10px;
    box-shadow: 0 6px 18px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.04);
    padding: 10px 14px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }}
  .filters {{ display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }}
  .filter-btn {{
    border: 0;
    border-radius: 7px;
    padding: 6px 11px;
    font-size: 12px;
    font-weight: 600;
    background: #F1F5F9;
    color: var(--ink-2);
    cursor: pointer;
    transition: background 0.14s, color 0.14s;
  }}
  .filter-btn.active {{ background: var(--ink-1); color: #FFFFFF; }}
  .tool-controls {{ display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }}
  .slider-ctrl {{
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink-2);
    background: #F8FAFC;
    padding: 5px 10px;
    border-radius: 8px;
  }}
  .slider-ctrl input[type="range"] {{
    width: 112px;
    accent-color: var(--accent);
    cursor: pointer;
  }}
  .slider-val {{ min-width: 34px; text-align: right; color: var(--ink-1); font-weight: 700; }}
  .toggle-btn {{
    border: 0;
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 700;
    background: #F1F5F9;
    color: var(--ink-2);
    cursor: pointer;
  }}
  .toggle-btn.active {{ background: #1D4ED8; color: #FFFFFF; }}
  .kbd-pill {{
    font-size: 11px;
    font-weight: 600;
    color: var(--ink-3);
    background: #F8FAFC;
    padding: 5px 9px;
    border-radius: 6px;
  }}
  .kbd-pill kbd {{
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 10.5px;
    font-weight: 700;
    color: var(--ink-1);
    background: #E2E8F0;
    padding: 1px 5px;
    border-radius: 4px;
    margin-right: 4px;
  }}
  .hold-banner {{
    position: fixed;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    z-index: 60;
    background: #0F172A;
    color: #FFFFFF;
    font-size: 12px;
    font-weight: 700;
    padding: 7px 14px;
    border-radius: 999px;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.35);
    pointer-events: none;
  }}
  .floor-list {{ margin-top: 16px; display: flex; flex-direction: column; gap: 16px; }}
  .floor-card {{
    background: var(--surface);
    border-left: 4px solid var(--act-accent, #0F172A);
    border-radius: 10px;
    box-shadow: var(--shadow);
    padding: 14px 16px 16px;
  }}
  .card-head {{
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
  }}
  .head-left {{ display: flex; align-items: center; gap: 12px; }}
  .head-right {{ display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }}
  .floor-num {{
    font-size: 14px;
    font-weight: 800;
    color: var(--act-accent, #0F172A);
    background: #F1F5F9;
    padding: 5px 9px;
    border-radius: 6px;
  }}
  .floor-meta h3 {{ margin: 0; font-size: 14px; font-weight: 700; color: var(--ink-1); }}
  .sub-line {{ font-size: 11px; color: var(--ink-3); margin-top: 2px; }}
  .sub-line code {{ font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10.5px; color: var(--ink-2); }}
  .badges {{ display: flex; flex-wrap: wrap; gap: 6px; }}
  .badge {{
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    padding: 3px 9px;
    font-size: 11px;
    font-weight: 700;
  }}
  .badge-ok {{ background: #ECFDF5; color: #065F46; }}
  .badge-warn {{ background: #FFFBEB; color: #92400E; }}
  .badge-err {{ background: #FEF2F2; color: #991B1B; }}
  .badge-muted {{ background: #F1F5F9; color: #475569; }}
  .actions {{ display: inline-flex; gap: 6px; }}
  .chip-btn {{
    border: 0;
    border-radius: 6px;
    padding: 4px 10px;
    font-size: 11px;
    font-weight: 700;
    background: #F1F5F9;
    color: var(--ink-1);
    text-decoration: none;
    cursor: pointer;
  }}
  .chip-link {{ background: #EFF6FF; color: #1D4ED8; }}
  .desk-grid {{
    display: grid;
    grid-template-columns: minmax(0, 1.72fr) minmax(0, 1fr);
    gap: 14px;
    align-items: start;
  }}
  .ref-col {{
    display: flex;
    flex-direction: column;
    gap: 10px;
  }}
  .compare-stage {{
    position: relative;
    aspect-ratio: 16 / 10;
    background: #0F172A;
    border-radius: 8px;
    overflow: hidden;
    user-select: none;
    touch-action: none;
    cursor: ew-resize;
  }}
  .compare-stage .layer {{
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    pointer-events: none;
  }}
  .compare-stage .layer-before {{
    clip-path: inset(0 calc(100% - var(--split, 50%)) 0 0);
  }}
  .compare-stage .layer-target {{
    opacity: var(--target-opacity, 0);
    transition: opacity 0.08s linear;
  }}
  .compare-stage.holding-before .layer-before {{
    clip-path: inset(0 0 0 0) !important;
  }}
  .compare-stage.holding-before .split-line {{
    opacity: 0;
  }}
  .split-line {{
    position: absolute;
    top: 0;
    bottom: 0;
    left: var(--split, 50%);
    width: 2px;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.45);
    transform: translateX(-1px);
    z-index: 6;
    outline: none;
  }}
  .split-grip {{
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 28px;
    height: 28px;
    border-radius: 999px;
    background: #0F172A;
    color: #FFFFFF;
    font-size: 12px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.4);
  }}
  .stage-tag {{
    position: absolute;
    top: 8px;
    z-index: 5;
    background: rgba(15, 23, 42, 0.78);
    color: #F8FAFC;
    font-size: 10.5px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 5px;
    pointer-events: none;
  }}
  .tag-left {{ left: 8px; }}
  .tag-right {{ right: 8px; }}
  .tag-target {{ left: 50%; transform: translateX(-50%); background: rgba(153, 27, 27, 0.9); }}
  .loupe {{
    position: absolute;
    width: 176px;
    height: 176px;
    border-radius: 999px;
    box-shadow: 0 0 0 2px #FFFFFF, 0 10px 26px rgba(15, 23, 42, 0.45);
    pointer-events: none;
    z-index: 10;
    display: none;
    overflow: hidden;
    background-repeat: no-repeat;
    transform: translate(-50%, -50%);
  }}
  .loupe-target {{
    position: absolute;
    inset: 0;
    background-repeat: no-repeat;
    opacity: var(--target-opacity, 0);
  }}
  .ref-thumb {{
    border: 0;
    padding: 0;
    background: #0F172A;
    border-radius: 8px;
    overflow: hidden;
    position: relative;
    cursor: zoom-in;
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
  }}
  .ref-thumb img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .ref-thumb span {{
    position: absolute;
    left: 8px;
    bottom: 8px;
    background: rgba(15, 23, 42, 0.8);
    color: #F8FAFC;
    font-size: 10.5px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 5px;
  }}
  .ref-empty {{
    background: #F1F5F9;
    cursor: default;
    display: flex;
    align-items: center;
    justify-content: center;
  }}
  .ref-empty span {{
    position: static;
    background: transparent;
    color: var(--ink-3);
  }}
  .img-empty {{
    aspect-ratio: 16 / 10;
    border-radius: 8px;
    background: #F1F5F9;
    color: var(--ink-3);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 600;
  }}
  .critic-note {{
    margin-top: 0;
    padding: 10px 12px;
    background: #F8FAFC;
    border-radius: 8px;
    font-size: 12px;
    color: var(--ink-2);
    line-height: 1.5;
  }}
  .appendix {{ margin-top: 28px; }}
  .appendix h2 {{ font-size: 16px; margin: 0 0 12px; color: var(--ink-1); }}
  .mini-grid {{
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 12px;
  }}
  .mini-tile {{
    border: 0;
    padding: 0;
    background: var(--surface);
    border-radius: 8px;
    overflow: hidden;
    box-shadow: var(--shadow);
    cursor: zoom-in;
    text-align: left;
  }}
  .mini-tile img {{ width: 100%; aspect-ratio: 16 / 9; object-fit: cover; display: block; background: #0F172A; }}
  .mini-tile span {{ display: block; padding: 7px 10px; font-size: 11px; font-weight: 600; color: var(--ink-2); }}
  dialog.lightbox {{
    border: 0;
    padding: 0;
    background: transparent;
    max-width: 96vw;
    max-height: 95vh;
  }}
  dialog.lightbox::backdrop {{ background: rgba(15, 23, 42, 0.88); }}
  .lb-box {{
    background: #0F172A;
    border-radius: 10px;
    overflow: hidden;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.52);
    width: min(1360px, 94vw);
  }}
  .lb-bar {{
    padding: 10px 14px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    color: #F8FAFC;
    font-size: 13px;
    font-weight: 700;
  }}
  .lb-controls {{ display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }}
  .lb-slider {{ display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: #E2E8F0; }}
  .lb-slider input {{ width: 110px; accent-color: #EF4444; }}
  .lb-btn {{
    border: 0;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.14);
    color: #FFFFFF;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
  }}
  .lb-stage-wrap {{
    display: flex;
    align-items: center;
    justify-content: center;
    background: #020617;
    padding: 8px;
  }}
  .lb-single {{ max-width: 92vw; max-height: 82vh; display: block; }}
  .lb-compare {{
    width: min(1280px, 91vw);
    max-height: 82vh;
    aspect-ratio: 16 / 10;
  }}
  @media (max-width: 1120px) {{
    .kpis {{ grid-template-columns: repeat(3, 1fr); width: 100%; }}
  }}
  @media (max-width: 900px) {{
    .desk-grid {{ grid-template-columns: 1fr; }}
    .ref-thumb {{ aspect-ratio: 16 / 9; }}
  }}
</style>
</head>
<body>
<div class="wrap">
  <section class="hero">
    <div>
      <div class="eyebrow">BABEL 20F Review Desk</div>
      <h1>{html.escape(compare_name)} ↔ {html.escape(round_name)}</h1>
      <div class="meta-line">Generated {generated_at} · Latest <code>{html.escape(_rel_uri(out_dir, gallery_dir))}</code></div>
    </div>
    <div class="kpis">
      <div class="kpi {fps_kpi_cls}">
        <div class="kpi-lbl">Avg FPS</div>
        <div class="kpi-val">{avg_fps_str}</div>
      </div>
      <div class="kpi {critic_kpi_cls}">
        <div class="kpi-lbl">Mean Critic</div>
        <div class="kpi-val">{mean_critic_str}</div>
      </div>
      <div class="kpi {p0_kpi_cls}">
        <div class="kpi-lbl">Open P0</div>
        <div class="kpi-val">{open_p0}</div>
      </div>
      <div class="kpi {flicker_kpi_cls}">
        <div class="kpi-lbl">Flicker</div>
        <div class="kpi-val">{flicker_str}</div>
      </div>
      <div class="kpi {health_cls}">
        <div class="kpi-lbl">Err / 404</div>
        <div class="kpi-val">{total_console_errs}/{total_failed_urls}</div>
      </div>
      <div class="kpi kpi-neutral">
        <div class="kpi-lbl">Targets</div>
        <div class="kpi-val">{target_hits}/20</div>
      </div>
    </div>
  </section>

  {checks_bar}

  <nav class="desk-toolbar" aria-label="Review desk controls">
    <div class="filters">
      <button type="button" class="filter-btn active" data-filter="all">All 20F</button>
      <button type="button" class="filter-btn" data-filter="act-1">Act I</button>
      <button type="button" class="filter-btn" data-filter="act-2">Act II</button>
      <button type="button" class="filter-btn" data-filter="act-3">Act III</button>
      <button type="button" class="filter-btn" data-filter="act-4">Act IV</button>
      <button type="button" class="filter-btn" data-filter="act-5">Act V</button>
      <button type="button" class="filter-btn" data-filter="issues">Issues</button>
    </div>
    <div class="tool-controls">
      <label class="slider-ctrl" title="Overlay 20F target plate over render">
        <span>Target Overlay</span>
        <input type="range" id="target-opacity-slider" min="0" max="100" value="0" />
        <span class="slider-val" id="target-opacity-val">0%</span>
      </label>
      <button type="button" class="toggle-btn" id="loupe-toggle" aria-pressed="false">2× Loupe</button>
      <span class="kbd-pill"><kbd>Space</kbd>Hold {html.escape(compare_name)}</span>
    </div>
  </nav>

  <main class="floor-list">
    {"".join(rows_html)}
  </main>

  {appendix_html}
</div>

<div class="hold-banner" id="hold-banner" hidden>Holding: {html.escape(compare_name)}</div>

<dialog class="lightbox" id="lb">
  <div class="lb-box">
    <div class="lb-bar">
      <span id="lb-title"></span>
      <div class="lb-controls">
        <label class="lb-slider" id="lb-split-wrap" hidden>
          <span>Split</span>
          <input type="range" id="lb-split-slider" min="0" max="100" value="50" />
        </label>
        <label class="lb-slider" id="lb-target-wrap" hidden>
          <span>Target</span>
          <input type="range" id="lb-target-slider" min="0" max="100" value="0" />
        </label>
        <a class="lb-btn" id="lb-live" href="#" target="_blank" rel="noopener" hidden>Live ↗</a>
        <button type="button" class="lb-btn" id="lb-close">Close</button>
      </div>
    </div>
    <div class="lb-stage-wrap">
      <img class="lb-single" id="lb-img" alt="" />
      <div class="compare-stage lb-compare" id="lb-compare" hidden>
        <img class="layer layer-after" id="lb-after" alt="" />
        <img class="layer layer-before" id="lb-before" alt="" />
        <img class="layer layer-target" id="lb-target" alt="" />
        <div class="split-line" role="slider" tabindex="0" aria-label="Lightbox split position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span class="split-grip" aria-hidden="true">↔</span></div>
        <span class="stage-tag tag-left">{html.escape(compare_name)}</span>
        <span class="stage-tag tag-right">{html.escape(round_name)}</span>
      </div>
    </div>
  </div>
</dialog>

<script>
  const filterBtns = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('.floor-card');
  filterBtns.forEach((btn) => {{
    btn.addEventListener('click', () => {{
      filterBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const f = btn.dataset.filter;
      cards.forEach((c) => {{
        const show =
          f === 'all' ||
          (f === 'issues' && c.dataset.issue === 'true') ||
          f === 'act-' + c.dataset.act;
        c.style.display = show ? '' : 'none';
      }});
    }});
  }});

  // Target Plate Opacity Overlay (0-100%)
  const targetSlider = document.getElementById('target-opacity-slider');
  const targetVal = document.getElementById('target-opacity-val');
  const lbTargetSlider = document.getElementById('lb-target-slider');
  function applyTargetOpacity(pct) {{
    const v = Math.max(0, Math.min(100, Number(pct)));
    document.documentElement.style.setProperty('--target-opacity', String(v / 100));
    targetVal.textContent = v + '%';
    if (targetSlider.value !== String(v)) targetSlider.value = String(v);
    if (lbTargetSlider.value !== String(v)) lbTargetSlider.value = String(v);
    document.querySelectorAll('.tag-target').forEach((tag) => {{
      tag.hidden = v === 0;
      tag.textContent = 'Target ' + v + '%';
    }});
  }}
  targetSlider.addEventListener('input', (e) => applyTargetOpacity(e.target.value));
  lbTargetSlider.addEventListener('input', (e) => applyTargetOpacity(e.target.value));

  // 2x Loupe Toggle
  let loupeEnabled = false;
  const loupeBtn = document.getElementById('loupe-toggle');
  loupeBtn.addEventListener('click', () => {{
    loupeEnabled = !loupeEnabled;
    loupeBtn.classList.toggle('active', loupeEnabled);
    loupeBtn.setAttribute('aria-pressed', String(loupeEnabled));
    if (!loupeEnabled) {{
      document.querySelectorAll('.loupe').forEach((el) => {{ el.style.display = 'none'; }});
    }}
  }});

  // Draggable split-line stages + 2x loupe tracking
  let hoveredStage = null;
  function setSplit(stage, pct) {{
    const clamped = Math.max(0, Math.min(100, pct));
    stage.dataset.split = String(clamped);
    stage.style.setProperty('--split', clamped + '%');
    const line = stage.querySelector('.split-line');
    if (line) line.setAttribute('aria-valuenow', String(Math.round(clamped)));
  }}

  function wireStage(stage, onSplitChange) {{
    let dragging = false;
    const updateFromEvent = (e) => {{
      const rect = stage.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplit(stage, pct);
      if (onSplitChange) onSplitChange(Math.max(0, Math.min(100, pct)));
    }};
    stage.addEventListener('pointerenter', () => {{ hoveredStage = stage; }});
    stage.addEventListener('pointerleave', () => {{
      if (hoveredStage === stage) hoveredStage = null;
      const loupe = stage.querySelector('.loupe');
      if (loupe) loupe.style.display = 'none';
    }});
    stage.addEventListener('pointerdown', (e) => {{
      if (!stage.dataset.before) return;
      dragging = true;
      stage.setPointerCapture(e.pointerId);
      updateFromEvent(e);
    }});
    stage.addEventListener('pointermove', (e) => {{
      if (dragging) updateFromEvent(e);
      const loupe = stage.querySelector('.loupe');
      if (!loupe || !loupeEnabled) return;
      const rect = stage.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const rx = Math.max(0, Math.min(1, x / Math.max(1, rect.width)));
      const ry = Math.max(0, Math.min(1, y / Math.max(1, rect.height)));
      const splitPct = Number(stage.dataset.split || 50) / 100;
      const useBefore = stage.classList.contains('holding-before') || (stage.dataset.before && rx < splitPct);
      const src = useBefore ? stage.dataset.before : stage.dataset.after;
      loupe.style.display = 'block';
      loupe.style.left = x + 'px';
      loupe.style.top = y + 'px';
      loupe.style.backgroundImage = `url("${{src}}")`;
      loupe.style.backgroundSize = `${{rect.width * 2}}px ${{rect.height * 2}}px`;
      loupe.style.backgroundPosition = `${{-x * 2 + 88}}px ${{-y * 2 + 88}}px`;
      const lt = loupe.querySelector('.loupe-target');
      if (lt) {{
        if (stage.dataset.target) {{
          lt.style.backgroundImage = `url("${{stage.dataset.target}}")`;
          lt.style.backgroundSize = `${{rect.width * 2}}px ${{rect.height * 2}}px`;
          lt.style.backgroundPosition = `${{-x * 2 + 88}}px ${{-y * 2 + 88}}px`;
        }} else {{
          lt.style.backgroundImage = 'none';
        }}
      }}
    }});
    stage.addEventListener('pointerup', (e) => {{
      if (dragging) {{
        dragging = false;
        try {{ stage.releasePointerCapture(e.pointerId); }} catch (_) {{}}
      }}
    }});
    stage.addEventListener('dblclick', () => {{
      if (!stage.dataset.before) return;
      setSplit(stage, 50);
      if (onSplitChange) onSplitChange(50);
    }});
    const line = stage.querySelector('.split-line');
    if (line) {{
      line.addEventListener('keydown', (e) => {{
        const cur = Number(stage.dataset.split || 50);
        if (e.key === 'ArrowLeft') {{ setSplit(stage, cur - 4); e.preventDefault(); }}
        if (e.key === 'ArrowRight') {{ setSplit(stage, cur + 4); e.preventDefault(); }}
      }});
    }}
  }}

  document.querySelectorAll('.floor-card .compare-stage').forEach((s) => wireStage(s));

  // Hold Spacebar instant Before toggle
  const holdBanner = document.getElementById('hold-banner');
  let spaceHeld = false;
  function setHoldState(on) {{
    spaceHeld = on;
    holdBanner.hidden = !on;
    const lbOpen = document.getElementById('lb').open;
    const lbComp = document.getElementById('lb-compare');
    if (lbOpen && !lbComp.hidden) {{
      lbComp.classList.toggle('holding-before', on);
      return;
    }}
    if (hoveredStage && hoveredStage.dataset.before) {{
      hoveredStage.classList.toggle('holding-before', on);
    }} else {{
      document.querySelectorAll('.floor-card .compare-stage').forEach((s) => {{
        if (s.dataset.before) s.classList.toggle('holding-before', on);
      }});
    }}
  }}
  window.addEventListener('keydown', (e) => {{
    if (e.code !== 'Space') return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
    e.preventDefault();
    if (!spaceHeld) setHoldState(true);
  }});
  window.addEventListener('keyup', (e) => {{
    if (e.code === 'Space' && spaceHeld) {{
      e.preventDefault();
      setHoldState(false);
    }}
  }});
  window.addEventListener('blur', () => {{ if (spaceHeld) setHoldState(false); }});

  // Lightbox (single image & interactive split comparator)
  const lb = document.getElementById('lb');
  const lbImg = document.getElementById('lb-img');
  const lbCompare = document.getElementById('lb-compare');
  const lbAfter = document.getElementById('lb-after');
  const lbBefore = document.getElementById('lb-before');
  const lbTarget = document.getElementById('lb-target');
  const lbTitle = document.getElementById('lb-title');
  const lbSplitWrap = document.getElementById('lb-split-wrap');
  const lbSplitSlider = document.getElementById('lb-split-slider');
  const lbTargetWrap = document.getElementById('lb-target-wrap');
  const lbLive = document.getElementById('lb-live');

  wireStage(lbCompare, (pct) => {{ lbSplitSlider.value = String(Math.round(pct)); }});
  lbSplitSlider.addEventListener('input', (e) => setSplit(lbCompare, Number(e.target.value)));

  document.querySelectorAll('[data-src]').forEach((el) => {{
    el.addEventListener('click', () => {{
      lbCompare.hidden = true;
      lbSplitWrap.hidden = true;
      lbTargetWrap.hidden = true;
      lbImg.hidden = false;
      lbImg.src = el.dataset.src;
      lbTitle.textContent = el.dataset.title || '';
      if (el.dataset.live) {{
        lbLive.href = el.dataset.live;
        lbLive.hidden = false;
      }} else {{
        lbLive.hidden = true;
      }}
      lb.showModal();
    }});
  }});

  document.querySelectorAll('[data-open-compare]').forEach((btn) => {{
    btn.addEventListener('click', () => {{
      const card = document.getElementById('floor-' + btn.dataset.openCompare);
      if (!card) return;
      const stage = card.querySelector('.compare-stage');
      if (!stage) return;
      lbImg.hidden = true;
      lbCompare.hidden = false;
      lbCompare.dataset.before = stage.dataset.before || '';
      lbCompare.dataset.after = stage.dataset.after || '';
      lbCompare.dataset.target = stage.dataset.target || '';
      lbAfter.src = stage.dataset.after || '';
      if (stage.dataset.before) {{
        lbBefore.src = stage.dataset.before;
        lbBefore.hidden = false;
        lbSplitWrap.hidden = false;
      }} else {{
        lbBefore.hidden = true;
        lbSplitWrap.hidden = true;
      }}
      if (stage.dataset.target) {{
        lbTarget.src = stage.dataset.target;
        lbTarget.hidden = false;
        lbTargetWrap.hidden = false;
      }} else {{
        lbTarget.hidden = true;
        lbTargetWrap.hidden = true;
      }}
      const splitNow = Number(stage.dataset.split || 50);
      setSplit(lbCompare, splitNow);
      lbSplitSlider.value = String(Math.round(splitNow));
      lbTitle.textContent = stage.dataset.title || '';
      if (stage.dataset.live) {{
        lbLive.href = stage.dataset.live;
        lbLive.hidden = false;
      }} else {{
        lbLive.hidden = true;
      }}
      lb.showModal();
    }});
  }});

  document.getElementById('lb-close').addEventListener('click', () => lb.close());
  lb.addEventListener('click', (e) => {{ if (e.target === lb) lb.close(); }});
</script>
</body>
</html>
"""
    gallery_path.write_text(doc, encoding="utf-8")
    return gallery_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Capture WebGL screenshots & run QA/Album pipelines for BABEL 20F")
    parser.add_argument("--url", default="http://localhost:5173", help="Base server URL for capture")
    parser.add_argument("--preview-url", default="", help="Optional live preview base URL for ?cam= links (defaults to --url)")
    parser.add_argument("--round", default="round1", help="Round identifier")
    parser.add_argument("--out", default="design/rounds/round1", help="Output directory")
    parser.add_argument("--presets", default=None, help="Comma-separated camera presets")
    parser.add_argument("--hud-check", action="store_true", help="Capture default HUD view and check ?clean=1 and ?debug=1")
    parser.add_argument("--mobile-check", action="store_true", help="Capture mobile 390x844 view and check responsive controls")
    parser.add_argument("--transition-check", action="store_true", help="Capture mid/late samples across all 5 acts plus portal_1..4 before/after")
    parser.add_argument("--xr-check", action="store_true", help="Verify WebXR desktop trigger, graceful fallback notice, and zero console errors")
    parser.add_argument("--audit-crops", action="store_true", help="Capture 1920x1080 frames for 10F/12F/7F/17F and generate 5 magnified art-director audit crops")
    parser.add_argument("--compare-before", default="", help="Optional BEFORE directory to stitch side-by-side BEFORE|AFTER comparison strips for audit crops")
    parser.add_argument("--flicker-check", action="store_true", help="GAFA temporal stability check (frozen + live + micro-shift) -> flicker_report.json")
    parser.add_argument("--flicker-presets", default=",".join(FLICKER_DEFAULT_PRESETS), help="Comma-separated presets for --flicker-check")
    parser.add_argument("--occlusion-check", action="store_true", help="GAFA AO halo bleed check (N8AO ON vs ?n8ao=0) -> occlusion_report.json")
    parser.add_argument("--occlusion-presets", default=",".join(OCCLUSION_DEFAULT_PRESETS), help="Comma-separated presets for --occlusion-check")
    parser.add_argument("--album", action="store_true", help="Stage 5 Photo Album export: 18 2:3 landscape + 9 3:4 diptychs + contact sheets + index.html")
    parser.add_argument("--album-out", default="design/album", help="Output directory for --album")
    parser.add_argument("--update-gallery", action="store_true", help="Generate design/progress.html interactive Review Desk")
    parser.add_argument("--compare-round", default="", help="Comparison round dir or name for progress.html split view (default design/rounds/v7_r2)")
    parser.add_argument("--baseline-dir", default="", help="Legacy alias for --compare-round")
    parser.add_argument("--targets-dir", default="design/target_plates/20f", help="20F target plates dir for gallery")
    parser.add_argument("--gallery-out", default="design/progress.html", help="Output path for generated progress gallery HTML")
    parser.add_argument("--critic-json", default="", help="Optional Critic score JSON path for gallery badges/notes")
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    report_path = out_dir / "capture_report.json"
    preview_url = args.preview_url.strip() or args.url

    has_capture_flags = any(
        [
            args.presets is not None,
            args.hud_check,
            args.mobile_check,
            args.transition_check,
            args.xr_check,
            args.audit_crops,
            args.flicker_check,
            args.occlusion_check,
            args.album,
        ]
    )
    gallery_only = args.update_gallery and not has_capture_flags

    if gallery_only and report_path.exists():
        report = _load_json_safe(report_path) or {"round": args.round, "url": args.url, "shots": {}}
    else:
        report = {
            "round": args.round,
            "url": args.url,
            "shots": {},
        }

    if args.presets is not None:
        presets = [p.strip() for p in args.presets.split(",") if p.strip()]
    elif (
        args.audit_crops
        or args.transition_check
        or args.xr_check
        or args.flicker_check
        or args.occlusion_check
        or args.album
        or gallery_only
    ):
        presets = []
    else:
        presets = list(DEFAULT_PRESETS)

    if not gallery_only:
        with sync_playwright() as p:
            browser = launch_browser(p)
            context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)

            for preset in presets:
                page = context.new_page()
                console_errors = []
                page_errors = []
                failed_urls = []

                page.on(
                    "console",
                    lambda msg: console_errors.append(msg.text)
                    if msg.type == "error"
                    else None,
                )
                page.on("pageerror", lambda exc: page_errors.append(str(exc)))
                page.on(
                    "response",
                    lambda res: failed_urls.append(f"{res.status} {res.url}")
                    if res.status >= 400
                    else None,
                )

                cam_id, is_wire = resolve_cam_id(preset)
                query = f"clean=1&cam={cam_id}"
                if is_wire:
                    query += "&wireframe=1"

                target_url = f"{args.url}/?{query}"
                page.goto(target_url, wait_until="domcontentloaded", timeout=30000)
                wait_for_webgl_settle(page, 2600)

                clean_overlay_count = page.locator("header, aside, footer").count()
                fps = measure_fps(page, 900)
                shot_path = out_dir / f"{preset}.png"
                page.screenshot(path=str(shot_path))

                report["shots"][preset] = {
                    "path": str(shot_path),
                    "url": target_url,
                    "camId": cam_id,
                    "wireframe": is_wire,
                    "width": 1440,
                    "height": 900,
                    "cleanModeOverlayCount": clean_overlay_count,
                    "fps": fps,
                    "consoleErrors": console_errors,
                    "pageErrors": page_errors,
                    "failedUrls": failed_urls,
                    "capturedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                }
                print(
                    f"[{preset}] fps={fps} clean_overlays={clean_overlay_count} console_err={len(console_errors)} failed={failed_urls} -> {shot_path}"
                )
                page.close()

            if args.transition_check:
                report["transitionCheck"] = {}
                for tpreset in TRANSITION_PRESETS:
                    page = context.new_page()
                    console_errors = []
                    page_errors = []
                    failed_urls = []
                    page.on(
                        "console",
                        lambda msg: console_errors.append(msg.text)
                        if msg.type == "error"
                        else None,
                    )
                    page.on("pageerror", lambda exc: page_errors.append(str(exc)))
                    page.on(
                        "response",
                        lambda res: failed_urls.append(f"{res.status} {res.url}")
                        if res.status >= 400
                        else None,
                    )
                    target_url = f"{args.url}/?clean=1&cam={tpreset}"
                    page.goto(target_url, wait_until="domcontentloaded", timeout=30000)
                    wait_for_webgl_settle(page, 2200)
                    fps = measure_fps(page, 700)
                    shot_path = out_dir / f"{tpreset}.png"
                    page.screenshot(path=str(shot_path))
                    report["transitionCheck"][tpreset] = {
                        "path": str(shot_path),
                        "url": target_url,
                        "fps": fps,
                        "consoleErrors": console_errors,
                        "pageErrors": page_errors,
                        "failedUrls": failed_urls,
                    }
                    print(
                        f"[transition {tpreset}] fps={fps} console_err={len(console_errors)} failed={failed_urls} -> {shot_path}"
                    )
                    page.close()

            if args.hud_check:
                page = context.new_page()
                console_errors = []
                page_errors = []
                failed_urls = []
                page.on(
                    "console",
                    lambda msg: console_errors.append(msg.text)
                    if msg.type == "error"
                    else None,
                )
                page.on("pageerror", lambda exc: page_errors.append(str(exc)))
                page.on(
                    "response",
                    lambda res: failed_urls.append(f"{res.status} {res.url}")
                    if res.status >= 400
                    else None,
                )
                page.goto(f"{args.url}/", wait_until="domcontentloaded", timeout=30000)
                wait_for_webgl_settle(page, 2400)
                debug_panel_count = count_debug_panels(page)
                hud_header_count = page.locator("header").count()
                hud_path = out_dir / "hud_default.png"
                page.screenshot(path=str(hud_path))
                page.close()

                dbg_page = context.new_page()
                dbg_console_errors = []
                dbg_page_errors = []
                dbg_page.on(
                    "console",
                    lambda msg: dbg_console_errors.append(msg.text)
                    if msg.type == "error"
                    else None,
                )
                dbg_page.on("pageerror", lambda exc: dbg_page_errors.append(str(exc)))
                dbg_page.goto(f"{args.url}/?debug=1&cam=7f_hero", wait_until="domcontentloaded", timeout=30000)
                wait_for_webgl_settle(dbg_page, 1800)
                debug_in_debug_count = count_debug_panels(dbg_page)
                dbg_page.close()

                clean_page = context.new_page()
                clean_page.goto(f"{args.url}/?clean=1&cam=7f_hero", wait_until="domcontentloaded", timeout=30000)
                wait_for_webgl_settle(clean_page, 1200)
                clean_overlay_count = clean_page.locator("header, aside, footer").count()
                clean_page.close()

                report["hudCheck"] = {
                    "path": str(hud_path),
                    "hudVisibleInDefault": hud_header_count > 0,
                    "debugPanelVisibleInDefault": debug_panel_count > 0,
                    "debugPanelVisibleInDebug": debug_in_debug_count > 0,
                    "cleanModeOverlayCount": clean_overlay_count,
                    "consoleErrors": console_errors + dbg_console_errors,
                    "pageErrors": page_errors + dbg_page_errors,
                    "failedUrls": failed_urls,
                }
                print(
                    f"[hud_default] hudVisible={hud_header_count > 0} debugDefault={debug_panel_count > 0} debugMode={debug_in_debug_count > 0} cleanOverlays={clean_overlay_count} console_err={len(console_errors) + len(dbg_console_errors)} failed={failed_urls}"
                )

            if args.mobile_check:
                m_ctx = browser.new_context(
                    viewport={"width": 390, "height": 844},
                    device_scale_factor=2,
                    has_touch=True,
                    is_mobile=True,
                )
                m_page = m_ctx.new_page()
                m_console_errors = []
                m_page_errors = []
                m_failed_urls = []
                m_page.on(
                    "console",
                    lambda msg: m_console_errors.append(msg.text)
                    if msg.type == "error"
                    else None,
                )
                m_page.on("pageerror", lambda exc: m_page_errors.append(str(exc)))
                m_page.on(
                    "response",
                    lambda res: m_failed_urls.append(f"{res.status} {res.url}")
                    if res.status >= 400
                    else None,
                )
                m_page.goto(f"{args.url}/", wait_until="domcontentloaded", timeout=30000)
                wait_for_webgl_settle(m_page, 2400)
                scrubber_count = m_page.locator('[data-testid="mobile-altitude-scrubber"]').count()
                header_overflow = m_page.evaluate(
                    """() => {
                        const h = document.querySelector('header');
                        if (!h) return false;
                        return h.scrollWidth > window.innerWidth + 1;
                    }"""
                )
                mobile_path = out_dir / "mobile_390x844.png"
                m_page.screenshot(path=str(mobile_path))
                report["mobileCheck"] = {
                    "path": str(mobile_path),
                    "width": 390,
                    "height": 844,
                    "scrubberVisible": scrubber_count > 0,
                    "headerOverflow": bool(header_overflow),
                    "consoleErrors": m_console_errors,
                    "pageErrors": m_page_errors,
                    "failedUrls": m_failed_urls,
                }
                print(
                    f"[mobile_390x844] scrubber={scrubber_count > 0} headerOverflow={bool(header_overflow)} console_err={len(m_console_errors)} failed={m_failed_urls} -> {mobile_path}"
                )
                m_page.close()
                m_ctx.close()

            if args.xr_check:
                xr_page = context.new_page()
                xr_console_errors = []
                xr_page_errors = []
                xr_failed_urls = []
                xr_page.on(
                    "console",
                    lambda msg: xr_console_errors.append(msg.text)
                    if msg.type == "error"
                    else None,
                )
                xr_page.on("pageerror", lambda exc: xr_page_errors.append(str(exc)))
                xr_page.on(
                    "response",
                    lambda res: xr_failed_urls.append(f"{res.status} {res.url}")
                    if res.status >= 400
                    else None,
                )
                xr_page.goto(f"{args.url}/?cam=1f_hero", wait_until="domcontentloaded", timeout=30000)
                wait_for_webgl_settle(xr_page, 2000)
                vr_btn = xr_page.locator('[data-testid="enter-vr-btn"]')
                vr_btn_visible = vr_btn.count() > 0 and vr_btn.first.is_visible()
                notice_text = ""
                graceful_fallback = False
                if vr_btn_visible:
                    vr_btn.first.click()
                    try:
                        toast = xr_page.locator('[data-testid="vr-notice-toast"]')
                        toast.wait_for(state="visible", timeout=3500)
                        notice_text = (toast.inner_text() or "").strip()
                        graceful_fallback = bool(notice_text)
                    except Exception:
                        graceful_fallback = False
                canvas_alive = xr_page.locator("canvas").count() > 0
                xr_path = out_dir / "xr_check.png"
                xr_page.screenshot(path=str(xr_path))
                report["xrCheck"] = {
                    "path": str(xr_path),
                    "vrButtonVisible": vr_btn_visible,
                    "gracefulFallback": graceful_fallback,
                    "noticeText": notice_text,
                    "canvasAliveAfterClick": canvas_alive,
                    "consoleErrors": xr_console_errors,
                    "pageErrors": xr_page_errors,
                    "failedUrls": xr_failed_urls,
                }
                print(
                    f"[xr_check] vrBtn={vr_btn_visible} fallback={graceful_fallback} canvasAlive={canvas_alive} console_err={len(xr_console_errors)} failed={xr_failed_urls} -> {xr_path}"
                )
                xr_page.close()

            if args.audit_crops:
                from PIL import Image, ImageDraw

                audit_ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
                audit_cams = ["10f_hero", "12f_hero", "7f_closeup", "17f_hero"]
                captured_frames = {}
                report["auditCrops"] = {"frames": {}, "crops": {}, "comparisons": {}}

                for cam_id in audit_cams:
                    apage = audit_ctx.new_page()
                    c_errs = []
                    p_errs = []
                    f_urls = []
                    apage.on("console", lambda msg: c_errs.append(msg.text) if msg.type == "error" else None)
                    apage.on("pageerror", lambda exc: p_errs.append(str(exc)))
                    apage.on("response", lambda res: f_urls.append(f"{res.status} {res.url}") if res.status >= 400 else None)

                    target_url = f"{args.url}/?clean=1&cam={cam_id}"
                    apage.goto(target_url, wait_until="domcontentloaded", timeout=30000)
                    wait_for_webgl_settle(apage, 2600)
                    fps = measure_fps(apage, 900)
                    frame_path = out_dir / f"{cam_id}_1080p.png"
                    apage.screenshot(path=str(frame_path), timeout=30000)
                    captured_frames[cam_id] = frame_path
                    report["auditCrops"]["frames"][cam_id] = {
                        "path": str(frame_path),
                        "fps": fps,
                        "consoleErrors": c_errs,
                        "pageErrors": p_errs,
                        "failedUrls": f_urls,
                    }
                    print(f"[audit {cam_id}] fps={fps} console_err={len(c_errs)} failed={f_urls} -> {frame_path}")
                    apage.close()

                audit_ctx.close()

                def save_single_crop(src_path: Path, box: tuple[int, int, int, int], dest_name: str, scale: float = 1.0) -> Path:
                    im = Image.open(src_path).convert("RGB").crop(box)
                    if scale != 1.0:
                        im = im.resize((int(im.width * scale), int(im.height * scale)), Image.Resampling.LANCZOS)
                    dest = out_dir / dest_name
                    im.save(dest)
                    report["auditCrops"]["crops"][dest_name] = str(dest)
                    return dest

                def save_pair_crop(
                    src_path: Path,
                    box_l: tuple[int, int, int, int],
                    box_r: tuple[int, int, int, int],
                    label_l: str,
                    label_r: str,
                    dest_name: str,
                ) -> Path:
                    base = Image.open(src_path).convert("RGB")
                    il = base.crop(box_l)
                    ir = base.crop(box_r)
                    target_h = max(il.height, ir.height)
                    if il.height != target_h:
                        il = il.resize((int(il.width * target_h / il.height), target_h), Image.Resampling.LANCZOS)
                    if ir.height != target_h:
                        ir = ir.resize((int(ir.width * target_h / ir.height), target_h), Image.Resampling.LANCZOS)
                    bar_h = 30
                    gap = 6
                    canvas = Image.new("RGB", (il.width + gap + ir.width, target_h + bar_h), (24, 24, 28))
                    draw = ImageDraw.Draw(canvas)
                    draw.text((12, 8), label_l, fill=(235, 228, 210))
                    draw.text((il.width + gap + 12, 8), label_r, fill=(235, 228, 210))
                    canvas.paste(il, (0, bar_h))
                    canvas.paste(ir, (il.width + gap, bar_h))
                    dest = out_dir / dest_name
                    canvas.save(dest)
                    report["auditCrops"]["crops"][dest_name] = str(dest)
                    return dest

                crop_names = [
                    save_single_crop(captured_frames["10f_hero"], (120, 10, 1180, 580), "crop_10f_train_smoke.png", 1.25).name,
                    save_pair_crop(
                        captured_frames["12f_hero"],
                        (580, 40, 1460, 520),
                        (1240, 420, 1920, 900),
                        "12F Pier Lantern & Art Deco Crowns",
                        "12F Waterfront Plinth & Bay Waves",
                        "crop_12f_tower_pier_water.png",
                    ).name,
                    save_pair_crop(
                        captured_frames["7f_closeup"],
                        (40, 350, 680, 890),
                        (1340, 340, 1920, 880),
                        "7F Book Spines & Oak Top Beam",
                        "7F Tree Canopy, Wisteria & Pond",
                        "crop_7f_spines_canopy.png",
                    ).name,
                    save_single_crop(captured_frames["7f_closeup"], (660, 160, 1240, 920), "crop_pilgrim_cloak_boots.png", 1.25).name,
                    save_single_crop(captured_frames["17f_hero"], (220, 0, 1420, 660), "crop_17f_castle_stairs.png", 1.2).name,
                ]
                print(f"[audit crops] generated {len(crop_names)} crops in {out_dir}")

                if args.compare_before:
                    before_dir = Path(args.compare_before)
                    for cname in crop_names:
                        bp = before_dir / cname
                        ap = out_dir / cname
                        if not bp.exists() or not ap.exists():
                            continue
                        bim = Image.open(bp).convert("RGB")
                        aim = Image.open(ap).convert("RGB")
                        th = max(bim.height, aim.height)
                        if bim.height != th:
                            bim = bim.resize((int(bim.width * th / bim.height), th), Image.Resampling.LANCZOS)
                        if aim.height != th:
                            aim = aim.resize((int(aim.width * th / aim.height), th), Image.Resampling.LANCZOS)
                        banner_h = 34
                        div_w = 6
                        comp = Image.new("RGB", (bim.width + div_w + aim.width, th + banner_h), (18, 20, 24))
                        draw = ImageDraw.Draw(comp)
                        draw.rectangle([0, 0, bim.width, banner_h], fill=(56, 30, 30))
                        draw.rectangle([bim.width + div_w, 0, comp.width, banner_h], fill=(24, 52, 38))
                        draw.text((14, 10), f"BEFORE  |  {cname}", fill=(255, 224, 220))
                        draw.text((bim.width + div_w + 14, 10), f"AFTER  |  {cname}", fill=(216, 255, 232))
                        comp.paste(bim, (0, banner_h))
                        comp.paste(aim, (bim.width + div_w, banner_h))
                        cpath = out_dir / f"compare_{cname}"
                        comp.save(cpath)
                        report["auditCrops"]["comparisons"][cname] = str(cpath)
                        print(f"[compare] saved {cpath}")

            if args.flicker_check:
                f_presets = [x.strip() for x in args.flicker_presets.split(",") if x.strip()]
                report["flickerCheck"] = run_flicker_check(browser, args.url, out_dir, args.round, f_presets)

            if args.occlusion_check:
                o_presets = [x.strip() for x in args.occlusion_presets.split(",") if x.strip()]
                report["occlusionCheck"] = run_occlusion_check(browser, args.url, out_dir, args.round, o_presets)

            if args.album:
                album_dir = Path(args.album_out)
                report["albumExport"] = {
                    "dir": str(album_dir),
                    "camerasJson": str(album_dir / "cameras.json"),
                }
                run_album_export(browser, args.url, album_dir, args.round, preview_url)

            browser.close()

        report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"Report saved to {report_path}")

    if args.update_gallery:
        compare_arg = args.compare_round or args.baseline_dir or "design/rounds/v7_r2"
        compare_dir = _resolve_round_dir(compare_arg)
        critic_scores = _load_critic_scores(out_dir, args.critic_json)
        gallery_path = generate_progress_gallery(
            out_dir=out_dir,
            round_name=report.get("round", args.round),
            report=report,
            compare_dir=compare_dir,
            targets_dir=Path(args.targets_dir),
            gallery_path=Path(args.gallery_out),
            critic_scores=critic_scores,
            preview_url=preview_url,
        )
        print(f"Gallery generated at {gallery_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
