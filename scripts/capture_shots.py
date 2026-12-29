import argparse
import json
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

FLOOR_IDS = {f"{i}f" for i in range(1, 21)}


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
        '[aria-label="Director Control Panel"], :text("Director Console")'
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
    parser.add_argument("--audit-crops", action="store_true", help="Capture 1920x1080 frames for 10F/12F/7F/17F and generate 5 magnified art-director audit crops")
    parser.add_argument("--compare-before", default="", help="Optional BEFORE directory to stitch side-by-side BEFORE|AFTER comparison strips for audit crops")
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    if args.presets is not None:
        presets = [p.strip() for p in args.presets.split(",") if p.strip()]
    elif args.audit_crops:
        presets = []
    else:
        presets = list(DEFAULT_PRESETS)

    report = {
        "round": args.round,
        "url": args.url,
        "shots": {},
    }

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

    report_path = out_dir / "capture_report.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Report saved to {report_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
