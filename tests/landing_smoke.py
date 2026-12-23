"""Check the two production bundles against simulated origins, with no real account."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

web = Path(__file__).resolve().parents[1] / "apps/web"
app = "https://gitxp-free-ylje.onrender.com"
home = "https://landing.example"


def exercise(browser, width, signup):
    page = browser.new_page(viewport={"width": width, "height": 840},
                            reduced_motion="reduce" if signup else "no-preference")
    page.set_default_timeout(10000)
    errors, calls = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    ready = False

    def serve(route):
        req = route.request
        url = urlsplit(req.url)
        origin = f"{url.scheme}://{url.netloc}"
        assert origin in (app, home)
        if url.path.startswith(("/health/", "/api/")):
            assert origin == app
            calls.append(url.path)
            if url.path == "/health/ready":
                assert "cookie" not in req.headers
                headers = {"Access-Control-Allow-Origin": "*"}
                if not ready:
                    return route.fulfill(content_type="text/html", body="Waking up", headers=headers)
                return route.fulfill(json={"status": "ready"}, headers=headers)
            if url.path == "/api/v1/session":
                return route.fulfill(status=401, json={})
            assert url.path == "/api/v1/auth/github/start"
            assert req.frame.url.startswith(app + "/#sign-")
            return route.fulfill(content_type="text/html", body="GitHub authorization started")
        folder = web / ("dist" if origin == app else "dist-landing")
        path = folder / (url.path.lstrip("/") or "index.html")
        assert path.is_file() and folder in path.resolve().parents
        route.fulfill(path=path)

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    page.route("**/*", serve)
    page.clock.install()
    page.goto(home)
    button("Characters").click()
    expect(page.locator("#tour")).to_be_visible()
    button("Home").click()
    start = button("Sign up with GitHub" if signup else "Sign in")
    expect(start).to_be_visible()
    assert not calls
    start.click()
    expect(page.get_by_text("Gathering", exact=False)).to_be_visible()
    expect(page.locator(".campFlame")).to_be_visible()
    motion = page.locator(".campFlame").evaluate("el => getComputedStyle(el).animationName")
    assert (motion == "none") == signup
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    button("Go back").click()
    expect(start).to_be_visible()
    page.context.set_offline(True)
    start.click()
    expect(button("Try again")).to_be_visible()
    page.context.set_offline(False)
    button("Try again").click()
    expect(page.get_by_text("This can take about a minute", exact=False)).to_be_visible(timeout=10000)
    assert len(calls) >= 3 and set(calls) == {"/health/ready"}
    page.clock.fast_forward(91000)
    expect(page.get_by_text("GitXP is taking longer", exact=False)).to_be_visible()
    ready = True
    button("Try again").click()
    page.wait_for_url(app + ("/#sign-up" if signup else "/#sign-in"))
    button("Continue with GitHub" if signup else "Sign in with GitHub").click()
    expect(page.get_by_text("GitHub authorization started")).to_be_visible()
    assert calls.count("/api/v1/auth/github/start") == 1 and not errors, errors
    page.close()
    print(f"Static home, tour, cold start, offline retry and OAuth handoff passed at {width}px")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for size in (390, 1440):
            exercise(chromium, size, size == 390)
        chromium.close()
