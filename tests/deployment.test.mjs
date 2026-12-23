import assert from "node:assert/strict";
import { test } from "node:test";
import { deploy } from "../ops/render/deploy.mjs";
import { databaseOptions, incident, validateHosted } from "../packages/database/dist/deployment.js";

const stage = {
  DB_HOST: "dpg-demo-a.singapore-postgres.render.com",
  DB_TLS: "verify-full",
  DB_NAME: "gitxp_staging",
  GITXP_REVISION: "1".repeat(40),
  GITXP_ENV: "staging",
  GITXP_TOKEN_KEY: "f".repeat(64),
};
const api = {
  ...stage,
  API_DB_PASSWORD: "a".repeat(32),
  AUTH_DB_PASSWORD: "b".repeat(32),
  GITHUB_CLIENT_ID: "test",
  GITHUB_CLIENT_SECRET: "secret",
  GITHUB_APP_SLUG: "gitxp-test",
  GITXP_ORIGIN: "https://test.example",
};
test("hosted services require isolated credentials, release, verified DB TLS and HTTPS", () => {
  validateHosted("api", api);
  const worker = { ...stage, WORKER_DB_PASSWORD: "w".repeat(32) };
  validateHosted("worker", worker);
  validateHosted("api", {});
  assert.throws(() => validateHosted("worker", { ...worker, GITHUB_CLIENT_SECRET: "secret" }));
  assert.throws(() => validateHosted("worker", { RENDER: "true" }));
  for (const wrong of [
    { DB_NAME: "gitxp_production" },
    { DB_HOST: "dpg-internal-a" },
    { DB_HOST: "dpg-demo-a.region.render.com.example" },
    { DB_TLS: "render-internal" },
    { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
    { DB_PORT: "5433" },
    { DB_TLS: "" },
    { GITXP_REVISION: "local" },
    { GITXP_ORIGIN: "http://example.com" },
    { AUTH_DB_PASSWORD: api.API_DB_PASSWORD },
    { MIGRATION_DB_PASSWORD: "admin" },
    { WORKER_DB_PASSWORD: "leak" },
  ])
    assert.throws(() => validateHosted("api", { ...api, ...wrong }));
  assert.equal(databaseOptions("api", { API_DB_PASSWORD: "local" }).ssl, false);
  assert.equal(
    databaseOptions("api", { API_DB_PASSWORD: "local", DB_TLS: "verify-full" }).ssl,
    true,
  );
});
test("alerts send only a fixed incident and release metadata once per minute", async () => {
  const events = [];
  const send = async (url, init) => {
    events.push([url, init.body]);
    return new Response();
  };
  const env = { ...api, SENTRY_DSN: "https://abc@o123.ingest.us.sentry.io/42" };
  await incident("api_unavailable", send, env);
  await incident("api_unavailable", send, env);
  await incident("worker_unavailable", send, {
    ...env,
    SENTRY_DSN: "https://abc@other.example/42",
  });
  assert.equal(events.length, 1);
  assert.equal(events[0][0], "https://o123.ingest.us.sentry.io/api/42/envelope/");
  const event = JSON.parse(events[0][1].split("\n")[2]);
  assert.deepEqual(Object.keys(event).sort(), [
    "environment",
    "event_id",
    "level",
    "message",
    "platform",
    "release",
  ]);
  assert.equal(event.message, "api_unavailable");
});

const env = {
  GITXP_ENV: "staging",
  RENDER_WEB_ID: "srv-api",
  RENDER_WORKER_ID: "srv-worker",
  RENDER_API_KEY: "private",
  GITHUB_SHA: stage.GITXP_REVISION,
  GITXP_ORIGIN: api.GITXP_ORIGIN,
  IMAGE_DIGEST: `sha256:${"e".repeat(64)}`,
};
function mock(mode) {
  const requests = [],
    posts = [],
    probes = [];
  async function send(url, init) {
    requests.push([url, init]);
    const { pathname, origin } = new URL(url);
    if (origin === api.GITXP_ORIGIN) {
      probes.push(pathname);
      return Response.json({
        status: "ready",
        revision: mode === pathname ? "old" : env.GITHUB_SHA,
      });
    }
    const web = pathname.includes("srv-api");
    if (init.method === "POST") {
      posts.push([pathname, JSON.parse(init.body)]);
      return Response.json({ id: "dep-test" });
    }
    if (pathname.endsWith("dep-test"))
      return Response.json({
        status: mode === "failed" ? "update_failed" : mode === "stuck" ? "queued" : "live",
      });
    return Response.json({
      type: web ? "web_service" : "background_worker",
      name: web
        ? "gitxp-staging-web"
        : mode === "mixed"
          ? "gitxp-production-worker"
          : "gitxp-staging-worker",
    });
  }
  return { requests, posts, probes, run: () => deploy(env, send, async () => {}) };
}
test("release pins the same digest and keeps provider credentials out of health checks", async () => {
  const m = mock();
  await m.run();
  assert.deepEqual(
    m.posts,
    ["api", "worker"].map((role) => [
      `/v1/services/srv-${role}/deploys`,
      { imageUrl: `ghcr.io/catzdevw/gitxp@${env.IMAGE_DIGEST}` },
    ]),
  );
  assert.deepEqual(m.probes, ["/health/ready", "/health/worker", "/health/ready"]);
  for (const [url, init] of m.requests) {
    assert.equal(init.redirect, "error");
    assert.equal(
      init.headers?.Authorization,
      new URL(url).origin === "https://api.render.com" ? "Bearer private" : undefined,
    );
  }
});
test("release stops on wrong environment, failed deploy, timeout or stale web/worker", async () => {
  for (const [mode, count, reason] of [
    ["mixed", 0, /environment/],
    ["failed", 1, /stopped/],
    ["stuck", 1, /timed out/],
    ["/health/ready", 1, /revision/],
    ["/health/worker", 2, /revision/],
  ]) {
    const m = mock(mode);
    await assert.rejects(m.run, reason);
    assert.equal(m.posts.length, count);
  }
});
