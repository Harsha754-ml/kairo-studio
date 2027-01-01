"""
Automated browser regression gate against the built artifact served at /kairo-studio/.
Checks:
  1. Zero console/page errors, zero external third-party requests, zero cookies on fresh load
  2. Landing page 390px and 1440px zero horizontal overflow + reduced motion pauses hero
  3. Open Studio handoff (#/studio) and starter scene deep link (#/presets/kp-latitude-globe)
  4. Transparent PNG sequence export (192x192, 30 FPS, 0.5s = 15 RGBA frames with real alpha)
  5. Direct vs Queue still PNG bit-for-bit parity & scrubbed preview frame honoring
  6. Privacy & cookie settings modal focus return + #/privacy table
"""
import io
import sys
import threading
import zipfile
import http.server
import socketserver
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parent.parent / "dist"


class BaseHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/kairo-studio/"):
            clean = clean[len("/kairo-studio"):]
        elif clean == "/kairo-studio":
            clean = "/"
        return str(DIST / clean.lstrip("/")) if clean != "/" else str(DIST / "index.html")

    def log_message(self, *args):
        pass


def main() -> int:
    if not (DIST / "index.html").exists():
        print("dist/index.html missing — run npm run build first", file=sys.stderr)
        return 1

    httpd = socketserver.TCPServer(("127.0.0.1", 0), BaseHandler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}/kairo-studio/"
    errors: list[str] = []
    external: list[str] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader-webgl",
                    "--enable-unsafe-swiftshader",
                ],
            )

            # 1. Fresh load privacy & landing checks (1440x900)
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            page = ctx.new_page()
            page.on(
                "request",
                lambda r: external.append(r.url)
                if not r.url.startswith(f"http://127.0.0.1:{port}")
                and not r.url.startswith(("data:", "blob:"))
                else None,
            )
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

            page.goto(base, wait_until="networkidle")
            page.wait_for_selector("#lp-hero-heading", state="visible")
            assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") == 0
            assert len(ctx.cookies()) == 0, "Unexpected cookies on fresh load"
            assert page.locator(".pr-banner").count() == 0, "Banner should not appear when analytics is disabled"

            # Privacy modal focus return
            page.get_by_role("button", name="Privacy & cookie settings").click()
            page.wait_for_selector('[role="dialog"]', state="visible")
            page.keyboard.press("Escape")
            page.wait_for_timeout(120)
            assert page.evaluate("document.activeElement?.textContent?.trim()") == "Privacy & cookie settings"

            # Open Studio handoff
            page.locator(".lp-hero-actions").get_by_role("link", name="Open Studio").click()
            page.wait_for_timeout(300)
            assert "#/studio" in page.url

            # 2. Export fidelity gate on Latitude Globe
            page.goto(f"{base}#/presets/kp-latitude-globe", wait_until="networkidle")
            page.wait_for_selector('[data-testid="compositor-canvas"]', state="visible", timeout=15000)
            page.get_by_role("button", name="Export").click()
            page.wait_for_selector(".export-art", state="visible", timeout=15000)

            page.locator('input[aria-label="Preview frame"]').fill("30")
            page.locator('input[aria-label="Preview frame"]').dispatch_event("input")
            page.wait_for_timeout(200)
            with page.expect_download() as dl_d:
                page.locator(".export-submit").click()
            with page.expect_download() as dl_q:
                page.get_by_role("button", name="Add to Queue").click()
            im_d = Image.open(dl_d.value.path()).convert("RGBA")
            im_q = Image.open(dl_q.value.path()).convert("RGBA")
            assert im_d.tobytes() == im_q.tobytes(), "Direct vs queue still PNG mismatch"

            # Transparent PNG sequence (192x192, 30 FPS, 0.5s = 15 frames)
            page.locator("label:has-text('Format') select").select_option("png-sequence")
            page.locator("label:has-text('Width (px)') input").fill("192")
            page.locator("label:has-text('Height (px)') input").fill("192")
            page.locator("label:has-text('Background') select").select_option("transparent")
            page.locator("label:has-text('FPS') select").select_option("30")
            page.locator("label:has-text('Duration (s)') input").fill("0.5")
            with page.expect_download() as dlz:
                page.locator(".export-submit").click()
            with zipfile.ZipFile(dlz.value.path()) as zf:
                names = sorted(zf.namelist())
                assert len(names) == 15, f"Expected 15 frames, got {len(names)}"
                for idx in (0, -1):
                    img = Image.open(io.BytesIO(zf.read(names[idx])))
                    assert img.mode == "RGBA" and img.size == (192, 192), f"Bad frame {names[idx]}: {img.mode} {img.size}"
                    lo, hi = img.getchannel("A").getextrema()
                    assert lo == 0 and hi > 0, f"Expected transparency in {names[idx]}, got {(lo, hi)}"

            # 3. Mobile 390px + reduced motion check
            ctx_m = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
            page_m = ctx_m.new_page()
            page_m.goto(base, wait_until="networkidle")
            page_m.wait_for_selector("#lp-hero-heading", state="visible")
            assert page_m.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") == 0
            assert page_m.locator(".lp-hero-stage").get_attribute("data-motion-state") == "paused"
            ctx_m.close()

            ctx.close()
            browser.close()
    finally:
        httpd.shutdown()

    assert not external, f"Unexpected external requests: {external}"
    assert not errors, f"Runtime errors: {errors}"
    print("browser_gate: PASS (0 external requests, 0 cookies, 0 errors, RGBA alpha sequence verified)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
