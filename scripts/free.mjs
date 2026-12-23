import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { validateHosted } from "../packages/database/dist/deployment.js";

// Only the free, single-container configuration uses this entry point.
export function environments(env) {
  if (
    env.GITXP_ENV !== "free" ||
    env.DB_ADMIN_PASSWORD ||
    env.DATABASE_URL ||
    env.MIGRATION_DB_PASSWORD ||
    env.PGPASSWORD ||
    env.NODE_TLS_REJECT_UNAUTHORIZED === "0"
  )
    throw Error("Invalid free service configuration");
  const shared = {
    NODE_ENV: "production",
    SENTRY_DSN: env.SENTRY_DSN,
    GITXP_ENV: "free",
    GITXP_REVISION: env.RENDER_GIT_COMMIT,
    DB_HOST: env.DB_HOST,
    DB_PORT: env.DB_PORT,
    DB_NAME: env.DB_NAME,
    DB_TLS: env.DB_TLS,
    GITXP_TOKEN_KEY: env.GITXP_TOKEN_KEY,
    NODE_EXTRA_CA_CERTS: env.NODE_EXTRA_CA_CERTS,
  };
  const api = {
    ...shared,
    HOST: "0.0.0.0",
    PORT: env.PORT || "3000",
    GITXP_ORIGIN: env.GITXP_ORIGIN || env.RENDER_EXTERNAL_URL,
    API_DB_PASSWORD: env.API_DB_PASSWORD,
    AUTH_DB_PASSWORD: env.AUTH_DB_PASSWORD,
    GITHUB_APP_SLUG: env.GITHUB_APP_SLUG,
    GITHUB_CLIENT_ID: env.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: env.GITHUB_CLIENT_SECRET,
  };
  const worker = { ...shared, WORKER_DB_PASSWORD: env.WORKER_DB_PASSWORD };
  validateHosted("api", api);
  validateHosted("worker", worker);
  if ([api.API_DB_PASSWORD, api.AUTH_DB_PASSWORD].includes(worker.WORKER_DB_PASSWORD))
    throw Error("Use separate database passwords");
  return { api, worker };
}

export function supervise(env, launch = spawn, signals = process) {
  const services = environments(env);
  const children = new Set();
  let stopping = false;
  function stop(code) {
    if (stopping) return;
    stopping = true;
    signals.exitCode = code;
    for (const child of children) child.kill("SIGTERM");
    setTimeout(() => {
      for (const child of children) child.kill("SIGKILL");
    }, 15000).unref();
  }
  for (const signal of ["SIGTERM", "SIGINT"]) signals.once(signal, () => stop(0));
  for (const [service, settings] of Object.entries(services)) {
    const child = launch(process.execPath, [`apps/${service}/dist/main.js`], {
      env: settings,
      stdio: "inherit",
    });
    children.add(child);
    const finish = () => {
      children.delete(child);
      if (!stopping) {
        console.error(`GitXP ${service} stopped unexpectedly`);
        stop(1);
      }
    };
    child.once("error", finish);
    child.once("exit", finish);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  supervise(process.env);
