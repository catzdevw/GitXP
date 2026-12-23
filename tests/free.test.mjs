import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { databaseOptions } from "../packages/database/dist/deployment.js";
import { environments, supervise } from "../scripts/free.mjs";

const env = {
  GITXP_ENV: "free",
  RENDER_EXTERNAL_URL: "https://gitxp-free.onrender.com",
  RENDER_GIT_COMMIT: "1".repeat(40),
  DB_TLS: "verify-full",
  DB_HOST: "ep-demo-01.c-2.ap-southeast-1.aws.neon.tech",
  DB_NAME: "gitxp_free",
  API_DB_PASSWORD: "a".repeat(40),
  AUTH_DB_PASSWORD: "b".repeat(40),
  WORKER_DB_PASSWORD: "c".repeat(40),
  GITXP_TOKEN_KEY: "d".repeat(64),
  GITHUB_APP_SLUG: "gitxp-demo",
  GITHUB_CLIENT_ID: "test",
  GITHUB_CLIENT_SECRET: "test-secret",
  PORT: "10000",
  SENTRY_DSN: "https://abc@o123.ingest.us.sentry.io/42",
  UNRELATED_SECRET: "unused",
};
test("free deployment uses the assigned URL, release and separate service credentials", () => {
  const { api, worker } = environments(env);
  assert.equal(api.SENTRY_DSN, env.SENTRY_DSN);
  assert.equal(worker.SENTRY_DSN, env.SENTRY_DSN);
  assert.equal(api.PORT, "10000");
  assert.equal(api.GITXP_ORIGIN, env.RENDER_EXTERNAL_URL);
  assert.equal(api.GITXP_REVISION, env.RENDER_GIT_COMMIT);
  assert.equal(worker.GITXP_REVISION, api.GITXP_REVISION);
  assert.equal(databaseOptions("api", api).ssl, true);
  assert.equal(databaseOptions("worker", worker).user, "gitxp_worker");
  for (const key of [
    "API_DB_PASSWORD",
    "AUTH_DB_PASSWORD",
    "GITHUB_CLIENT_SECRET",
    "UNRELATED_SECRET",
  ])
    assert.equal(key in worker, false);
  for (const key of ["WORKER_DB_PASSWORD", "UNRELATED_SECRET"]) assert.equal(key in api, false);
});
test("free mode refuses pooled hosts, mixed databases, insecure TLS and privileged logins", () => {
  for (const invalid of [
    { DB_HOST: "ep-test-pooler.region.aws.neon.tech" },
    { DB_HOST: "other.invalid" },
    { DB_HOST: "ep-a.b.neon.tech.example" },
    { DB_TLS: "render-internal" },
    { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
    { DB_NAME: "gitxp_production" },
    { DATABASE_URL: "sensitive" },
    { MIGRATION_DB_PASSWORD: "privileged" },
    { WORKER_DB_PASSWORD: env.AUTH_DB_PASSWORD },
    { GITHUB_CLIENT_SECRET: "" },
    { RENDER_GIT_COMMIT: "local" },
    { RENDER_EXTERNAL_URL: "http://untrusted.invalid" },
  ])
    assert.throws(() => environments({ ...env, ...invalid }));
});
test("free container forwards shutdown and fails if either service exits", () => {
  for (const reason of ["stop", "api", "worker"]) {
    const signals = new EventEmitter();
    const children = [],
      killed = [];
    supervise(
      env,
      (_, args) => {
        const child = new EventEmitter();
        child.kill = (signal) => killed.push([args[0], signal]);
        children.push(child);
        return child;
      },
      signals,
    );
    assert.equal(children.length, 2);
    if (reason === "stop") signals.emit("SIGTERM");
    else children[reason === "api" ? 0 : 1].emit("exit", 1);
    assert.equal(signals.exitCode, reason === "stop" ? 0 : 1);
    assert.equal(killed.length, reason === "stop" ? 2 : 1);
    for (const [path, signal] of killed) {
      assert.equal(signal, "SIGTERM");
      assert.ok(!path.includes(reason));
    }
    for (const child of children) child.emit("exit", 0);
  }
});
test("free Blueprint requests a single manually deployed Docker web service", () => {
  const source = readFileSync(new URL("../ops/render/free.yaml", import.meta.url), "utf8");
  assert.equal(source.match(/^ {2}- type: .+$/gm)?.length, 1);
  assert.match(source, /^ {2}- type: web$/m);
  assert.match(source, /^ {4}plan: free$/m);
  assert.match(source, /autoDeployTrigger: "off"/);
  assert.match(source, /dockerCommand: node scripts\/free.mjs/);
  assert.doesNotMatch(source, /databases:|disk:|MIGRATION_DB_PASSWORD|DATABASE_URL|PGPASSWORD/);
});
