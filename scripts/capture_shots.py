import argparse
import json
import os
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

DEFAULT_PRESETS = [
    "1f_hero",
    "2f_hero",
    "2f_closeup",
    "10f_hero",
    "1f_low",
    "2f_low",
    "10f_low",
    "2f_wireframe",
]


def measure_fps(page, duration_ms: int = 1000) -> float:
    return page.evaluate(
        """(ms) => new Promise((resolve) => {
            // 600ms warm-up so cold WebGL shader compilation does not skew FPS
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


def main() -> int:
    parser = argparse.ArgumentParser(description="Capture clean WebGL screenshots for Frontend Babel Cosmic")
    parser.add_argument("--url", default="http://localhost:5173", help="Base dev server URL")
    parser.add_argument("--round", default="round1", help="Round identifier")
    parser.add_argument("--out", default="design/rounds/round1", help="Output directory")
    parser.add_argument(
        "--presets",
        default=",".join(DEFAULT_PRESETS),
        help="Comma-separated camera presets",
    )
    parser.add_argument("--hud-check", action="store_true", help="Also capture default HUD view without clean=1")
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    presets = [p.strip() for p in args.presets.split(",") if p.strip()]

    report = {
        "round": args.round,
        "url": args.url,
        "shots": {},
    }

    with sync_playwright() as p:
        launch_args = [
            "--enable-webgl",
            "--ignore-gpu-blocklist",
        ]
        browser = None
        for kwargs in (
            {"channel": "chrome"},
            {"channel": "msedge"},
            {"executable_path": r"C:\Program Files\Google\Chrome\Application\chrome.exe"},
            {"executable_path": r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"},
            {},
        ):
            try:
                browser = p.chromium.launch(headless=True, args=launch_args, **kwargs)
                break
            except Exception:
                continue
        if browser is None:
            raise RuntimeError("Could not launch Chrome, Edge, or Playwright Chromium")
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

            is_wire = preset.endswith("_wireframe")
            cam_id = preset.replace("_wireframe", "_hero") if is_wire else preset
            if cam_id == "2f_wireframe":
                cam_id = "2f_hero"

            query = f"clean=1&cam={cam_id}"
            if is_wire:
                query += "&wireframe=1"

            target_url = f"{args.url}/?{query}"
            page.goto(target_url, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_selector("canvas", timeout=15000)
            try:
                page.wait_for_load_state("networkidle", timeout=8000)
            except Exception:
                pass
            page.wait_for_timeout(2600)

            fps = measure_fps(page, 900)
            shot_path = out_dir / f"{preset}.png"
            page.screenshot(path=str(shot_path))

            report["shots"][preset] = {
                "path": str(shot_path),
                "fps": fps,
                "consoleErrors": console_errors,
                "pageErrors": page_errors,
                "failedUrls": failed_urls,
            }
            print(
                f"[{preset}] fps={fps} console_err={len(console_errors)} failed={failed_urls} -> {shot_path}"
            )
            page.close()

        if args.hud_check:
            page = context.new_page()
            console_errors = []
            page_errors = []
            page.on(
                "console",
                lambda msg: console_errors.append(msg.text)
                if msg.type == "error"
                else None,
            )
            page.on("pageerror", lambda exc: page_errors.append(str(exc)))
            page.goto(f"{args.url}/", wait_until="domcontentloaded", timeout=30000)
            page.wait_for_selector("canvas", timeout=15000)
            page.wait_for_timeout(2400)
            debug_panel_count = page.locator("text=DIRECTOR CONTROL").count()
            hud_path = out_dir / "hud_default.png"
            page.screenshot(path=str(hud_path))
            report["hudCheck"] = {
                "path": str(hud_path),
                "debugPanelVisibleInDefault": debug_panel_count > 0,
                "consoleErrors": console_errors,
                "pageErrors": page_errors,
            }
            print(
                f"[hud_default] debugPanelVisible={debug_panel_count > 0} console_err={len(console_errors)} page_err={len(page_errors)}"
            )
            page.close()

        browser.close()

    report_path = out_dir / "capture_report.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Report saved to {report_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
