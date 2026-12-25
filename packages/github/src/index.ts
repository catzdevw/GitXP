import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export class Failure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly retrySeconds = 0,
  ) {
    super(code);
  }
}
export function invalid(): never {
  throw new Failure(400, "invalid_request");
}
export function unavailable(): never {
  throw new Failure(503, "github_unavailable");
}
export function expired(): never {
  throw new Failure(401, "authentication_required");
}
export function reconnect(): never {
  throw new Failure(403, "reauthorization_required");
}
export const random = () => randomBytes(32).toString("base64url");
export const digest = (s: string) => createHash("sha256").update(s).digest();
export function same(a: string, b: string) {
  const l = Buffer.from(a),
    r = Buffer.from(b);
  return l.length === r.length && timingSafeEqual(l, r);
}

export function config(env: NodeJS.ProcessEnv) {
  const {
    GITXP_ORIGIN: origin,
    GITHUB_CLIENT_ID: client,
    GITHUB_CLIENT_SECRET: secret,
    GITHUB_APP_SLUG: slug,
    GITXP_TOKEN_KEY: key,
  } = env;
  if (!client && !secret && !slug) return null;
  if (
    !origin ||
    !client ||
    !secret ||
    !slug ||
    !/^[a-z0-9-]+$/i.test(slug) ||
    !key ||
    !/^[a-f0-9]{64}$/i.test(key)
  )
    throw Error("Incomplete GitHub App configuration");
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
    )
  )
    throw Error("Expected a secure GitXP origin");
  return {
    origin,
    client,
    secret,
    slug,
    key: Buffer.from(key, "hex"),
    callback: `${origin}/api/v1/auth/github/callback`,
  };
}
export type Settings = NonNullable<ReturnType<typeof config>>;
export function mac(key: Buffer, purpose: string) {
  return createHmac("sha256", key).update(purpose).digest("base64url");
}
// Context binds each envelope to its purpose and subject. Store nonce, tag, ciphertext.
export function seal(key: Buffer, context: string, value: unknown) {
  const nonce = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, nonce);
  c.setAAD(Buffer.from(context));
  const ciphertext = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([nonce, c.getAuthTag(), ciphertext]);
}
export function open<T>(key: Buffer, context: string, bytes: Buffer): T {
  const c = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  c.setAAD(Buffer.from(context));
  c.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([c.update(bytes.subarray(28)), c.final()]).toString("utf8"));
}

type Json = Record<string, unknown>;
function object(v: unknown): Json {
  if (!v || typeof v !== "object" || Array.isArray(v)) return unavailable();
  return v as Json;
}
function id(v: unknown) {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 1) return unavailable();
  return String(v);
}
function field(v: unknown, max = 4096) {
  if (typeof v !== "string" || !v || v.length > max) return unavailable();
  return v;
}
export type Tokens = { access: string; refresh: string };
export type Grant = {
  repo_id: string;
  installation_id: string;
  account_id: string;
  name: string;
  visibility: "public";
  branch: string | null;
};
export class GithubReader {
  constructor(protected readonly send: typeof fetch = fetch) {}
  protected async response(url: string, init: RequestInit) {
    let response: Response;
    try {
      response = await this.send(url, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(7000),
      });
    } catch (error) {
      if (error instanceof Failure) throw error;
      return unavailable();
    }
    if (response.status === 401) return reconnect();
    if (
      response.status === 429 ||
      (response.status === 403 &&
        (response.headers.get("x-ratelimit-remaining") === "0" ||
          response.headers.has("retry-after")))
    ) {
      const reset =
        Number(response.headers.get("x-ratelimit-reset")) - Math.floor(Date.now() / 1000);
      const wait = Number(response.headers.get("retry-after"));
      throw new Failure(
        429,
        "github_rate_limited",
        Math.max(60, Number.isFinite(reset) ? reset : 0, Number.isFinite(wait) ? wait : 0),
      );
    }
    if (response.status === 403 || response.status === 404)
      throw new Failure(403, "repository_access_changed");
    if (!response.ok) return unavailable();
    return response;
  }
  protected async request(url: string, init: RequestInit) {
    const response = await this.response(url, init);
    try {
      return object(await response.json());
    } catch {
      return unavailable();
    }
  }
  protected headers(access: string) {
    return {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${access}`,
        "X-GitHub-Api-Version": "2026-03-10",
        "User-Agent": "GitXP",
      },
    };
  }
  private get(access: string, path: string) {
    return this.request(`https://api.github.com${path}`, this.headers(access));
  }
  async user(access: string) {
    const data = await this.get(access, "/user");
    return { githubId: id(data.id), handle: field(data.login, 100) };
  }
  async catalog(access: string) {
    const grants = new Map<string, Grant>();
    let active = 0,
      limited = false,
      budget = 40;
    const pages = async (path: string, key: string) => {
      const rows: Json[] = [];
      for (let page = 1; ; page++) {
        if (--budget < 0) throw new Failure(503, "catalog_too_large");
        const result = await this.get(access, `${path}?per_page=100&page=${page}`);
        const list = result[key];
        if (!Array.isArray(list) || typeof result.total_count !== "number") return unavailable();
        rows.push(...list.map(object));
        if (rows.length >= result.total_count) return rows;
        if (!list.length) return unavailable();
      }
    };
    const installations = await pages("/user/installations", "installations");
    // Check every installation before listing any repositories. Older grants
    // must be reduced at GitHub, including those outside the current selection.
    for (const { permissions } of installations) {
      if (
        !permissions ||
        typeof permissions !== "object" ||
        Object.keys(permissions).length !== 1 ||
        !("metadata" in permissions) ||
        permissions.metadata !== "read"
      )
        throw new Failure(403, "repository_access_changed");
    }
    for (const installation of installations) {
      if (installation.suspended_at) {
        limited = true;
        continue;
      }
      const installation_id = id(installation.id),
        account_id = id(object(installation.account).id);
      active++;
      const repos = await pages(
        `/user/installations/${installation_id}/repositories`,
        "repositories",
      );
      for (const row of repos) {
        const visibility = row.visibility;
        if (visibility !== "public" || row.private !== false) continue;
        const repo_id = id(row.id);
        if (id(object(row.owner).id) !== account_id) {
          limited = true;
          continue;
        }
        grants.set(repo_id, {
          repo_id,
          installation_id,
          account_id,
          visibility,
          name: field(row.full_name, 300),
          branch: row.default_branch ? field(row.default_branch, 300) : null,
        });
      }
    }
    const rows = [...grants.values()].sort((a, b) => a.repo_id.localeCompare(b.repo_id));
    return {
      rows,
      access: !installations.length
        ? "installation_required"
        : !active || limited
          ? "limited"
          : "ready",
    };
  }
}

export class GitHub extends GithubReader {
  constructor(
    readonly settings: Settings,
    send: typeof fetch = fetch,
  ) {
    super(send);
  }
  authorize(state: string, verifier: string) {
    const { client, callback } = this.settings;
    const query = new URLSearchParams({
      client_id: client,
      redirect_uri: callback,
      state,
      code_challenge: digest(verifier).toString("base64url"),
      code_challenge_method: "S256",
    });
    return `https://github.com/login/oauth/authorize?${query}`;
  }
  async exchange(input: { code: string; verifier: string } | { refresh: string }) {
    const { client, secret, callback } = this.settings;
    const data = await this.request("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        client_id: client,
        client_secret: secret,
        ...("code" in input
          ? { code: input.code, redirect_uri: callback, code_verifier: input.verifier }
          : { grant_type: "refresh_token", refresh_token: input.refresh }),
      }),
    });
    if (data.error) throw new Failure(403, "authorization_failed");
    const ttl = data.expires_in,
      until = data.refresh_token_expires_in;
    if (
      typeof ttl !== "number" ||
      typeof until !== "number" ||
      !Number.isSafeInteger(ttl) ||
      !Number.isSafeInteger(until) ||
      ttl <= 0 ||
      until < ttl ||
      until > 366 * 86400 ||
      String(data.token_type).toLowerCase() !== "bearer"
    )
      return unavailable();
    return {
      tokens: { access: field(data.access_token), refresh: field(data.refresh_token) },
      expires: new Date(Date.now() + ttl * 1000),
      refreshUntil: new Date(Date.now() + until * 1000),
    };
  }
}
