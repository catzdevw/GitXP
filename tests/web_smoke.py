"""Optional Chromium smoke test. Run after building apps/web with Python Playwright installed."""
import os
import datetime
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 860})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/api/**", lambda route: route.fulfill(status=401, body=""))
    find = page.locator

    def visit(path):
        page.goto(base + "#" + path)
        page.wait_for_function("document.querySelector('main h1') && !document.querySelector('.uLoad')")
        page.wait_for_timeout(80)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, path)

    def click(text):
        page.get_by_role("button", name=text, exact=True).click()

    visit("home")
    expect(find("#party button")).to_have_count(7)
    click("Characters")
    expect(find("#earned")).to_have_text("Class preview")
    expect(find("#liveArt svg")).to_have_count(1)
    page.keyboard.press("ArrowRight")
    expect(find("#tourName")).to_have_text("Backend Knight")
    # Exercise the existing read-only integration without a database or credentials.
    page.unroute("**/api/**")
    ids = ["frontend-mage", "backend-knight", "database-golem", "devops-ranger",
           "testing-alchemist", "security-sentinel", "documentation-bard"]
    rows = [{"classId": name, "skill": name.split("-")[0], "progress": {"xp": 324},
             "unlocked": ["initiate", "adept"], "equipped": "adept"} for name in ids]
    page.route("**/api/**", lambda route: route.fulfill(json=rows))
    page.route("**/api/**", lambda route: route.fulfill(status=503, body=""), times=1)
    visit("character-2")
    click("Retry progress")
    expect(find("#earned")).to_contain_text("324 XP")
    for i in range(7):
        find("#members button").nth(i).click()
        expect(find("#tag")).to_have_text("Adept")
        for tier in range(4):
            find("#looks button").nth(tier).click()
            expect(find("#looks button").nth(tier)).to_have_attribute("aria-pressed", "true")
            expect(find("#liveArt svg")).to_have_count(1)
            expect(find("#liveArt parsererror")).to_have_count(0)
    base+="?demo=1"
    visit("sign-up")
    click("Continue with GitHub")
    find("#result").select_option("Access declined")
    click("Continue demo")
    expect(find("[role=alert]")).to_contain_text("Access declined")
    click("Try again")
    click("Continue demo")
    click("Continue")
    expect(find(".goRow .cta")).to_be_disabled()
    find(".grantSelect").select_option("pending")
    click("Simulate approval")
    find(".find input").fill("no-matches")
    click("Clear search")
    find(".pick").first.click()
    click("Review setup")
    find(".summary select").select_option("partial")
    click("Start first sync")
    page.reload()
    click("Retry sync")
    expect(find(".partyDone")).to_contain_text("20 XP")
    click("Go to dashboard")
    expect(find(".focusCard")).to_contain_text("20 XP total")
    visit("account")
    click("Sign out")
    click("Confirm sign out")
    click("Sign in")
    click("Sign in with GitHub")
    click("Continue demo")
    expect(find(".focusCard")).to_contain_text("1,935 XP total")
    find("#rangeD").select_option("30")
    expect(find(".plotDay")).to_have_count(30)
    click("Activity")
    find(".filters select").first.select_option("Pending")
    expect(find(".eventRow")).to_have_count(2)
    find(".eventRow").first.click()
    page.keyboard.press("Escape")
    click("Achievements")
    expect(find(".medal")).to_have_count(15)
    find(".toolset select").select_option("Unlocked")
    expect(find(".medal")).to_have_count(5)
    find(".medal").first.click()
    find("dialog").get_by_role("button", name="Replay").click()
    page.keyboard.press("Escape")
    click("Inventory")
    find("#formsGrid button").last.click()
    expect(find("#applyC")).to_be_disabled()
    find("#formsGrid button").first.click()
    click("Equip Initiate")
    page.reload()
    expect(find(".wRequirement")).to_contain_text("Initiate is equipped")
    click("Item gallery")
    expect(find(".collectible")).to_have_count(6)
    click("Mina Reyes, developer profile")
    click("Choose featured character")
    find(".leadList button").last.click()
    expect(find(".nameP")).to_contain_text("Documentation Bard")
    click("Share profile")
    click("Select all")
    click("Review visitor view")
    with page.expect_download() as pending:
        click("Download SVG")
    card = pending.value.path().read_text()
    assert "1,035 XP" in card and "data:image/svg+xml;base64," in card
    assert all(value not in card for value in ["1,935", "quest-api", "field-notes", "/assets/"])
    click("Confirm public preview")
    click("Visitor view")
    page.keyboard.press("Escape")
    click("Unpublish")
    click("Withdraw preview")
    click("Preferences")
    click("Moonlight")
    page.get_by_role("switch").click()
    page.reload()
    expect(find("#dash.night.still")).to_be_visible()
    visit("character-0")
    expect(find("#liveArt img")).to_be_visible()
    expect(find("#motionToggle")).to_be_disabled()
    visit("connection")
    click("Disconnect")
    click("Confirm disconnect")
    visit("activity")
    expect(find(".dBlank")).to_contain_text("Activity hidden")
    visit("sharing")
    expect(find(".blankP")).to_contain_text("Sharing unavailable")
    visit("connection")
    click("Reconnect")
    click("Simulate reconnection")
    expect(find(".statusP")).to_have_text("Connected")
    visit("dashboard")
    click("Demo options")
    find("#mode").select_option("empty")
    click("Apply demo")
    expect(find(".focusCard")).to_contain_text("0 XP total")
    visit("account")
    click("Delete account")
    click("Verify sample account")
    expect(find("dialog .cta")).to_be_disabled()
    find("#confirm").fill("DELETE")
    click("Delete demo account")
    expect(find("#home")).to_be_visible()
    visit("profile")
    expect(find("#uError")).to_contain_text("Sign in again")
    visit("unknown")
    expect(find("#uError")).to_contain_text("404")
    assert not errors, errors
    print(f"All eight flows passed at {width}px", flush=True)
    page.close()


def connected(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 900})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    ids = ["frontend-mage", "backend-knight", "database-golem", "devops-ranger",
           "testing-alchemist", "security-sentinel", "documentation-bard"]
    done = False
    selection = {"repoIds": [], "scoringZone": None, "historyFloor": None, "revision": "0"}
    repos = []
    job = {"id": "import", "phase": "delayed", "pollAfterSeconds": 1,
           "blocker": "github_rate_limited" if width < 600 else "github_unavailable",
           "coverage": {"gaps": [{"source": "pr", "fromDate": "2026-09-24", "toDate": "2026-12-22"}]}}

    def respond(route):
        nonlocal done
        request = route.request
        path = request.url.split("/api/v1/")[-1]
        rows = [{"classId": name, "skill": name.split("-")[0], "progress": {"xp": 20 if done and not i else 0},
                 "unlocked": ["initiate"], "equipped": "initiate"} for i, name in enumerate(ids)]
        snapshot = {"player": {"xp": 20}, "allocation": {"general": 0}, "currentStreak": 1,
                    "bestStreak": 1, "throughDate": "2026-12-21", "characters": rows,
                    "rewards": {"first-blood": "2026-12-21"}}
        lane = {"day": "2026-12-21", "lane": "ship", "amount": 20,
                "allocation": [20, 0, 0, 0, 0, 0, 0, 0], "sources": [{"kind": "pr", "id": "a"}]}
        if path == "me/sources" and request.method == "PUT":
            assert request.headers["x-csrf-token"] == "fixture" and request.headers["idempotency-key"]
            body = request.post_data_json
            assert body["expectedRevision"] == selection["revision"]
            assert body["scoringZone"] == "Asia/Manila"
            assert body["repoIds"] == (["1"] if repos else [])
            selection.update(repoIds=body["repoIds"], scoringZone=body["scoringZone"],
                             historyFloor="2026-09-24", revision=str(int(selection["revision"]) + 1))
        if path == "syncs":
            assert selection["repoIds"]
            assert request.method == "POST" and request.headers["x-csrf-token"] == "fixture"
            assert request.headers["idempotency-key"]
        if path == "syncs/import":
            job.update(phase="complete", pollAfterSeconds=None, blocker=None, coverage={"gaps": []})
            done = True
        payload = {
            "session": {"handle": "player", "csrfToken": "fixture",
                        "expiresAt": (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=1)).isoformat(), "onboardingRequired": selection["scoringZone"] is None},
            "me/sources": selection,
            "sources?limit=100": {"items": repos, "nextCursor": None,
                                  "access": "ready" if repos else "installation_required",
                                  "installationUrl": "https://github.com/apps/gitxp-test/installations/new"},
            "me/overview": {"settled": snapshot if done else None, "lastSync": job if done else None,
                            "today": {"day": "2026-12-22", "lanes": [lane]} if done else None},
            "me/characters": rows, "syncs": job, "syncs/import": job,
            "me/activity": {"items": [lane], "nextCursor": None}
        }
        route.fulfill(json=payload[path])

    page.route("**/api/**", respond)
    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    page.goto(base + "#setup")
    page.locator("#tz").select_option("Asia/Manila")
    button("Continue").click()
    expect(page.get_by_text("Select only public repositories", exact=False)).to_be_visible()
    expect(page.get_by_text("No repositories available")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    button("Skip for now").click()
    expect(page.get_by_text("No repositories selected", exact=True)).to_be_visible()
    expect(page.get_by_text("Disable every repository")).to_have_count(0)
    button("Back").click()
    assert selection["revision"] == "0"
    button("Skip for now").click()
    button("Finish setup").click()
    expect(page.get_by_text("No settled XP yet", exact=True)).to_be_visible()
    page.reload()
    expect(button("Select repositories")).to_be_visible()
    expect(button("Sync GitHub")).to_have_count(0)
    assert selection["revision"] == "1" and selection["repoIds"] == []
    button("Select repositories").click()
    expect(page.get_by_text("Select only public repositories", exact=False)).to_be_visible()
    expect(page.get_by_text("No repositories available")).to_be_visible()
    expect(button("Skip for now")).to_have_count(0)
    repos.append({"repoId": "2", "name": "player/hidden", "visibility": "private"})
    repos.append({"repoId": "1", "name": "player/first", "visibility": "public"})
    button("Check again").click()
    page.get_by_text("player/first").click()
    expect(page.get_by_text("player/hidden")).to_have_count(0)
    button("Review setup").click()
    button("Save selection").click()
    expect(button("Manage repositories")).to_be_visible()
    assert selection["revision"] == "2" and selection["repoIds"] == ["1"]
    page.goto(base + "#dashboard")
    page.get_by_role("button", name="Sync GitHub").click()
    expect(page.get_by_text("Incomplete pull request history", exact=False)).to_be_visible()
    expect(page.get_by_text("request limit" if width < 600 else "couldn’t finish reading", exact=False)).to_be_visible()
    expect(page.get_by_text("Today · provisional")).to_be_visible()
    expect(page.get_by_text("Incomplete pull request history", exact=False)).to_have_count(0)
    expect(page.get_by_text("20 XP total", exact=True)).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button", name="View activity").click()
    expect(page.get_by_text("XP history")).to_be_visible()
    page.get_by_text("1 verified source").click()
    expect(page.get_by_text("Pull request 1")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    page.close()



def rewards(browser, base, width):
    reduced = width < 600
    page = browser.new_page(viewport={"width": width, "height": 900},
                            reduced_motion="reduce" if reduced else "no-preference")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    ids = ["frontend-mage", "backend-knight", "database-golem", "devops-ranger",
           "testing-alchemist", "security-sentinel", "documentation-bard"]
    rows = [{"classId": name, "skill": name.split("-")[0], "progress": {"xp": [330, 10, 0, 0, 0, 0, 20][i]},
             "unlocked": ["initiate"] if i else ["initiate", "adept"], "equipped": "initiate",
             "wardrobeRevision": "1"} for i, name in enumerate(ids)]
    recap = {"seen": False, "version": "8", "player": {"fromLevel": 9, "level": 10, "xp": 40},
             "general": 0, "badges": ["frontend-mage"], "party": [
                 {"slot": 0, "xp": 10, "fromLevel": 9, "level": 10, "unlocked": ["adept"]},
                 {"slot": 1, "xp": 10, "fromLevel": 1, "level": 1, "unlocked": []},
                 {"slot": 6, "xp": 20, "fromLevel": 1, "level": 2, "unlocked": []}]}
    snapshot = {"player": {"xp": 360}, "allocation": {"general": 0}, "currentStreak": 17,
                "bestStreak": 17, "throughDate": "2026-12-21", "characters": rows,
                "rewards": {"first-blood": "2026-12-05", "frontend-mage": "2026-12-21"}}
    def respond(route):
        req = route.request
        path = req.url.split("/api/v1/")[-1]
        if req.method != "GET":
            assert req.headers["x-csrf-token"] == "fixture"
        if path == "me/rewards/seen":
            assert req.method == "POST" and req.post_data_json == {"version": "8"} and not recap["seen"]
            recap["seen"] = True
            route.fulfill(status=204)
            return
        if path == "me/characters/frontend-mage/equipment":
            assert req.method == "PUT" and req.headers["idempotency-key"]
            assert req.post_data_json == {"tier": "adept", "expectedRevision": "1"}
            rows[0].update(equipped="adept", wardrobeRevision="2")
            route.fulfill(json=rows[0])
            return
        route.fulfill(json={
            "session": {"handle": "player", "csrfToken": "fixture", "onboardingRequired": False,
                        "expiresAt": (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=1)).isoformat()},
            "me/sources": {"repoIds": ["1"], "scoringZone": "Asia/Manila", "historyFloor": "2026-09-24"},
            "me/overview": {"settled": snapshot, "lastSync": {"phase": "complete", "id": "8"},
                            "recap": recap, "today": {"day": "2026-12-22", "lanes": []}}
        }[path])
    page.route("**/api/**", respond)
    page.goto(base + "#dashboard")
    page.get_by_role("button", name="View rewards").click()
    sheet = page.get_by_role("dialog")
    expect(sheet.get_by_text("Adept unlocked")).to_be_visible()
    expect(sheet.get_by_text("Frontend Mage Crest")).to_be_visible()
    if reduced:
        expect(sheet.locator(".rewardStill")).to_be_visible()
        expect(sheet.locator("#liveArt")).to_have_count(0)
    else:
        expect(sheet.locator("#liveArt svg")).to_be_visible()
        sheet.get_by_role("button", name="Pause").click()
        sheet.get_by_role("button", name="Replay").click()
    assert sheet.evaluate("el => el.scrollWidth <= el.clientWidth")
    sheet.get_by_role("button", name="Documentation Bard").click()
    expect(sheet.locator(".rewardPortrait strong")).to_have_text("Documentation Bard")
    sheet.get_by_role("button", name="Adept unlocked").click()
    sheet.get_by_role("button", name="Open wardrobe").click()
    page.locator("#formsGrid button").nth(2).click()
    expect(page.locator("#applyC")).to_be_disabled()
    page.locator("#formsGrid button").nth(1).click()
    page.get_by_role("button", name="Equip Adept").click()
    expect(page.locator("#applyC")).to_have_text("Equipped")
    page.reload()
    expect(page.locator("#formsGrid button").nth(1)).to_have_attribute("aria-pressed", "true")
    page.goto(base + "#dashboard")
    page.get_by_role("button", name="Review settlement").click()
    sheet.get_by_role("button", name="Done").click()
    assert recap["seen"] and not errors, errors
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    print(f"Settled rewards and persistent wardrobe passed at {width}px")
    page.close()


if __name__ == "__main__":
    dist = Path(__file__).resolve().parents[1] / "apps/web/dist"
    assert (dist / "index.html").exists(), "Build apps/web first"
    handler = partial(Static, directory=str(dist))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for width in (1440, 390):
            rewards(browser, f"http://127.0.0.1:{server.server_port}/", width)
            connected(browser, f"http://127.0.0.1:{server.server_port}/", width)
            exercise(browser, f"http://127.0.0.1:{server.server_port}/", width)
        browser.close()
        server.shutdown()
