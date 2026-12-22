import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { connect } from "@gitxp/database";
import { config, GitHub } from "@gitxp/github";
import {
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  type OnApplicationShutdown,
  Req,
  Res,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { parse } from "cookie";
import type { Request, Response } from "express";
import helmet from "helmet";
import { AuthController } from "./auth.js";
import { Identity } from "./identity.js";
import { problem } from "./problem.js";

@Injectable()
class Storage implements OnApplicationShutdown {
  readonly db = connect("api");
  async onApplicationShutdown() {
    await this.db.close();
  }
}

@Controller()
class AppController {
  constructor(@Inject(Storage) private readonly storage: Storage) {}
  @Get("health/live")
  live() {
    return { status: "ok" };
  }
  @Get("health/ready")
  async ready(@Res() res: Response) {
    try {
      await this.storage.db.ready();
      return res.json({ status: "ready" });
    } catch {
      return res.status(503).json({ status: "unavailable" });
    }
  }
  @Get("api/v1/me/overview")
  async overview(@Req() req: Request, @Res() res: Response) {
    if (Object.keys(req.query).length)
      return problem(res, 400, "invalid_request", "Unexpected query parameters.");
    const token = parse(req.headers.cookie ?? "")["__Host-gitxp"];
    try {
      const view = token && token.length <= 512 ? await this.storage.db.overview(token) : null;
      if (!view)
        return problem(res, 401, "authentication_required", "Sign in to see your progress.");
      return res.json(view);
    } catch {
      return problem(res, 503, "temporarily_unavailable", "Progress is temporarily unavailable.");
    }
  }
  @Get(["api/v1/me/badges", "api/v1/me/characters/:class"])
  async rewards(@Req() req: Request, @Res() res: Response) {
    if (Object.keys(req.query).length)
      return problem(res, 400, "invalid_request", "Unexpected query parameters.");
    const token = parse(req.headers.cookie ?? "")["__Host-gitxp"];
    if (!token || token.length > 512)
      return problem(res, 401, "authentication_required", "Sign in to see your rewards.");
    try {
      const id = req.params.class;
      const rows = id ? await this.storage.db.details(token) : await this.storage.db.badges(token);
      if (!rows)
        return problem(res, 401, "authentication_required", "Sign in to see your rewards.");
      if (!id) return res.json(rows);
      const detail = rows.find((row) => "character" in row && row.character.classId === id);
      if (!detail) return problem(res, 404, "unknown_character", "Unknown character.");
      return res.json(detail);
    } catch {
      return problem(res, 503, "temporarily_unavailable", "Rewards are temporarily unavailable.");
    }
  }
  @Get("api/v1/me/characters")
  async characters(@Req() req: Request, @Res() res: Response) {
    if (Object.keys(req.query).length)
      return problem(res, 400, "invalid_request", "Unexpected query parameters.");
    const token = parse(req.headers.cookie ?? "")["__Host-gitxp"];
    try {
      const roster = token && token.length <= 512 ? await this.storage.db.roster(token) : null;
      if (!roster)
        return problem(res, 401, "authentication_required", "Sign in to read your characters.");
      return res.json(roster);
    } catch {
      // Drizzle errors can contain bound parameters. Never log the raw exception.
      console.error("Roster query failed", res.getHeader("X-Request-Id"));
      return problem(res, 503, "temporarily_unavailable", "Progress is temporarily unavailable.");
    }
  }
}

export async function createApp(send: typeof fetch = fetch) {
  const options = config(process.env);
  @Module({
    controllers: [AppController, AuthController],
    providers: [
      Storage,
      { provide: "origin", useValue: options?.origin ?? "" },
      { provide: "identity", useValue: options ? new Identity(new GitHub(options, send)) : null },
    ],
  })
  class AppModule {}
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });

  app.use(helmet());
  app.use((req: Request, res: Response, next: () => void) => {
    res.set("X-Request-Id", randomUUID());
    if (req.path.startsWith("/api/") || req.path.startsWith("/health/"))
      res.set("Cache-Control", "no-store");
    next();
  });
  app.useStaticAssets(fileURLToPath(new URL("../../web/dist/", import.meta.url)));
  return app;
}
