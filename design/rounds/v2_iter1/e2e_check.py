import json
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

FORBIDDEN_CURRICULUM = [
    "Card-in-Card",
    ".cursorrules",
    "CLAUDE.md",
    "已飞升典籍",
    "BraunConsole",
    "Tailwind",
]
FORBIDDEN_PET = [
    "golden retriever",
    "金毛",
    "retriever",
    "puppy",
    "doggo",
    "petMode",
    "artwalk",
]


def launch_browser(p):
    launch_args = ["--enable-webgl", "--ignore-gpu-blocklist"]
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
    raise RuntimeError("Could not launch browser")


def wait_settled(page, ms=1800):
    page.wait_for_selector("canvas", timeout=20000)
    try:
        page.wait_for_load_state("networkidle", timeout=8000)
    except Exception:
        pass
    page.wait_for_timeout(ms)


def main():
    url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"
    out_path = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("design/rounds/v2_iter1/e2e_report.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)

    results = {
        "url": url,
        "desktop": {},
        "mobile": {},
        "passed": False,
    }

    with sync_playwright() as p:
        browser = launch_browser(p)

        # ---- DESKTOP ----
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page = ctx.new_page()
        console_errs, page_errs, failed_urls = [], [], []
        page.on("console", lambda m: console_errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errs.append(str(e)))
        page.on("response", lambda r: failed_urls.append(f"{r.status} {r.url}") if r.status >= 400 else None)

        page.goto(f"{url}/?clean=1&cam=1f_hero", wait_until="domcontentloaded", timeout=30000)
        wait_settled(page, 1800)
        clean_overlays = page.locator("header, aside, footer").count()

        page.goto(f"{url}/", wait_until="domcontentloaded", timeout=30000)
        wait_settled(page, 2200)

        body_text_init = page.inner_text("body")
        epigraph_init = page.evaluate("""() => {
            const el = document.querySelector('[data-testid="epigraph"], footer, main');
            return document.body.innerText;
        }""")

        # Forbidden strings check in DOM
        found_curriculum = [s for s in FORBIDDEN_CURRICULUM if s.lower() in body_text_init.lower()]
        found_pet = [s for s in FORBIDDEN_PET if s.lower() in body_text_init.lower()]

        # Test climb via wheel + ArrowUp
        for _ in range(18):
            page.mouse.move(720, 450)
            page.mouse.wheel(0, 600)
            page.wait_for_timeout(80)
        page.keyboard.down("ArrowUp")
        page.wait_for_timeout(2000)
        page.keyboard.up("ArrowUp")
        page.wait_for_timeout(1200)
        body_after_climb = page.inner_text("body")
        climb_changed = body_after_climb != body_text_init

        # Test camera mode toggle (follow / free)
        cam_toggle = page.locator("button", has_text="自由环视")
        cam_toggle_found = cam_toggle.count() > 0
        cam_toggle_ok = False
        if cam_toggle_found:
            cam_toggle.first.click()
            page.wait_for_timeout(400)
            back_toggle = page.locator("button", has_text="跟随旅人")
            cam_toggle_ok = back_toggle.count() > 0
            if cam_toggle_ok:
                back_toggle.first.click()
                page.wait_for_timeout(300)

        # Test 20F ruler jumps: 1F -> 5F -> 11F -> 20F
        ruler_jumps = {}
        for fid in ["1F", "5F", "11F", "20F"]:
            btn = page.locator("aside button", has_text=fid)
            # Filter exact match or starts with fid
            clicked = False
            cnt = btn.count()
            for i in range(cnt):
                txt = (btn.nth(i).inner_text() or "").strip()
                if txt == fid or txt.startswith(f"{fid}\n") or txt.startswith(f"{fid} "):
                    btn.nth(i).click()
                    clicked = True
                    break
            if not clicked and cnt > 0:
                btn.first.click()
                clicked = True
            page.wait_for_timeout(2600 if fid == "20F" else 2000)
            header_txt = page.locator("header").first.inner_text() if page.locator("header").count() > 0 else ""
            ruler_jumps[fid] = {
                "clicked": clicked,
                "headerContainsFloor": fid in header_txt,
                "headerText": " | ".join(line.strip() for line in header_txt.splitlines() if line.strip()),
            }

        # Jump back to 7F and inspect if hovering/clicking opens BookExcerptDrawer (check via store or raycast sweep)
        page.goto(f"{url}/?cam=7f_closeup", wait_until="domcontentloaded", timeout=30000)
        wait_settled(page, 2000)
        # Try clicking across a grid on the right half where oak bookcase / pull-out books sit
        drawer_opened = False
        drawer_closed_esc = False
        drawer_closed_backdrop = False
        for x in [900, 960, 1020, 1080, 1140, 820, 760, 700, 640]:
            for y in [300, 360, 420, 480, 540, 600]:
                page.mouse.move(x, y)
                page.wait_for_timeout(30)
                page.mouse.click(x, y)
                page.wait_for_timeout(60)
                if page.locator('[role="dialog"]').count() > 0:
                    drawer_opened = True
                    break
            if drawer_opened:
                break

        if drawer_opened:
            page.keyboard.press("Escape")
            page.wait_for_timeout(350)
            drawer_closed_esc = page.locator('[role="dialog"]').count() == 0

            # Re-open at the same spot to test backdrop click
            page.mouse.click(x, y)
            page.wait_for_timeout(250)
            if page.locator('[role="dialog"]').count() > 0:
                page.mouse.click(80, 450)
                page.wait_for_timeout(350)
                drawer_closed_backdrop = page.locator('[role="dialog"]').count() == 0

        # Check debug panel
        dbg_page = ctx.new_page()
        dbg_errs = []
        dbg_page.on("console", lambda m: dbg_errs.append(m.text) if m.type == "error" else None)
        dbg_page.goto(f"{url}/?debug=1&cam=7f_hero", wait_until="domcontentloaded", timeout=30000)
        wait_settled(dbg_page, 1800)
        debug_panel_visible = dbg_page.locator('[aria-label="Director Control Panel"], :text("Director Console")').count() > 0
        dbg_page.close()

        # Quick check across all 20F floor text via page JS or capture? Also verify header/epigraph don't collide on desktop
        results["desktop"] = {
            "cleanModeOverlayCount": clean_overlays,
            "climbChanged": climb_changed,
            "camToggleFound": cam_toggle_found,
            "camToggleOk": cam_toggle_ok,
            "rulerJumps": ruler_jumps,
            "drawerOpenedByCanvasClick": drawer_opened,
            "drawerClosedByEsc": drawer_closed_esc,
            "drawerClosedByBackdrop": drawer_closed_backdrop,
            "debugPanelVisibleInDebug": debug_panel_visible,
            "forbiddenCurriculum": found_curriculum,
            "forbiddenPet": found_pet,
            "consoleErrors": console_errs + dbg_errs,
            "pageErrors": page_errs,
            "failedUrls": failed_urls,
        }
        page.close()
        ctx.close()

        # ---- MOBILE 390x844 ----
        m_ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        m_page = m_ctx.new_page()
        m_errs, m_page_errs, m_failed = [], [], []
        m_page.on("console", lambda m: m_errs.append(m.text) if m.type == "error" else None)
        m_page.on("pageerror", lambda e: m_page_errs.append(str(e)))
        m_page.on("response", lambda r: m_failed.append(f"{r.status} {r.url}") if r.status >= 400 else None)

        m_page.goto(f"{url}/", wait_until="domcontentloaded", timeout=30000)
        wait_settled(m_page, 2200)

        scrubber = m_page.locator('[data-testid="mobile-altitude-scrubber"]')
        scrubber_visible = scrubber.count() > 0
        overlap_info = m_page.evaluate("""() => {
            const rect = (el) => el ? el.getBoundingClientRect() : null;
            const intersects = (a, b) => {
                if (!a || !b) return false;
                return !(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1);
            };
            const header = document.querySelector('header');
            const scrubber = document.querySelector('[data-testid="mobile-altitude-scrubber"]');
            const scrubberWrap = scrubber ? scrubber.closest('aside, div[class*="fixed"]') || scrubber.parentElement : null;
            const footer = document.querySelector('footer');
            const hR = rect(header);
            const sR = rect(scrubberWrap || scrubber);
            const fR = rect(footer);
            return {
                headerOverflow: header ? header.scrollWidth > window.innerWidth + 1 : false,
                headerRect: hR,
                scrubberRect: sR,
                footerRect: fR,
                scrubberOverlapsHeader: intersects(sR, hR),
                scrubberOverlapsFooter: intersects(sR, fR),
            };
        }""")

        mobile_header_before = m_page.locator("header").first.inner_text() if m_page.locator("header").count() > 0 else ""
        mobile_scrub_ok = False
        if scrubber_visible:
            scrubber.first.fill("10")
            scrubber.first.dispatch_event("input")
            scrubber.first.dispatch_event("change")
            m_page.wait_for_timeout(2200)
            mobile_header_after = m_page.locator("header").first.inner_text() if m_page.locator("header").count() > 0 else ""
            mobile_scrub_ok = mobile_header_after != mobile_header_before
        else:
            mobile_header_after = ""

        results["mobile"] = {
            "scrubberVisible": scrubber_visible,
            "scrubberChangedFloor": mobile_scrub_ok,
            "headerBefore": " | ".join(line.strip() for line in mobile_header_before.splitlines() if line.strip()),
            "headerAfter": " | ".join(line.strip() for line in mobile_header_after.splitlines() if line.strip()),
            "overlap": overlap_info,
            "consoleErrors": m_errs,
            "pageErrors": m_page_errs,
            "failedUrls": m_failed,
        }
        m_page.close()
        m_ctx.close()
        browser.close()

    # Summarize pass criteria
    d = results["desktop"]
    m = results["mobile"]
    all_errs = len(d["consoleErrors"]) + len(d["pageErrors"]) + len(d["failedUrls"]) + len(m["consoleErrors"]) + len(m["pageErrors"]) + len(m["failedUrls"])
    results["passed"] = (
        all_errs == 0
        and d["cleanModeOverlayCount"] == 0
        and d["climbChanged"]
        and d["camToggleOk"]
        and all(v["clicked"] and v["headerContainsFloor"] for v in d["rulerJumps"].values())
        and d["debugPanelVisibleInDebug"]
        and len(d["forbiddenCurriculum"]) == 0
        and len(d["forbiddenPet"]) == 0
        and m["scrubberVisible"]
        and m["scrubberChangedFloor"]
        and not m["overlap"]["headerOverflow"]
        and not m["overlap"]["scrubberOverlapsHeader"]
        and not m["overlap"]["scrubberOverlapsFooter"]
    )
    out_path.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(results, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
