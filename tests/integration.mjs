// Synthetic identities exist only in an isolated test database. No HTTP test login.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";

const compose = process.env.GITXP_TEST_MODE === "compose";
if (!compose && process.env.GITXP_TEST_MODE !== "local")
  throw new Error("Select an isolated GITXP_TEST_MODE: compose or local");
const url = `http://127.0.0.1:${process.env.PORT || 3000}`;
const route = "/api/v1/me/characters";
function sql(input) {
  const args = ["-XqAt", "-v", "ON_ERROR_STOP=1"];
  return execFileSync(
    compose ? "docker" : "psql",
    compose
      ? ["compose", "exec", "-T", "db", "psql", "-U", "postgres", "-d", "gitxp", ...args]
      : args,
    { input, encoding: "utf8" },
  ).trim();
}
function fixture() {
  const token = randomBytes(32).toString("hex");
  const digest = createHash("sha256").update(token).digest("hex");
  const id = randomUUID();
  const github = BigInt(`0x${randomBytes(7).toString("hex")}`);
  return {
    id,
    token,
    query: `
  INSERT INTO player(player_id,github_id,handle) VALUES('${id}',${github},'test-only');
  INSERT INTO app_session(player_id,digest,expires_at)
   VALUES('${id}',decode('${digest}','hex'),now()+interval '10 minutes');`,
  };
}
async function read(token, status) {
  const response = await fetch(url + route, {
    headers: token ? { cookie: `__Host-gitxp=${token}` } : {},
  });
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert(response.headers.has("x-request-id"));
  const data = await response.json();
  if (status === 401) assert.equal(data.code, "authentication_required");
  return data;
}
for (const path of ["/", "/health/live", "/health/ready"])
  assert.equal((await fetch(url + path)).status, 200);
assert.equal((await fetch(`${url + route}?player_id=other`)).status, 400);
await read(null, 401);
const a = fixture(),
  b = fixture(),
  version = randomUUID();
sql(`BEGIN; SET LOCAL ROLE gxp_owner; SET LOCAL search_path=gitxp,pg_catalog;
 ${a.query}
 ${b.query}
 INSERT INTO ruleset VALUES('${version}','test','test',now());
 INSERT INTO snapshot(player_id,version,input_revision,access_epoch,job_id,rules,
   through_day,balances,last_active,last_run,best_run)
 VALUES('${a.id}',1,1,1,gen_random_uuid(),'${version}',current_date-1,
   ARRAY[324,0,0,0,0,0,0,0],current_date-1,1,1);
 UPDATE player SET active_version=1,input_revision=1 WHERE player_id='${a.id}';
 INSERT INTO form_grant VALUES('${a.id}',1,'adept',1,current_date-1);
 UPDATE equipment SET tier='adept', revision=2 WHERE player_id='${a.id}' AND skill_id=1;
 COMMIT;`);
try {
  await Promise.all(
    Array.from({ length: 16 }, async (_, i) => {
      const first = i % 2 === 0;
      const rows = await read(first ? a.token : b.token, 200);
      assert.equal(rows.length, 7);
      assert.equal(rows[0].classId, "frontend-mage");
      assert.equal(rows[0].progress.level, first ? 10 : 1);
      assert.equal(rows[0].progress.xp, first ? 324 : 0);
      assert.deepEqual(rows[0].unlocked, first ? ["initiate", "adept"] : ["initiate"]);
      assert.equal(rows[0].equipped, first ? "adept" : "initiate");
      assert.equal(rows[0].wardrobeRevision, first ? "2" : "1");
      assert(!JSON.stringify(rows).includes(a.id));
    }),
  );
  const overview = await (
    await fetch(`${url}/api/v1/me/overview`, { headers: { cookie: `__Host-gitxp=${a.token}` } })
  ).json();
  assert.equal(overview.settled.player.xp, 324);
  assert.equal(overview.settled.characters[0].equipped, "adept");
  assert.equal(overview.settled.allocation.skills.frontend, 324);
  assert.match(overview.settled.throughDate, /^\d{4}-\d{2}-\d{2}$/);
  sql(`UPDATE gitxp.app_session SET revoked_at=now() WHERE player_id='${a.id}'`);
  await read(a.token, 401);
  await read(randomUUID(), 401);
  await read(b.token, 200);
  // In this isolated instance the OAuth budget is unused. No provider call is made.
  const attempt = () => fetch(`${url}/api/v1/auth/github/start?intent=invalid`);
  for (let index = 0; index < 60; index++) {
    const response = await attempt();
    assert.equal(response.status, 400);
    await response.body?.cancel();
  }
  const limited = await attempt();
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("cache-control"), "no-store");
  assert.match(limited.headers.get("retry-after"), /^(?:[1-9]|[1-5][0-9]|60)$/);
  assert.equal((await limited.json()).code, "rate_limited");
  await read(b.token, 200);
  console.log("Passed static serving, health, owner isolation, progression and revocation");
} finally {
  sql(`BEGIN; SET LOCAL ROLE gxp_owner;
 DELETE FROM gitxp.player WHERE player_id IN ('${a.id}','${b.id}');
 DELETE FROM gitxp.ruleset WHERE version='${version}'; COMMIT;`);
}
