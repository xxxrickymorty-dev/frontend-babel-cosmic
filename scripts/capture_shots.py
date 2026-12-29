import argparse
import html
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


def _load_critic_scores(out_dir: Path, critic_arg: str) -> dict:
    candidates = []
    if critic_arg:
        candidates.append(Path(critic_arg))
    candidates.extend([out_dir / "critic_scores.json", out_dir / "critic.json"])
    for cand in candidates:
        if cand.exists():
            try:
                raw = json.loads(cand.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    return raw.get("floors", raw)
            except Exception:
                continue
    return {}


def generate_progress_gallery(
    out_dir: Path,
    round_name: str,
    report: dict,
    baseline_dir: Path,
    targets_dir: Path,
    gallery_path: Path,
    critic_scores: dict,
) -> Path:
    gallery_dir = gallery_path.parent
    gallery_dir.mkdir(parents=True, exist_ok=True)
    shots = report.get("shots", {}) if isinstance(report, dict) else {}
    transitions = report.get("transitionCheck", {}) if isinstance(report, dict) else {}

    fps_vals = []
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

        base_img = baseline_dir / f"{shot_id}.png"
        latest_img = out_dir / f"{shot_id}.png"
        target_img = targets_dir / f"{shot_id}_target.png"
        if target_img.exists():
            target_hits += 1

        c_entry = critic_scores.get(floor_key) or critic_scores.get(f"{floor_num}F") or critic_scores.get(shot_id) or {}
        score_val = c_entry.get("score") if isinstance(c_entry, dict) else (c_entry if isinstance(c_entry, (int, float)) else None)
        notes = c_entry.get("notes", "") if isinstance(c_entry, dict) else ""

        fps_txt, fps_cls = _fps_badge(float(fps) if isinstance(fps, (int, float)) else None)
        score_txt, score_cls = _score_badge(float(score_val) if isinstance(score_val, (int, float)) else None)
        err_cls = "badge-ok" if (c_errs == 0 and f_urls == 0) else "badge-err"
        err_txt = "0 err" if (c_errs == 0 and f_urls == 0) else f"{c_errs} err / {f_urls} 404"
        accent = ACT_ACCENT.get(act_num, "#0F172A")
        is_issue = (isinstance(fps, (int, float)) and float(fps) < 58.0) or c_errs > 0 or f_urls > 0 or (isinstance(score_val, (int, float)) and float(score_val) < 7.0)

        def cell(img_path: Path, col_label: str) -> str:
            if img_path.exists():
                uri = html.escape(_rel_uri(img_path, gallery_dir))
                return (
                    f'<button type="button" class="img-slot" data-src="{uri}" data-title="{floor_num:02d}F · {html.escape(col_label)}">'
                    f'<img src="{uri}" alt="{floor_num:02d}F {html.escape(col_label)}" loading="lazy" />'
                    f'<span class="slot-cap">{html.escape(col_label)}</span>'
                    f'</button>'
                )
            return f'<div class="img-empty"><span>{html.escape(col_label)}</span><small>Missing</small></div>'

        notes_html = f'<p class="critic-note">{html.escape(str(notes))}</p>' if notes else ""
        rows_html.append(
            f'<article class="floor-card" data-act="{act_num}" data-issue="{str(is_issue).lower()}" style="--act-accent:{accent}">'
            f'<header class="card-head">'
            f'<div class="head-left">'
            f'<span class="floor-num">{floor_num:02d}F</span>'
            f'<div class="floor-meta">'
            f'<h3>{html.escape(title)}</h3>'
            f'<div class="sub-line">{html.escape(act_label)} · <code>{html.escape(art_style)}</code></div>'
            f'</div>'
            f'</div>'
            f'<div class="badges">'
            f'<span class="badge {fps_cls}">{fps_txt}</span>'
            f'<span class="badge {err_cls}">{err_txt}</span>'
            + (f'<span class="badge {score_cls}">Critic {score_txt}</span>' if score_val is not None else "")
            + f'</div>'
            f'</header>'
            f'<div class="trio-grid">'
            f'{cell(base_img, "Baseline (v6)")}'
            f'{cell(latest_img, f"Latest ({round_name})")}'
            f'{cell(target_img, "20F Target")}'
            f'</div>'
            f'{notes_html}'
            f'</article>'
        )

    # Extra appendix for 7F closeup + transitions + HUD/Mobile/XR checks
    extra_tiles = []
    closeup_specs = [
        ("7f_closeup", out_dir / "7f_closeup.png", targets_dir / "7f_closeup_target.png", "7F Closeup"),
    ]
    for cid, c_latest, c_target, clabel in closeup_specs:
        for img_p, tag in ((c_latest, f"{clabel} · Latest"), (c_target, f"{clabel} · Target")):
            if img_p.exists():
                uri = html.escape(_rel_uri(img_p, gallery_dir))
                extra_tiles.append(
                    f'<button type="button" class="mini-tile" data-src="{uri}" data-title="{html.escape(tag)}">'
                    f'<img src="{uri}" alt="{html.escape(tag)}" loading="lazy" />'
                    f'<span>{html.escape(tag)}</span></button>'
                )

    for tid in TRANSITION_PRESETS:
        tp = out_dir / f"{tid}.png"
        if tp.exists():
            tinfo = transitions.get(tid, {})
            tfps = tinfo.get("fps")
            ft, _ = _fps_badge(float(tfps) if isinstance(tfps, (int, float)) else None)
            uri = html.escape(_rel_uri(tp, gallery_dir))
            extra_tiles.append(
                f'<button type="button" class="mini-tile" data-src="{uri}" data-title="{html.escape(tid)} ({ft})">'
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
    health_cls = "kpi-ok" if total_console_errs == 0 and total_failed_urls == 0 else "kpi-err"
    generated_at = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())

    # Status strip for HUD / Mobile / XR checks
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
<title>BABEL 20F Progress · {html.escape(round_name)}</title>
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
  .wrap {{
    max-width: 1520px;
    margin: 0 auto;
    padding: 24px 24px 56px;
  }}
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
    gap: 16px;
  }}
  .eyebrow {{
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #991B1B;
  }}
  h1 {{
    margin: 4px 0 0;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }}
  .meta-line {{
    margin-top: 4px;
    font-size: 12px;
    color: var(--ink-3);
  }}
  .kpis {{
    display: grid;
    grid-template-columns: repeat(4, minmax(112px, 1fr));
    gap: 12px;
  }}
  .kpi {{
    background: #F8FAFC;
    border-radius: 8px;
    padding: 10px 14px;
    text-align: right;
  }}
  .kpi-anchor {{
    background: #ECFDF5;
    color: #065F46;
  }}
  .kpi-err {{
    background: #FEF2F2;
    color: #991B1B;
  }}
  .kpi-ok {{
    background: #ECFDF5;
    color: #065F46;
  }}
  .kpi-lbl {{
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    opacity: 0.82;
  }}
  .kpi-val {{
    font-size: 20px;
    font-weight: 700;
    margin-top: 2px;
  }}
  .checks-strip {{
    margin-top: 14px;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }}
  .check-item {{
    background: var(--surface);
    border-radius: 8px;
    padding: 8px 12px;
    box-shadow: var(--shadow);
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
  }}
  .check-lbl {{ font-weight: 600; color: var(--ink-2); }}
  .filters {{
    margin-top: 18px;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }}
  .filter-btn {{
    border: 0;
    border-radius: 8px;
    padding: 7px 14px;
    font-size: 12px;
    font-weight: 600;
    background: var(--surface);
    color: var(--ink-2);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }}
  .filter-btn.active {{
    background: var(--ink-1);
    color: #FFFFFF;
  }}
  .floor-list {{
    margin-top: 16px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }}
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
  .head-left {{
    display: flex;
    align-items: center;
    gap: 12px;
  }}
  .floor-num {{
    font-size: 14px;
    font-weight: 800;
    color: var(--act-accent, #0F172A);
    background: #F1F5F9;
    padding: 5px 9px;
    border-radius: 6px;
  }}
  .floor-meta h3 {{
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: var(--ink-1);
  }}
  .sub-line {{
    font-size: 11px;
    color: var(--ink-3);
    margin-top: 2px;
  }}
  .sub-line code {{
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 10.5px;
    color: var(--ink-2);
  }}
  .badges {{
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }}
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
  .trio-grid {{
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }}
  .img-slot {{
    border: 0;
    padding: 0;
    margin: 0;
    background: #0F172A;
    border-radius: 8px;
    overflow: hidden;
    position: relative;
    cursor: zoom-in;
    aspect-ratio: 16 / 9;
    display: block;
  }}
  .img-slot img {{
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }}
  .slot-cap {{
    position: absolute;
    left: 8px;
    bottom: 8px;
    background: rgba(15, 23, 42, 0.80);
    color: #F8FAFC;
    font-size: 10.5px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 5px;
  }}
  .img-empty {{
    aspect-ratio: 16 / 9;
    border-radius: 8px;
    background: #F1F5F9;
    color: var(--ink-3);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
  }}
  .critic-note {{
    margin: 10px 0 0;
    padding: 8px 12px;
    background: #F8FAFC;
    border-radius: 6px;
    font-size: 12px;
    color: var(--ink-2);
    line-height: 1.5;
  }}
  .appendix {{
    margin-top: 28px;
  }}
  .appendix h2 {{
    font-size: 16px;
    margin: 0 0 12px;
    color: var(--ink-1);
  }}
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
  .mini-tile img {{
    width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    display: block;
    background: #0F172A;
  }}
  .mini-tile span {{
    display: block;
    padding: 7px 10px;
    font-size: 11px;
    font-weight: 600;
    color: var(--ink-2);
  }}
  dialog.lightbox {{
    border: 0;
    padding: 0;
    background: transparent;
    max-width: 96vw;
    max-height: 94vh;
  }}
  dialog.lightbox::backdrop {{
    background: rgba(15, 23, 42, 0.86);
  }}
  .lb-box {{
    background: #0F172A;
    border-radius: 10px;
    overflow: hidden;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
  }}
  .lb-bar {{
    padding: 10px 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    color: #F8FAFC;
    font-size: 13px;
    font-weight: 600;
  }}
  .lb-close {{
    border: 0;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.14);
    color: #FFFFFF;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }}
  .lb-box img {{
    display: block;
    max-width: 94vw;
    max-height: 82vh;
    margin: 0 auto;
  }}
  @media (max-width: 900px) {{
    .trio-grid {{ grid-template-columns: 1fr; }}
    .kpis {{ grid-template-columns: repeat(2, 1fr); width: 100%; }}
  }}
</style>
</head>
<body>
<div class="wrap">
  <section class="hero">
    <div>
      <div class="eyebrow">BABEL 20F Visual Review</div>
      <h1>{html.escape(round_name)} · Baseline / Latest / Target</h1>
      <div class="meta-line">Generated {generated_at} · Source <code>{html.escape(_rel_uri(out_dir, gallery_dir))}</code></div>
    </div>
    <div class="kpis">
      <div class="kpi kpi-anchor">
        <div class="kpi-lbl">Avg FPS</div>
        <div class="kpi-val">{avg_fps_str}</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">≥58 FPS</div>
        <div class="kpi-val">{ok_fps_count}/{len(fps_vals) or 20}</div>
      </div>
      <div class="kpi {health_cls}">
        <div class="kpi-lbl">Err / 404</div>
        <div class="kpi-val">{total_console_errs}/{total_failed_urls}</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Targets</div>
        <div class="kpi-val">{target_hits}/20</div>
      </div>
    </div>
  </section>

  {checks_bar}

  <nav class="filters" aria-label="Filter floors">
    <button type="button" class="filter-btn active" data-filter="all">All 20F</button>
    <button type="button" class="filter-btn" data-filter="act-1">Act I (1–4F)</button>
    <button type="button" class="filter-btn" data-filter="act-2">Act II (5–8F)</button>
    <button type="button" class="filter-btn" data-filter="act-3">Act III (9–12F)</button>
    <button type="button" class="filter-btn" data-filter="act-4">Act IV (13–16F)</button>
    <button type="button" class="filter-btn" data-filter="act-5">Act V (17–20F)</button>
    <button type="button" class="filter-btn" data-filter="issues">Issues Only</button>
  </nav>

  <main class="floor-list">
    {"".join(rows_html)}
  </main>

  {appendix_html}
</div>

<dialog class="lightbox" id="lb">
  <div class="lb-box">
    <div class="lb-bar">
      <span id="lb-title"></span>
      <button type="button" class="lb-close" id="lb-close">Close</button>
    </div>
    <img id="lb-img" alt="" />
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

  const lb = document.getElementById('lb');
  const lbImg = document.getElementById('lb-img');
  const lbTitle = document.getElementById('lb-title');
  document.querySelectorAll('[data-src]').forEach((el) => {{
    el.addEventListener('click', () => {{
      lbImg.src = el.dataset.src;
      lbTitle.textContent = el.dataset.title || '';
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
    parser = argparse.ArgumentParser(description="Capture WebGL screenshots for BABEL 20F Cosmic Library")
    parser.add_argument("--url", default="http://localhost:5173", help="Base dev server URL")
    parser.add_argument("--round", default="round1", help="Round identifier")
    parser.add_argument("--out", default="design/rounds/round1", help="Output directory")
    parser.add_argument(
        "--presets",
        default=None,
        help="Comma-separated camera presets",
    )
    parser.add_argument("--hud-check", action="store_true", help="Capture default HUD view and check ?clean=1 and ?debug=1")
    parser.add_argument("--mobile-check", action="store_true", help="Capture mobile 390x844 view and check responsive controls")
    parser.add_argument("--transition-check", action="store_true", help="Capture mid/late samples across all 5 acts plus portal_1..4 before/after")
    parser.add_argument("--xr-check", action="store_true", help="Verify WebXR desktop trigger, graceful fallback notice, and zero console errors")
    parser.add_argument("--audit-crops", action="store_true", help="Capture 1920x1080 frames for 10F/12F/7F/17F and generate 5 magnified art-director audit crops")
    parser.add_argument("--compare-before", default="", help="Optional BEFORE directory to stitch side-by-side BEFORE|AFTER comparison strips for audit crops")
    parser.add_argument("--update-gallery", action="store_true", help="Auto-generate design/progress.html (Baseline | Latest | 20F Target)")
    parser.add_argument("--baseline-dir", default="design/rounds/v6_baseline", help="Baseline screenshots dir for gallery")
    parser.add_argument("--targets-dir", default="design/target_plates/20f", help="20F target plates dir for gallery")
    parser.add_argument("--gallery-out", default="design/progress.html", help="Output path for generated progress gallery HTML")
    parser.add_argument("--critic-json", default="", help="Optional Critic score JSON path for gallery badges/notes")
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    report_path = out_dir / "capture_report.json"

    has_capture_flags = any(
        [
            args.presets is not None,
            args.hud_check,
            args.mobile_check,
            args.transition_check,
            args.xr_check,
            args.audit_crops,
        ]
    )
    gallery_only = args.update_gallery and not has_capture_flags

    if gallery_only and report_path.exists():
        try:
            report = json.loads(report_path.read_text(encoding="utf-8"))
        except Exception:
            report = {"round": args.round, "url": args.url, "shots": {}}
    else:
        report = {
            "round": args.round,
            "url": args.url,
            "shots": {},
        }

    if args.presets is not None:
        presets = [p.strip() for p in args.presets.split(",") if p.strip()]
    elif args.audit_crops or args.transition_check or args.xr_check or gallery_only:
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

                # Verify ?debug=1 mounts Director Console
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

                # Verify ?clean=1 hides every HUD/overlay element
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

            browser.close()

        report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"Report saved to {report_path}")

    if args.update_gallery:
        critic_scores = _load_critic_scores(out_dir, args.critic_json)
        gallery_path = generate_progress_gallery(
            out_dir=out_dir,
            round_name=report.get("round", args.round),
            report=report,
            baseline_dir=Path(args.baseline_dir),
            targets_dir=Path(args.targets_dir),
            gallery_path=Path(args.gallery_out),
            critic_scores=critic_scores,
        )
        print(f"Gallery generated at {gallery_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
