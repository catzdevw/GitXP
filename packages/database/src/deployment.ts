import { randomUUID } from "node:crypto";

type Role = "auth" | "worker" | "api";
export const revision = process.env.GITXP_REVISION || "local";

export function databaseOptions(role: Role, env = process.env) {
  const password = env[`${role.toUpperCase()}_DB_PASSWORD`];
  if (!password) throw Error("Missing service database password");
  const host = env.DB_HOST ?? "127.0.0.1";
  const port = Number(env.DB_PORT ?? 5432);
  const database = env.DB_NAME ?? "gitxp";
  if (env.DB_TLS && env.DB_TLS !== "verify-full") throw Error("Unknown database TLS mode");
  if (
    (env.GITXP_ENV || env.RENDER) &&
    (env.DB_TLS !== "verify-full" || env.NODE_TLS_REJECT_UNAUTHORIZED === "0")
  )
    throw Error("Verified database TLS required");
  return {
    host,
    port,
    database,
    user: `gitxp_${role}`,
    password,
    ssl: env.DB_TLS === "verify-full",
    application_name: `gitxp-${role}`,
  };
}

export function validateHosted(service: "api" | "worker", env = process.env) {
  if (!env.GITXP_ENV && !env.RENDER) return;
  const stage = env.GITXP_ENV;
  const free = stage === "free";
  if (free) {
    const host = env.DB_HOST ?? "";
    if (
      !/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)+\.neon\.tech$/.test(host) ||
      host.split(".")[0]?.endsWith("-pooler") ||
      (env.DB_PORT ?? "5432") !== "5432"
    )
      throw Error("Expected a direct Neon database hostname");
  }
  if (
    !free &&
    (!/^dpg-[a-z0-9-]+(?:\.[a-z0-9-]+)+\.render\.com$/.test(env.DB_HOST ?? "") ||
      (env.DB_PORT ?? "5432") !== "5432")
  )
    throw Error("Expected a certificate-verifiable Render database hostname");
  const roles: Role[] = service === "api" ? ["api", "auth"] : ["worker"];
  if (
    (!free && stage !== "staging" && stage !== "production") ||
    env.DB_NAME !== `gitxp_${stage}` ||
    env.DB_TLS !== "verify-full" ||
    !/^[0-9a-f]{40}$/.test(env.GITXP_REVISION ?? "")
  )
    throw Error("Invalid deployment environment, database or release");
  if (
    env.DB_ADMIN_PASSWORD ||
    env.MIGRATION_DB_PASSWORD ||
    env.DATABASE_URL ||
    env.PGPASSWORD ||
    (service === "worker"
      ? env.AUTH_DB_PASSWORD || env.API_DB_PASSWORD || env.GITHUB_CLIENT_SECRET
      : env.WORKER_DB_PASSWORD)
  )
    throw Error("Unexpected credentials for service");
  const passwords = roles.map((role) => databaseOptions(role, env).password);
  const key = env.GITXP_TOKEN_KEY;
  if (
    !key ||
    !/^[a-f0-9]{64}$/i.test(key) ||
    passwords.some((p) => p.length < 32) ||
    new Set([...passwords, key]).size !== passwords.length + 1
  )
    throw Error("Invalid runtime secrets");
  if (
    service === "api" &&
    (!env.GITHUB_CLIENT_ID ||
      !env.GITHUB_CLIENT_SECRET ||
      !env.GITHUB_APP_SLUG ||
      !env.GITXP_ORIGIN?.startsWith("https://"))
  )
    throw Error("Hosted GitHub App configuration required");
}

// Fixed event names only. Never forward exception strings, request data or provider responses.
type Incident =
  | "rate_limited"
  | "api_unavailable"
  | "queue_unavailable"
  | "worker_unavailable"
  | "request_failed";
const nextReport = new Map<Incident, number>();
export async function incident(kind: Incident, send = fetch, env = process.env) {
  const dsn = env.SENTRY_DSN;
  if ((nextReport.get(kind) ?? 0) > Date.now()) return;
  nextReport.set(kind, Date.now() + 60000);
  if (env.GITXP_ENV) console.warn("GitXP incident", kind);
  if (!dsn) return;
  try {
    const url = new URL(dsn);
    if (
      url.protocol !== "https:" ||
      !/^o[0-9]+\.ingest(?:\.[a-z]+)?\.sentry\.io$/.test(url.hostname) ||
      url.port ||
      !/^[a-zA-Z0-9]+$/.test(url.username) ||
      !/^\/[0-9]+$/.test(url.pathname)
    )
      return;
    const id = randomUUID().replaceAll("-", "");
    const event = {
      event_id: id,
      level: "error",
      platform: "node",
      message: kind,
      release: revision,
      environment: env.GITXP_ENV,
    };
    const response = await send(`${url.origin}/api${url.pathname}/envelope/`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
      headers: {
        "content-type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${url.username}`,
      },
      body: `${[{ event_id: id }, { type: "event" }, event]
        .map((value) => JSON.stringify(value))
        .join("\n")}\n`,
    });
    await response.body?.cancel();
    if (!response.ok) console.warn("Monitoring event rejected");
  } catch {
    console.warn("Monitoring unavailable");
  }
}
