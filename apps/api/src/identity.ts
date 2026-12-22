import { connectIdentity } from "@gitxp/database";
import { levelProgress, type Tier } from "@gitxp/domain";
import {
  digest,
  expired,
  Failure,
  type GitHub,
  invalid,
  mac,
  open,
  random,
  reconnect,
  same,
  seal,
  type Tokens,
} from "@gitxp/github";

type Attempt = { verifier: string; subject?: string; previous?: string; reauth: boolean };
type Owner = {
  player_id: string;
  github_id: string;
  handle: string;
  authenticated_at: Date;
  expires_at: Date;
  scoring_zone: string | null;
  display_zone: string;
  connected: boolean;
};
type Selection = {
  repoIds: string[];
  revision: string;
  scoringZone: string | null;
  historyFloor: string | null;
};
type Credential = {
  sealed_tokens: Buffer;
  expires_at: Date;
  refresh_until: Date;
  access_epoch: string;
  token_generation: string;
};
const sessionSQL = `SELECT p.player_id,p.github_id,p.handle,p.scoring_zone,p.display_zone,s.authenticated_at,s.expires_at,
 EXISTS(SELECT FROM connection c WHERE c.player_id=p.player_id AND c.access_epoch=p.access_epoch AND c.refresh_until>now()) connected
 FROM app_session s JOIN player p USING(player_id) WHERE s.digest=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND p.state='connected'`;
export const lifetime = 7 * 86400;
export class Identity {
  private db = connectIdentity();
  async ready() {
    await this.db.transaction(async (c) => {
      const check = await c.query(
        "SELECT has_function_privilege(current_user,'gitxp.start_sync(uuid)','EXECUTE') AND NOT pg_has_role(current_user,'gxp_owner','MEMBER') AS valid",
      );
      if (!check.rows[0]?.valid) throw Error("Authentication database unavailable");
    });
  }
  constructor(private readonly github: GitHub) {}
  private get config() {
    return this.github.settings;
  }
  close() {
    return this.db.close();
  }
  async owner(token: string) {
    if (!token || token.length > 512) return expired();
    const row = await this.db.transaction(
      async (c) => (await c.query<Owner>(sessionSQL, [digest(token)])).rows[0],
    );
    return row ?? expired();
  }
  csrf(token: string) {
    return mac(this.config.key, `csrf:${token}`);
  }
  async start(token: string, reauth: boolean) {
    let current: Owner | undefined;
    if (reauth) current = await this.owner(token);
    else if (token)
      current = await this.owner(token).catch((e) => {
        if (e instanceof Failure && e.status === 401) return undefined;
        throw e;
      });
    const state = random(),
      binding = random(),
      verifier = random();
    const attempt: Attempt = {
      verifier,
      subject: current?.github_id,
      previous: current ? digest(token).toString("hex") : undefined,
      reauth,
    };
    const encrypted = seal(this.config.key, `attempt:${state}`, attempt);
    await this.db.transaction(async (c) => {
      await c.query("DELETE FROM oauth_attempt WHERE expires_at<=now()");
      await c.query("INSERT INTO oauth_attempt VALUES($1,$2,$3,now()+interval '10 minutes')", [
        digest(state),
        digest(binding),
        encrypted,
      ]);
    });
    return { binding, url: this.github.authorize(state, verifier) };
  }
  async finish(state: string, binding: string, token: string, code?: string) {
    if (!binding) return expired();
    if (!/^[\w-]{43}$/.test(state) || !/^[\w-]{43}$/.test(binding)) return invalid();
    const bytes = await this.db.transaction(
      async (c) =>
        (
          await c.query<{ sealed_verifier: Buffer }>(
            "DELETE FROM oauth_attempt WHERE state_digest=$1 AND browser_digest=$2 AND expires_at>now() RETURNING sealed_verifier",
            [digest(state), digest(binding)],
          )
        ).rows[0]?.sealed_verifier,
    );
    if (!bytes) throw new Failure(400, "invalid_state");
    if (!code) return null;
    const a = open<Attempt>(this.config.key, `attempt:${state}`, bytes);
    if (a.previous && !same(a.previous, digest(token).toString("hex"))) return expired();
    const pair = await this.github.exchange({ code, verifier: a.verifier });
    const user = await this.github.user(pair.tokens.access);
    if (a.subject && user.githubId !== a.subject) throw new Failure(403, "account_mismatch");
    const fresh = random();
    const sealed = seal(this.config.key, `github:${user.githubId}`, pair.tokens);
    return this.db.transaction(async (c) => {
      // Serialize concurrent callbacks for an immutable provider ID, including the first sign-in.
      const p = (
        await c.query<{ player_id: string; access_epoch: string; scoring_zone: string | null }>(
          `
 INSERT INTO player (github_id,handle) VALUES($1,$2)
 ON CONFLICT(github_id) DO UPDATE SET handle=excluded.handle,state='connected'
 WHERE player.state<>'deleting' RETURNING player_id,access_epoch,scoring_zone`,
          [user.githubId, user.handle],
        )
      ).rows[0];
      if (!p) throw new Failure(403, "account_unavailable");
      if (token) {
        const old = await c.query(
          "UPDATE app_session SET revoked_at=now() WHERE digest=$1 AND player_id=$2 AND revoked_at IS NULL AND expires_at>now()",
          [digest(token), p.player_id],
        );
        if (a.previous && !old.rowCount) return expired();
        if (!a.previous && (await c.query(sessionSQL, [digest(token)])).rowCount)
          throw new Failure(403, "account_mismatch");
      }
      await c.query(
        `INSERT INTO connection(player_id,access_epoch,key_id,sealed_tokens,expires_at,refresh_until)
 VALUES($1,$2,'v1',$3,$4,$5) ON CONFLICT(player_id) DO UPDATE SET access_epoch=excluded.access_epoch,key_id=excluded.key_id,
 sealed_tokens=excluded.sealed_tokens,expires_at=excluded.expires_at,refresh_until=excluded.refresh_until,token_generation=connection.token_generation+1`,
        [p.player_id, p.access_epoch, sealed, pair.expires, pair.refreshUntil],
      );
      await c.query(
        "INSERT INTO app_session(digest,player_id,expires_at) VALUES($1,$2,now()+interval '7 days')",
        [digest(fresh), p.player_id],
      );
      await c.query(
        "INSERT INTO audit_event(player_id,action,reason_code,result) VALUES($1,'github_login',$2,'success')",
        [p.player_id, a.reauth ? "reauthenticate" : "sign_in"],
      );
      return {
        token: fresh,
        destination: a.reauth ? "connection" : p.scoring_zone ? "dashboard" : "setup",
      };
    });
  }
  async logout(token: string, disconnect: boolean) {
    return this.db.transaction(async (c) => {
      if (disconnect) {
        const changed = await c.query(
          `UPDATE player SET state='disconnected' WHERE state='connected' AND player_id=(
 SELECT player_id FROM app_session WHERE digest=$1 AND revoked_at IS NULL AND expires_at>now() AND authenticated_at>=now()-interval '5 minutes') RETURNING player_id`,
          [digest(token)],
        );
        if (!changed.rowCount) throw new Failure(403, "reauthentication_required");
        await c.query(
          "INSERT INTO audit_event(player_id,action,reason_code,result) VALUES($1,'disconnect','user_request','success')",
          [changed.rows[0].player_id],
        );
      } else if (
        !(
          await c.query(
            "UPDATE app_session SET revoked_at=now() WHERE digest=$1 AND revoked_at IS NULL AND expires_at>now()",
            [digest(token)],
          )
        ).rowCount
      )
        return expired();
    });
  }
  async acknowledge(token: string, version: string) {
    await this.db.transaction(async (c) => {
      if (!(await c.query("SELECT acknowledge_rewards($1) AS ok", [version])).rows[0].ok)
        throw new Failure(409, "revision_conflict");
    }, token);
  }
  async equip(token: string, id: string, tier: Tier, expected: string, key: string) {
    return this.db.transaction(async (c) => {
      const row = (
        await c.query("SELECT equip_character($1,$2,$3,$4) AS data", [id, tier, expected, key])
      ).rows[0].data;
      if (!row) return expired();
      if (row.error)
        throw new Failure(
          row.error === "form_locked" ? 403 : row.error === "unknown_character" ? 404 : 409,
          row.error,
        );
      const { xp, ...character } = row;
      return { ...character, progress: levelProgress(xp) };
    }, token);
  }
  async sync(token: string, id: string, start = false) {
    if (start) await this.credentials(await this.owner(token));
    return this.db.transaction(async (c) => {
      if (start) {
        const queued = await c.query("SELECT start_sync($1) AS id", [id]).catch((e) => {
          if (e.code === "P0001") throw new Failure(429, "rate_limited");
          throw e;
        });
        id = queued.rows[0].id;
        if (!id) throw new Failure(409, "selection_required");
      }
      const result = (await c.query("SELECT sync_view($1) AS data", [id])).rows[0].data;
      if (!result) throw new Failure(404, "sync_not_found");
      return result;
    }, token);
  }
  async activity(token: string, before: string) {
    await this.owner(token);
    return this.db.transaction(
      async (c) => (await c.query("SELECT activity_page($1) AS data", [before])).rows[0].data,
      token,
    );
  }
  async proof(token: string, id: string) {
    const grants = await this.grants(token);
    const record = await this.db.transaction(
      async (c) => (await c.query("SELECT * FROM source_ref($1)", [id])).rows[0],
      token,
    );
    const repo = grants.rows.find((g) => g.repo_id === record?.repo);
    if (!record || !repo || !/^[-\w.]+\/[-\w.]+$/.test(repo.name))
      throw new Failure(404, "source_unavailable");
    const type = record.kind === "direct" ? "commit" : record.kind === "report" ? "issues" : "pull";
    return { url: `https://github.com/${repo.name}/${type}/${record.object_ref}` };
  }
  async selection(token: string) {
    return this.db.transaction(async (c) => {
      const s = (await c.query<{ result: Selection | null }>("SELECT selected_sources() AS result"))
        .rows[0]?.result;
      return s ?? expired();
    }, token);
  }
  private async credentials(owner: Owner) {
    const result = await this.db.transaction(async (c) => {
      const row = (
        await c.query<Credential>(
          `SELECT c.* FROM connection c JOIN player p USING(player_id)
 WHERE p.player_id=$1 AND p.state='connected' AND p.access_epoch=c.access_epoch FOR UPDATE OF c`,
          [owner.player_id],
        )
      ).rows[0];
      if (!row || row.refresh_until.getTime() <= Date.now()) return null;
      const context = `github:${owner.github_id}`;
      const tokens = open<Tokens>(this.config.key, context, row.sealed_tokens);
      if (row.expires_at.getTime() > Date.now() + 60000)
        return { access: tokens.access, epoch: row.access_epoch, generation: row.token_generation };
      // A refresh token is single-use. Keep the row locked across the bounded exchange.
      const pair = await this.github.exchange({ refresh: tokens.refresh }).catch(() => null);
      if (!pair) {
        await c.query("DELETE FROM connection WHERE player_id=$1 AND token_generation=$2", [
          owner.player_id,
          row.token_generation,
        ]);
        return null;
      }
      const rotated = await c.query<{ token_generation: string }>(
        `UPDATE connection SET sealed_tokens=$1,expires_at=$2,refresh_until=$3,token_generation=token_generation+1
 WHERE player_id=$4 AND token_generation=$5 RETURNING token_generation`,
        [
          seal(this.config.key, context, pair.tokens),
          pair.expires,
          pair.refreshUntil,
          owner.player_id,
          row.token_generation,
        ],
      );
      const generation = rotated.rows[0]?.token_generation;
      return generation
        ? { access: pair.tokens.access, epoch: row.access_epoch, generation }
        : null;
    });
    return result ?? reconnect();
  }
  private async grants(token: string) {
    const owner = await this.owner(token);
    const creds = await this.credentials(owner);
    try {
      const catalog = await this.github.catalog(creds.access);
      await this.owner(token);
      return { ...catalog, epoch: creds.epoch, generation: creds.generation };
    } catch (e) {
      if (e instanceof Failure && e.code === "reauthorization_required")
        await this.db.transaction((c) =>
          c.query(
            "DELETE FROM connection WHERE player_id=$1 AND token_generation=$2 AND access_epoch=$3",
            [owner.player_id, creds.generation, creds.epoch],
          ),
        );
      throw e;
    }
  }
  async sources(token: string, limit: number, cursor?: string) {
    const { rows, access } = await this.grants(token);
    const selection = await this.selection(token);
    const revision =
      digest(JSON.stringify([rows, selection.revision])).readBigUInt64BE() % 1000000000000000000n;
    const sign = (i: number) =>
      `${i}.${mac(this.config.key, ["sources", token, revision, limit, i].join(":"))}`;
    const start = cursor ? Number(cursor.split(".")[0]) : 0;
    if (cursor && (!Number.isSafeInteger(start) || start < 0 || !same(sign(start), cursor)))
      throw new Failure(409, "stale_cursor");
    const items = rows.slice(start, start + limit).map((r) => ({
      repoId: r.repo_id,
      installationId: r.installation_id,
      name: r.name,
      visibility: r.visibility,
      selected: selection.repoIds.includes(r.repo_id),
    }));
    return {
      items,
      access,
      revision: String(revision),
      installationUrl: `https://github.com/apps/${this.config.slug}/installations/new`,
      nextCursor: start + limit < rows.length ? sign(start + limit) : null,
    };
  }
  async replace(
    token: string,
    ids: string[],
    expected: string,
    zone: string | undefined,
    key: string,
  ) {
    const { rows, epoch, generation } = await this.grants(token);
    const requested = new Set(ids);
    const selected = rows.filter((r) => requested.has(r.repo_id));
    if (selected.length !== ids.length) throw new Failure(403, "repository_access_changed");
    return this.db.transaction(async (c) => {
      const result = (
        await c.query(`SELECT replace_sources($1,$2,$3,$4,$5,$6,$7) AS result`, [
          expected,
          zone ?? null,
          JSON.stringify(selected),
          key,
          digest(JSON.stringify([ids, expected, zone])),
          generation,
          epoch,
        ])
      ).rows[0].result;
      if (result === "conflict") throw new Failure(409, "selection_conflict");
      if (result === "invalid_zone") throw new Failure(422, "invalid_zone");
      if (result === "unauthorized") return expired();
      return result as Selection;
    }, token);
  }
}
