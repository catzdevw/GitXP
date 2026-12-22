import { tiers } from "@gitxp/domain";
import { expired, Failure, invalid, same } from "@gitxp/github";
import {
  type ArgumentsHost,
  Catch,
  Controller,
  type ExceptionFilter,
  Get,
  Inject,
  type OnApplicationShutdown,
  Post,
  Put,
  Req,
  Res,
  UseFilters,
} from "@nestjs/common";
import { parse, serialize } from "cookie";
import type { Request, Response } from "express";
import { type Identity, lifetime } from "./identity.js";
import { problem } from "./problem.js";

function revision(v: unknown) {
  if (typeof v !== "string" || !/^[1-9]\d{0,18}$/.test(v) || BigInt(v) > 9223372036854775807n)
    return invalid();
  return v;
}
function uuid(value: string | undefined) {
  if (!value || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)) return invalid();
  return value;
}
const sessionName = "__Host-gitxp",
  bindingName = "__Host-gitxp-oauth";
function cookie(res: Response, name: string, value: string, maxAge: number) {
  res.append(
    "Set-Cookie",
    serialize(name, value, { secure: true, httpOnly: true, path: "/", sameSite: "lax", maxAge }),
  );
}
function token(req: Request, name = sessionName) {
  return parse(req.headers.cookie ?? "")[name] ?? "";
}
function only(q: object, keys: string[]) {
  if (Object.keys(q).some((k) => !keys.includes(k))) invalid();
}
async function body(req: Request) {
  if (!req.is("application/json")) throw new Failure(415, "json_required");
  const parts: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 65536) throw new Failure(413, "body_too_large");
    parts.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (value && typeof value === "object" && !Array.isArray(value))
      return value as Record<string, unknown>;
  } catch {}
  return invalid();
}
@Catch()
class AuthErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>(),
      req = host.switchToHttp().getRequest<Request>();
    const failure = error instanceof Failure ? error : new Failure(503, "temporarily_unavailable");
    if (req.path.startsWith("/api/v1/auth/github/") && req.get("accept")?.includes("text/html")) {
      const reason =
        failure.code === "account_mismatch"
          ? "mismatch"
          : failure.status === 400 || failure.status === 401
            ? "expired"
            : failure.code === "github_not_configured"
              ? "configuration"
              : "unavailable";
      return res.redirect(303, `/#auth-${reason}`);
    }
    if (failure.status === 429) res.set("Retry-After", "60");
    return problem(res, failure.status, failure.code, "The GitHub request could not be completed.");
  }
}
@Controller("api/v1")
@UseFilters(AuthErrors)
export class AuthController implements OnApplicationShutdown {
  private windows = new Map<string, { until: number; count: number }>();
  constructor(
    @Inject("identity") private readonly service: Identity | null,
    @Inject("origin") private readonly origin: string,
  ) {}
  async onApplicationShutdown() {
    await this.service?.close();
  }
  private get auth() {
    if (!this.service) throw new Failure(503, "github_not_configured");
    return this.service;
  }
  private limit(req: Request) {
    const now = Date.now(),
      ip = req.ip ?? "local";
    if (this.windows.size > 10000)
      for (const [key, entry] of this.windows) if (entry.until < now) this.windows.delete(key);
    let entry = this.windows.get(ip);
    if (!entry || entry.until < now) {
      entry = { count: 0, until: now + 60000 };
      this.windows.set(ip, entry);
    }
    if (++entry.count > 60) throw new Failure(429, "rate_limited");
  }
  private async write(req: Request) {
    const t = token(req);
    if (!t) return expired();
    if (
      req.get("origin") !== this.origin ||
      !same(req.get("X-CSRF-Token") ?? "", this.auth.csrf(t))
    )
      throw new Failure(403, "csrf_failed");
    await this.auth.owner(t);
    return t;
  }
  @Put("me/characters/:class/equipment")
  async equip(@Req() req: Request) {
    only(req.query, []);
    this.limit(req);
    const t = await this.write(req);
    const key = uuid(req.get("Idempotency-Key"));
    const data = await body(req);
    only(data, ["tier", "expectedRevision"]);
    const tier = tiers.find((v) => v === data.tier);
    if (!tier) return invalid();
    return this.auth.equip(t, String(req.params.class), tier, revision(data.expectedRevision), key);
  }
  @Post("me/rewards/seen")
  async seen(@Req() req: Request, @Res() res: Response) {
    only(req.query, []);
    const t = await this.write(req);
    const data = await body(req);
    only(data, ["version"]);
    await this.auth.acknowledge(t, revision(data.version));
    return res.status(204).end();
  }
  @Post("syncs")
  async sync(@Req() req: Request, @Res() res: Response) {
    only(req.query, []);
    const t = await this.write(req);
    if (req.get("transfer-encoding") || Number(req.get("content-length") ?? 0) !== 0)
      return invalid();
    const data = await this.auth.sync(t, uuid(req.get("Idempotency-Key")), true);
    return res.status(202).set("Location", `/api/v1/syncs/${data.id}`).json(data);
  }
  @Get("syncs/:id")
  async progress(@Req() req: Request) {
    only(req.query, []);
    const t = token(req);
    await this.auth.owner(t);
    return this.auth.sync(t, uuid(String(req.params.id)));
  }
  @Get("me/activity")
  async activity(@Req() req: Request) {
    only(req.query, ["cursor"]);
    const before = req.query.cursor ?? "9999-12-31";
    if (
      typeof before !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(before) ||
      !Number.isFinite(Date.parse(before)) ||
      new Date(before).toISOString().slice(0, 10) !== before ||
      before.startsWith("0000")
    )
      return invalid();
    return this.auth.activity(token(req), before);
  }
  @Get("me/activity/:id/source")
  async proof(@Req() req: Request) {
    only(req.query, []);
    this.limit(req);
    return this.auth.proof(token(req), uuid(String(req.params.id)));
  }
  @Get("auth/github/start")
  async start(@Req() req: Request, @Res() res: Response) {
    this.limit(req);
    only(req.query, ["intent"]);
    const intent = req.query.intent ?? "sign_in";
    if (intent !== "sign_in" && intent !== "reauthenticate") return invalid();
    if (req.get("sec-fetch-site") === "cross-site") throw new Failure(403, "origin_rejected");
    const result = await this.auth.start(token(req), intent === "reauthenticate");
    cookie(res, bindingName, result.binding, 600);
    return res.redirect(302, result.url);
  }
  @Get("auth/github/callback")
  async finish(@Req() req: Request, @Res() res: Response) {
    this.limit(req);
    const { state, code, error } = req.query;
    if (
      typeof state !== "string" ||
      (code !== undefined) === (error !== undefined) ||
      (code !== undefined && (typeof code !== "string" || !code || code.length > 1024)) ||
      (error !== undefined && (typeof error !== "string" || !error))
    )
      return invalid();
    const result = await this.auth.finish(
      state,
      token(req, bindingName),
      token(req),
      code as string | undefined,
    );
    cookie(res, bindingName, "", 0);
    if (!result) return res.redirect(303, "/#auth-denied");
    cookie(res, sessionName, result.token, lifetime);
    return res.redirect(303, `/#${result.destination}`);
  }
  @Get("session")
  async session(@Req() req: Request) {
    only(req.query, []);
    const t = token(req);
    if (!t) return expired();
    const user = await this.auth.owner(t);
    return {
      handle: user.handle,
      authenticatedAt: user.authenticated_at,
      expiresAt: user.expires_at,
      csrfToken: this.auth.csrf(t),
      onboardingRequired: !user.scoring_zone,
    };
  }
  @Get("me")
  async me(@Req() req: Request) {
    only(req.query, []);
    const user = await this.auth.owner(token(req));
    return {
      handle: user.handle,
      githubId: user.github_id,
      scoringZone: user.scoring_zone,
      displayZone: user.display_zone,
      connection: user.connected ? "connected" : "reauthorization_required",
    };
  }
  @Post("session/logout")
  async logout(@Req() req: Request, @Res() res: Response) {
    only(req.query, []);
    await this.auth.logout(await this.write(req), false);
    cookie(res, sessionName, "", 0);
    return res.status(204).end();
  }
  @Post("me/disconnect")
  async disconnect(@Req() req: Request, @Res() res: Response) {
    only(req.query, []);
    const t = await this.write(req);
    const data = await body(req);
    only(data, ["confirm"]);
    if (data.confirm !== "DISCONNECT") return invalid();
    await this.auth.logout(t, true);
    cookie(res, sessionName, "", 0);
    return res.status(204).end();
  }
  @Get("sources")
  async sources(@Req() req: Request) {
    only(req.query, ["cursor", "limit"]);
    const { limit = "25", cursor } = req.query;
    if (
      typeof limit !== "string" ||
      !/^([1-9][0-9]?|100)$/.test(limit) ||
      (cursor !== undefined && (typeof cursor !== "string" || !cursor || cursor.length > 2048))
    )
      return invalid();
    return this.auth.sources(token(req), Number(limit), cursor);
  }
  @Get("me/sources")
  async selected(@Req() req: Request) {
    only(req.query, []);
    const t = token(req);
    if (!t) return expired();
    return this.auth.selection(t);
  }
  @Put("me/sources")
  async select(@Req() req: Request) {
    only(req.query, []);
    const t = await this.write(req);
    const data = await body(req);
    only(data, ["repoIds", "expectedRevision", "scoringZone"]);
    const { repoIds, expectedRevision, scoringZone } = data;
    const key = req.get("Idempotency-Key") ?? "";
    if (
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(key) ||
      !Array.isArray(repoIds) ||
      new Set(repoIds).size !== repoIds.length ||
      repoIds.some((id) => typeof id !== "string" || !/^[1-9]\d{0,18}$/.test(id)) ||
      typeof expectedRevision !== "string" ||
      !/^(0|[1-9]\d{0,18})$/.test(expectedRevision) ||
      BigInt(expectedRevision) > 9223372036854775807n ||
      (scoringZone !== undefined &&
        (typeof scoringZone !== "string" || !scoringZone || scoringZone.length > 100))
    )
      return invalid();
    return this.auth.replace(t, repoIds.sort(), expectedRevision, scoringZone, key);
  }
}
