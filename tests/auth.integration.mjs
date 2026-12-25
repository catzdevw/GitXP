// Run only on the disposable CI database. The provider double is injected in-process.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

if (!["compose", "local"].includes(process.env.GITXP_TEST_MODE))
  throw Error("Requires isolated test database");
const { createApp } = await import(pathToFileURL(resolve("apps/api/dist/application.js")).href);
const { connectIdentity } = await import(
  pathToFileURL(resolve("packages/database/dist/index.js")).href
);
const origin = "http://localhost:4178",
  subject = randomInt(1e9, 1e11);
const secret = randomBytes(24).toString("hex");
Object.assign(process.env, {
  GITXP_ORIGIN: origin,
  GITHUB_APP_SLUG: "gitxp-test",
  GITHUB_CLIENT_ID: "test",
  GITHUB_CLIENT_SECRET: secret,
  GITXP_TOKEN_KEY: randomBytes(32).toString("hex"),
});
let githubId = subject,
  login = "first",
  challenge = "",
  refreshes = 0,
  installed = true,
  granted = true;
let removed = false,
  testDate;
const github = async (url, init) => {
  assert.equal(init.redirect, "error");
  if (url === "https://github.com/login/oauth/access_token") {
    const form = init.body;
    assert.equal(form.get("client_secret"), secret);
    if (form.has("refresh_token")) {
      refreshes++;
      assert.equal(form.get("refresh_token"), "secret-refresh");
    } else {
      assert.equal(form.get("code"), "example");
      assert.equal(form.get("redirect_uri"), `${origin}/api/v1/auth/github/callback`);
      assert.equal(
        createHash("sha256").update(form.get("code_verifier")).digest("base64url"),
        challenge,
      );
    }
    return Response.json({
      token_type: "bearer",
      access_token: "secret-access",
      refresh_token: "secret-refresh",
      expires_in: 28800,
      refresh_token_expires_in: 15897600,
    });
  }
  assert.equal(init.headers.Authorization, "Bearer secret-access");
  const u = new URL(url);
  assert.equal(u.origin, "https://api.github.com");
  if (u.pathname === "/user") return Response.json({ id: githubId, login });
  if (u.pathname === "/user/installations")
    return Response.json({
      total_count: installed ? 1 : 0,
      installations: installed
        ? [{ permissions: { metadata: "read" }, id: subject, account: { id: subject } }]
        : [],
    });
  const root = `/repos/owner/repo-${subject}`;
  if (u.pathname === root)
    return Response.json({
      id: subject,
      visibility: "public",
      private: false,
      default_branch: "main",
    });
  if (u.pathname === `${root}/pulls`) {
    const pulls = [4, 3, 2, 1].map((n) => {
      const date = new Date(Date.now() - (n === 4 ? 0 : 86400000)).toISOString();
      return {
        number: n,
        updated_at: date,
        merged_at: date,
        user: { id: subject, type: "User" },
        base: { ref: "main" },
      };
    });
    if (!testDate) testDate = pulls;
    return Response.json(removed ? [] : testDate);
  }
  if (u.pathname.startsWith(`${root}/pulls/`) && u.pathname.endsWith("/files")) {
    const n = Number(u.pathname.split("/").at(-2));
    return Response.json([
      {
        filename: n === 4 ? "api/users.ts" : n === 1 ? "README.md" : "web/page.tsx",
        patch: `+actual change ${n}`,
      },
    ]);
  }
  if (u.pathname.startsWith(`${root}/`) && /\/(reviews|issues|activity)$/.test(u.pathname))
    return Response.json([]);
  assert.equal(u.pathname, `/user/installations/${subject}/repositories`);
  const repositories = granted
    ? [subject, subject + 1, subject + 2].map((id) => ({
        id,
        owner: { id: subject },
        visibility: id === subject + 2 ? "private" : "public",
        private: id === subject + 2,
        full_name: `owner/repo-${id}`,
        default_branch: "main",
      }))
    : [];
  return Response.json({ total_count: repositories.length, repositories });
};
const app = await createApp(github);
const db = connectIdentity();
const request = async (path, status, headers = {}, method = "GET", body) => {
  const res = await fetch(`http://127.0.0.1:4178/api/v1/${path}`, {
    method,
    redirect: "manual",
    headers,
    body: body && JSON.stringify(body),
  });
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(
    res.status,
    status,
    `${path.split("?")[0]} returned ${res.status} expected ${status}`,
  );
  return res;
};
const cookie = (res, name) => {
  const value = res.headers.getSetCookie().find((x) => x.startsWith(`${name}=`));
  for (const flag of ["Secure", "HttpOnly", "Path=/", "SameSite=Lax"]) assert(value.includes(flag));
  assert(!value.includes("Domain="));
  return value.split(";")[0];
};
async function begin(previous = "") {
  const first = await request(`auth/github/start${previous ? "?intent=reauthenticate" : ""}`, 302, {
    cookie: previous,
  });
  const u = new URL(first.headers.get("location"));
  assert.equal(u.origin, "https://github.com");
  assert(!u.searchParams.has("client_secret"));
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  challenge = u.searchParams.get("code_challenge");
  return {
    path: `auth/github/callback?state=${u.searchParams.get("state")}`,
    headers: { cookie: [cookie(first, "__Host-gitxp-oauth"), previous].filter(Boolean).join("; ") },
  };
}
async function signin(previous = "", checkInvalidCallbacks = false) {
  const { path, headers } = await begin(previous);
  // Exercise invalid callbacks once per intent to stay within the real sign-in rate limit.
  if (checkInvalidCallbacks) {
    await request(`${path}&code=example`, 401);
    await request(`${path}&code=example`, 400, { cookie: `__Host-gitxp-oauth=${"a".repeat(43)}` });
    await request(`${path}&code=example&error=x`, 400, headers);
  }
  const result = await request(`${path}&code=example`, 303, headers);
  await request(`${path}&code=example`, 400, headers);
  const value = cookie(result, "__Host-gitxp");
  const session = await (await request("session", 200, { cookie: value })).json();
  assert.equal(session.handle, login);
  assert(!JSON.stringify(session).includes("secret-"));
  return {
    cookie: value,
    "X-CSRF-Token": session.csrfToken,
    origin,
    "content-type": "application/json",
  };
}
try {
  await app.listen(4178, "127.0.0.1");
  await request("session", 401);
  await request("auth/github/start?intent=reauthenticate", 401);
  await request("auth/github/start?next=https://other.example", 400);
  const denied = await begin();
  const denial = await request(`${denied.path}&error=access_denied`, 303, denied.headers);
  assert.equal(denial.headers.get("location"), "/#auth-denied");
  const first = await signin("", true);
  assert.equal((await (await request("me/overview", 200, first)).json()).settled, null);
  await request("me/disconnect", 400, first, "POST", { confirm: "NO" });
  await request("me/sources", 400, first, "PUT", { repoIds: [], expectedRevision: "0" });
  await request("me/sources", 422, { ...first, "Idempotency-Key": randomUUID() }, "PUT", {
    repoIds: [],
    expectedRevision: "0",
    scoringZone: "No/Such_Zone",
  });

  assert.equal((await (await request("me/characters", 200, first)).json()).length, 7);
  await request("session/logout", 403, { ...first, origin: "https://other.example" }, "POST");
  await request("session/logout", 403, { ...first, "X-CSRF-Token": "invalid" }, "POST");
  const catalog = await (await request("sources?limit=1", 200, first)).json();
  assert.equal(catalog.items.length, 1);
  await request(`sources?limit=1&cursor=${catalog.nextCursor}`, 200, first);
  await request(`sources?limit=1&cursor=${catalog.nextCursor}a`, 409, first);
  const select = { repoIds: [String(subject)], scoringZone: "Asia/Manila", expectedRevision: "0" };
  const write = { ...first, "Idempotency-Key": randomUUID() };
  assert.equal((await (await request("sources", 200, first)).json()).items.length, 2);
  await request("me/sources", 403, { ...write, "Idempotency-Key": randomUUID() }, "PUT", {
    ...select,
    repoIds: [String(subject + 2)],
  });
  granted = false;
  await request("me/sources", 403, write, "PUT", select);
  granted = true;
  const saved = await (await request("me/sources", 200, write, "PUT", select)).json();
  assert.equal(saved.revision, "1");
  assert.deepEqual(saved.repoIds, select.repoIds);
  assert.deepEqual(await (await request("me/sources", 200, write, "PUT", select)).json(), saved);
  await request("me/sources", 409, { ...write, "Idempotency-Key": randomUUID() }, "PUT", select);
  await request("me/sources", 409, write, "PUT", { ...select, repoIds: [] });
  await db.transaction(async (c) => {
    const row = (
      await c.query(
        "SELECT c.* FROM connection c JOIN player p USING(player_id) WHERE github_id=$1",
        [subject],
      )
    ).rows[0];
    assert(!row.sealed_tokens.includes(Buffer.from("secret-")));
    await c.query("UPDATE connection SET expires_at=now() WHERE player_id=$1", [row.player_id]);
  });
  await Promise.all([request("sources", 200, first), request("sources", 200, first)]);
  assert.equal(refreshes, 1);
  const { queue } = await import(pathToFileURL(resolve("packages/database/dist/index.js")).href);
  const { syncNext } = await import(pathToFileURL(resolve("apps/worker/dist/sync.js")).href);
  const jobs = queue();
  const run = () => syncNext(jobs, randomUUID(), github);
  const start = async (key = randomUUID()) => {
    const res = await request("syncs", 202, { ...first, "Idempotency-Key": key }, "POST");
    const body = await res.json();
    assert.equal(res.headers.get("Location"), `/api/v1/syncs/${body.id}`);
    return body.id;
  };
  const overview = async () => (await request("me/overview", 200, first)).json();
  const status = async (id) => (await request(`syncs/${id}`, 200, first)).json();
  try {
    await request("syncs", 403, { ...first, "X-CSRF-Token": "bad" }, "POST");
    await request("syncs", 400, first, "POST");
    await request(`syncs/${randomUUID()}`, 404, first);
    const key = randomUUID(),
      id = await start(key);
    assert.equal(await start(key), id);
    assert.equal(await start(), id);
    assert.equal((await status(id)).phase, "queued");
    assert.deepEqual((await Promise.all([run(), run()])).sort(), [false, true]);
    const done = await status(id);
    assert.equal(done.phase, "complete", JSON.stringify(done));
    const screen = await overview();
    assert.equal(screen.settled.player.xp, 20);
    assert.equal(screen.settled.currentStreak, 1);
    assert.equal(screen.recap.seen, false);
    assert.deepEqual(screen.recap.player, { xp: 20, fromLevel: 1, level: 2 });
    assert.deepEqual(
      screen.recap.party.map((c) => [c.slot, c.xp]),
      [
        [0, 10],
        [6, 10],
      ],
    );
    assert.ok(screen.recap.badges.includes("first-blood"));
    const seen = { version: screen.recap.version };
    await request("me/rewards/seen", 403, { ...first, "X-CSRF-Token": "wrong" }, "POST", seen);
    await request("me/rewards/seen", 409, first, "POST", { version: "9999" });
    await request("me/rewards/seen", 204, first, "POST", seen);
    await request("me/rewards/seen", 204, first, "POST", seen);
    assert.deepEqual((await overview()).recap, { ...screen.recap, seen: true });
    assert.equal(screen.settled.allocation.skills.frontend, 10);
    assert.equal(screen.settled.allocation.skills.documentation, 10);
    assert.ok(screen.settled.rewards["first-blood"]);
    assert.equal(screen.today.lanes[0].allocation[1], 20);
    const activity = await (await request("me/activity", 200, first)).json();
    assert.equal(activity.items.length, 1);
    assert.equal(activity.items[0].sources.length, 3);
    githubId = subject + 100;
    const outsider = await signin();
    await request(`syncs/${id}`, 404, outsider);
    assert.deepEqual((await (await request("me/activity", 200, outsider)).json()).items, []);
    githubId = subject;
    const proof = `me/activity/${activity.items[0].sources[0].id}/source`;
    assert.match(
      (await (await request(proof, 200, first)).json()).url,
      /^https:\/\/github.com\/owner\/repo-\d+\/pull\/[123]$/,
    );
    await start();
    await run();
    assert.equal((await overview()).settled.version, screen.settled.version);
    const failure = await start();
    granted = false;
    await run();
    assert.equal((await status(failure)).blocker, "repository_access_changed");
    await request(proof, 404, first);
    assert.equal((await overview()).settled.player.xp, 20);
    granted = true;
    removed = true;
    await start();
    await run();
    const corrected = await overview();
    assert.equal(corrected.settled.player.xp, 0);
    assert.equal(corrected.recap.player.xp, -20);
    assert.deepEqual(corrected.recap.badges, []);
    assert.equal(corrected.settled.currentStreak, 0);
    assert.ok(corrected.settled.rewards["first-blood"]);
    console.log(
      "Verified sync, coalescing, replay, provisional XP, withdrawals, access and permanent rewards",
    );
  } finally {
    await jobs.close();
  }

  await db.transaction(async (c) => {
    await c.query(
      "UPDATE app_session SET authenticated_at=now()-interval '6 minutes' WHERE player_id=(SELECT player_id FROM player WHERE github_id=$1)",
      [subject],
    );
  });
  await request("me/disconnect", 403, first, "POST", { confirm: "DISCONNECT" });
  const mismatch = await begin(first.cookie);
  githubId++;
  await request(`${mismatch.path}&code=example`, 403, mismatch.headers);
  githubId = subject;
  login = "renamed";
  const second = await signin(first.cookie, true);
  assert.notEqual(first.cookie, second.cookie);
  await request("session", 401, first);
  assert.deepEqual(await (await request("me/sources", 200, second)).json(), saved);
  await request("syncs", 429, { ...second, "Idempotency-Key": randomUUID() }, "POST");
  await request("me/disconnect", 204, second, "POST", { confirm: "DISCONNECT" });
  await request("session", 401, second);
  await request("me/characters", 401, second);
  await db.transaction(async (c) => {
    const row = (
      await c.query(
        "SELECT count(*) AS n FROM connection JOIN player USING(player_id) WHERE github_id=$1",
        [subject],
      )
    ).rows[0];
    assert.equal(row.n, "0");
  });
  const third = await signin();
  assert.equal((await (await request("me", 200, third)).json()).githubId, String(subject));
  const restored = await (await request("me/sources", 200, third)).json();
  await request("me/sources", 200, { ...third, "Idempotency-Key": randomUUID() }, "PUT", {
    ...select,
    expectedRevision: restored.revision,
  });
  const lease = queue();
  try {
    // A different player earns a real grant from 18 closed shipping days.
    githubId = subject + 150;
    const advanced = await signin();
    await request(
      "me/sources",
      200,
      { ...advanced, "Idempotency-Key": randomUUID() },
      "PUT",
      select,
    );
    removed = false;
    testDate = Array.from({ length: 18 }, (_, i) => {
      const date = new Date(Date.now() - (i + 1) * 86400000).toISOString();
      return {
        number: i + 100,
        updated_at: date,
        merged_at: date,
        user: { id: githubId, type: "User" },
        base: { ref: "main" },
      };
    });
    await request("syncs", 202, { ...advanced, "Idempotency-Key": randomUUID() }, "POST");
    await syncNext(lease, randomUUID(), github);
    const reward = (await (await request("me/overview", 200, advanced)).json()).recap;
    assert.equal(reward.player.xp, 360);
    assert.deepEqual(reward.party[0].unlocked, ["adept"]);
    const badges = await (await request("me/badges", 200, advanced)).json();
    assert.equal(badges.length, 15);
    assert.ok(badges.find((b) => b.id === "frontend-mage").earnedOn);
    const slot = "me/characters/frontend-mage";
    const detail = async (who) => (await request(slot, 200, who)).json();
    assert.deepEqual(
      (await detail(advanced)).forms.map((f) => f.unlocked),
      [true, true, false, false],
    );
    await request("me/characters/unknown", 404, advanced);
    const path = `${slot}/equipment`;
    const gear = { tier: "adept", expectedRevision: "1" };
    const key = { ...advanced, "Idempotency-Key": randomUUID() };
    await request(path, 403, { ...key, origin: "https://example.org" }, "PUT", gear);
    await request(path, 400, key, "PUT", { ...gear, xp: 9999 });
    await request(path, 403, key, "PUT", { ...gear, tier: "mythic" });
    await request(path, 403, { ...third, "Idempotency-Key": randomUUID() }, "PUT", gear);
    const equip = async () => (await request(path, 200, key, "PUT", gear)).json();
    const [a, b] = await Promise.all([equip(), equip()]);
    assert.deepEqual(a, b);
    assert.equal(a.wardrobeRevision, "2");
    assert.equal(a.equipped, "adept");
    await request(path, 409, key, "PUT", { tier: "initiate", expectedRevision: "2" });
    await request(path, 409, { ...advanced, "Idempotency-Key": randomUUID() }, "PUT", gear);
    assert.deepEqual((await detail(advanced)).character, a);
    assert.equal((await detail(third)).character.equipped, "initiate");
    console.log(
      "Verified reward recap, permanent grants, wardrobe isolation, revisions and retries",
    );
    // Exercise a lease under another account to check the stale-publication guard.
    githubId = subject + 200;
    const fresh = await signin();
    await request("me/sources", 200, { ...fresh, "Idempotency-Key": randomUUID() }, "PUT", select);
    await request("syncs", 202, { ...fresh, "Idempotency-Key": randomUUID() }, "POST");
    const job = await lease.claim(randomUUID());
    assert.ok(job);
    await request("me/disconnect", 204, fresh, "POST", { confirm: "DISCONNECT" });
    await assert.rejects(lease.guard(job), /Stale lease/);
    await assert.rejects(lease.finish(job, []), /Obsolete scan/);
  } finally {
    await lease.close();
  }
  await request("session/logout", 204, third, "POST");
  await request("session", 401, third);

  githubId = subject + 300;
  installed = false;
  const newbie = await signin();
  assert.equal((await (await request("session", 200, newbie)).json()).onboardingRequired, true);
  const empty = await (await request("sources", 200, newbie)).json();
  assert.equal(empty.access, "installation_required");
  assert.deepEqual(empty.items, []);
  const skipKey = { ...newbie, "Idempotency-Key": randomUUID() };
  const skip = { ...select, repoIds: [] };
  const skipped = await (await request("me/sources", 200, skipKey, "PUT", skip)).json();
  assert.deepEqual(skipped.repoIds, []);
  assert.equal(skipped.scoringZone, select.scoringZone);
  assert.deepEqual(await (await request("me/sources", 200, skipKey, "PUT", skip)).json(), skipped);
  await request("session/logout", 204, newbie, "POST");
  const returning = await signin();
  assert.equal((await (await request("session", 200, returning)).json()).onboardingRequired, false);
  assert.deepEqual(await (await request("me/sources", 200, returning)).json(), skipped);
  await request("syncs", 409, { ...returning, "Idempotency-Key": randomUUID() }, "POST");
  const add = { ...select, expectedRevision: skipped.revision };
  const addKey = { ...returning, "Idempotency-Key": randomUUID() };
  await request("me/sources", 403, addKey, "PUT", add);
  installed = true;
  const added = await (await request("me/sources", 200, addKey, "PUT", add)).json();
  assert.deepEqual(added.repoIds, select.repoIds);
  assert.equal(added.scoringZone, skipped.scoringZone);
  await request("session/logout", 204, returning, "POST");
  console.log("Verified optional onboarding, sign-in persistence and later repository access.");
  console.log(
    "GitHub authorization, session rotation, repository grants, refresh and revocation passed.",
  );
} finally {
  await app.close();
  await db.close();
}
