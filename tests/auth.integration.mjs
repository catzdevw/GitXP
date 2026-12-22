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
  granted = true;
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
      total_count: 1,
      installations: [{ id: subject, account: { id: subject } }],
    });
  assert.equal(u.pathname, `/user/installations/${subject}/repositories`);
  const repositories = granted
    ? [subject, subject + 1].map((id) => ({
        id,
        owner: { id: subject },
        visibility: "private",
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
async function signin(previous = "") {
  const { path, headers } = await begin(previous);
  await request(`${path}&code=example`, 401);
  await request(`${path}&code=example`, 400, { cookie: `__Host-gitxp-oauth=${"a".repeat(43)}` });
  await request(`${path}&code=example&error=x`, 400, headers);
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
  const first = await signin();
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
  const second = await signin(first.cookie);
  assert.notEqual(first.cookie, second.cookie);
  await request("session", 401, first);
  assert.deepEqual(await (await request("me/sources", 200, second)).json(), saved);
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
  await request("session/logout", 204, third, "POST");
  await request("session", 401, third);
  console.log(
    "GitHub authorization, session rotation, repository grants, refresh and revocation passed.",
  );
} finally {
  await app.close();
  await db.close();
}
