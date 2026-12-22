import { type Evidence, keyOf, type Result, replay, resolveRoles, zeros } from "@gitxp/domain";
import type pg from "pg";
import { connectWorker } from "./identity.js";

type Lease = {
  job: string;
  player: string;
  worker: string;
  fence: string;
  epoch: string;
  attempts: number;
};
export type Task = Lease & {
  github: string;
  generation: string;
  sealed: Buffer;
  floor: string;
  scanFrom: string;
  zone: string;
  today: string;
  through: string;
  previous: string;
  revision: string;
  selected: { repo: string; installation: string }[];
};
const bind = (j: Lease) => [j.job, j.worker, j.fence];
const valid =
  "job_id=$1 AND lease_owner=$2 AND fence=$3 AND state='leased' AND lease_until>clock_timestamp()";

export function queue() {
  const db = connectWorker();
  async function claim(worker: string) {
    return db.transaction(async (c) => {
      const j = (
        await c.query<Lease>(
          `WITH next AS (
 SELECT job_id FROM job WHERE kind='sync' AND dedupe_key='selected' AND
 ((state='ready' AND due_at<=now()) OR (state='leased' AND lease_until<=now()))
 ORDER BY priority,due_at,job_id FOR UPDATE SKIP LOCKED LIMIT 1)
 UPDATE job SET state='leased',lease_owner=$1,lease_until=now()+interval '90 seconds',
 fence=fence+1,attempts=attempts+1,reason_code=NULL FROM next WHERE job.job_id=next.job_id
 RETURNING job.job_id AS job,player_id AS player,lease_owner AS worker,fence,access_epoch AS epoch,attempts`,
          [worker],
        )
      ).rows[0];
      if (!j) return null;
      const owner = (
        await c.query<Omit<Task, keyof Lease>>(
          `SELECT p.github_id AS github,p.input_revision AS revision,
 coalesce(p.active_version,0)::text AS previous,p.scoring_zone AS zone,p.history_floor::text AS floor,
 CASE WHEN EXISTS (SELECT FROM job f WHERE f.player_id=p.player_id AND f.access_epoch=p.access_epoch
   AND f.kind='sync' AND f.state='done' AND f.summary->>'full'='true' AND f.finished_at>now()-interval '7 days')
 THEN greatest(p.history_floor,(SELECT through_day-2 FROM snapshot WHERE player_id=p.player_id AND version=p.active_version))
 ELSE p.history_floor END::text AS "scanFrom",
 (now() AT TIME ZONE p.scoring_zone)::date::text AS today,
 ((now() AT TIME ZONE p.scoring_zone)::date-1)::text AS through,
 t.token_generation AS generation,t.sealed_tokens AS sealed,
 (SELECT jsonb_agg(jsonb_build_object('repo',s.repo_id::text,'installation',s.installation_id::text) ORDER BY s.repo_id)
 FROM selection s WHERE s.player_id=p.player_id AND s.enabled AND s.verified_epoch=p.access_epoch) AS selected
 FROM player p JOIN connection t USING(player_id,access_epoch)
 WHERE p.player_id=$1 AND p.state='connected' AND p.access_epoch=$2 AND t.expires_at>now()`,
          [j.player, j.epoch],
        )
      ).rows[0];
      if (!owner?.selected?.length) {
        await c.query(
          `UPDATE job SET state='quarantined',reason_code='reauthorization_required',lease_owner=NULL,lease_until=NULL WHERE ${valid}`,
          bind(j),
        );
        return null;
      }
      return { ...owner, ...j };
    });
  }
  async function guard(j: Task) {
    await db.transaction(async (c) => {
      const r = await c.query(
        `UPDATE job SET lease_until=now()+interval '90 seconds'
 WHERE ${valid} AND EXISTS (SELECT FROM connection t WHERE t.player_id=job.player_id
 AND t.access_epoch=job.access_epoch AND t.token_generation=$4 AND t.expires_at>now())`,
        [...bind(j), j.generation],
      );
      if (!r.rowCount) throw Error("Stale lease");
    });
  }
  async function fail(
    j: Task,
    reason: string,
    delay: number,
    gap?: { repoId: string; source: string; fromDate: string; toDate: string },
  ) {
    const retry = delay > 0 && j.attempts < 4;
    await db.transaction(async (c) => {
      await c.query(
        `UPDATE job SET state=$4,reason_code=$5,lease_owner=NULL,lease_until=NULL,
 summary=$7, due_at=now()+make_interval(secs=>$6),finished_at=CASE WHEN $4='quarantined' THEN now() END
 WHERE ${valid}`,
        [
          ...bind(j),
          retry ? "ready" : "quarantined",
          reason,
          retry ? delay : 0,
          gap ? { gaps: [{ ...gap, reason }] } : null,
        ],
      );
    });
  }
  return {
    claim,
    guard,
    fail,
    finish: (j: Task, rows: Evidence[]) => db.transaction((c) => settle(c, j, rows)),
    close: db.close,
  };
}

type Prior = Result & { id: string; work: string; revision: number };
async function settle(c: pg.PoolClient, j: Task, rows: Evidence[]) {
  // Never carry a transaction across provider I/O. Lock the player before the job.
  if (
    !(
      await c.query(
        `SELECT FROM player WHERE player_id=$1 AND state='connected'
 AND access_epoch=$2 AND input_revision=$3 AND coalesce(active_version,0)=$4
 AND (now() AT TIME ZONE scoring_zone)::date=$5 FOR UPDATE`,
        [j.player, j.epoch, j.revision, j.previous, j.today],
      )
    ).rowCount ||
    !(await c.query(`SELECT FROM job WHERE ${valid} FOR UPDATE`, bind(j))).rowCount ||
    !(
      await c.query(
        `SELECT FROM connection WHERE player_id=$1 AND token_generation=$2 AND access_epoch=$3 AND expires_at>now() FOR UPDATE`,
        [j.player, j.generation, j.epoch],
      )
    ).rowCount
  )
    throw Error("Obsolete scan");

  const prior = (
    await c.query<Prior>(
      `SELECT w.repo_id AS repo,w.kind,w.object_ref AS ref,d.fix_key AS fix,
 d.decision_id AS id,d.work_id AS work,d.revision,d.outcome,d.reason_code AS reason,
 to_char(d.scored_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at,
 to_char(d.actor_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "actorAt",
 d.scoring_day::text AS day,d.independent,d.skill_mask AS mask,d.bug_fix AS bug,d.external_oss AS oss,
 encode(d.patch_digest,'hex') AS fingerprint
 FROM decision_head h JOIN decision d USING(player_id,decision_id,work_id)
 JOIN work w USING(player_id,work_id) WHERE h.player_id=$1`,
      [j.player],
    )
  ).rows;
  const byKey = new Map(prior.map((p) => [keyOf(p), p]));
  const input = new Map(rows.map((e) => [keyOf(e), e]));
  if (input.size !== rows.length) throw Error("Ambiguous history");
  const selected = new Set(j.selected.map((s) => s.repo));
  for (const p of prior) {
    if (input.has(keyOf(p))) continue;
    // Keep previously settled, now unselected sources frozen. Never read them from GitHub.
    const reason =
      selected.has(p.repo) && p.day >= j.scanFrom
        ? "withdrawn"
        : p.outcome === "eligible"
          ? undefined
          : p.reason;
    input.set(keyOf(p), { ...p, reason });
  }
  const all = [...input.values()];
  const decisions = resolveRoles(all.filter((r) => r.day <= j.through));
  const history = replay(decisions, j.zone, j.through);
  const preview = replay(resolveRoles(all), j.zone, j.through).provisional;
  const ids = new Map<string, string>();
  const changes = decisions.filter((e) => {
    const p = byKey.get(keyOf(e));
    if (!p) return true;
    ids.set(keyOf(e), p.id);
    return (
      [
        "fix",
        "outcome",
        "reason",
        "at",
        "actorAt",
        "mask",
        "independent",
        "bug",
        "oss",
        "fingerprint",
      ] as const
    ).some((k) => e[k] !== p[k]);
  });
  // Free superseded roles first, so a fix may move between report, review and ship.
  changes.sort((a, b) => Number(a.outcome === "eligible") - Number(b.outcome === "eligible"));
  for (const e of changes) {
    const p = byKey.get(keyOf(e));
    const work =
      p?.work ??
      (
        await c.query(
          `INSERT INTO work(player_id,repo_id,kind,object_ref,fingerprint)
 VALUES($1,$2,$3,$4,decode($5,'hex')) RETURNING work_id`,
          [j.player, e.repo, e.kind, e.ref, e.fingerprint],
        )
      ).rows[0].work_id;
    const id = (
      await c.query(
        `INSERT INTO decision(player_id,work_id,revision,fix_key,reason_code,outcome,
 scored_at,scoring_day,utc_offset_seconds,actor_at,independent,skill_mask,bug_fix,external_oss,classifier,patch_digest)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,extract(epoch FROM (($7::timestamptz AT TIME ZONE $9)-($7::timestamptz AT TIME ZONE 'UTC')))::int,
 $10,$11,$12,$13,$14,'github.1',decode($15,'hex')) RETURNING decision_id`,
        [
          j.player,
          work,
          (p?.revision ?? 0) + 1,
          e.fix,
          e.reason,
          e.outcome,
          e.at,
          e.day,
          j.zone,
          e.actorAt,
          e.independent,
          e.mask,
          e.bug,
          e.oss,
          e.fingerprint,
        ],
      )
    ).rows[0].decision_id;
    await c.query(
      `INSERT INTO decision_head VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(player_id,work_id) DO UPDATE SET decision_id=excluded.decision_id,fix_key=excluded.fix_key,outcome=excluded.outcome`,
      [j.player, work, id, e.fix, e.outcome],
    );
    ids.set(keyOf(e), id);
  }
  await c.query(
    `INSERT INTO coverage(player_id,repo_id,source,starts_on,ends_on,state,last_success,checked_epoch)
 SELECT player_id,repo_id,src,$2,$3,'complete',now(),$4 FROM selection
 CROSS JOIN unnest(ARRAY['push','pr','review','issue']) src WHERE player_id=$1 AND enabled AND verified_epoch=$4
 ON CONFLICT(player_id,repo_id,source,starts_on) DO UPDATE SET ends_on=excluded.ends_on,state='complete',
 last_success=now(),checked_epoch=excluded.checked_epoch,cursor_value=NULL,reason_code=NULL`,
    [j.player, j.floor, j.through, j.epoch],
  );

  const published = await c.query(
    `SELECT FROM snapshot WHERE player_id=$1 AND version=$2 AND access_epoch=$3 AND through_day=$4`,
    [j.player, j.previous, j.epoch, j.through],
  );
  if (changes.length || !published.rowCount) {
    const delta = new Map(
      history.awards.map((a) => [
        a.day + a.lane,
        { ...a, reason_code: "verified", sources: a.sources.map((k) => String(ids.get(k))).sort() },
      ]),
    );
    const heads = await c.query(
      `SELECT h.day::text,h.lane,l.allocation::integer[],array_agg(s.decision_id ORDER BY s.decision_id) AS sources
 FROM day_head h JOIN day_lane l USING(player_id,day,lane,version)
 JOIN lane_source s USING(player_id,day,lane,version)
 WHERE h.player_id=$1 GROUP BY h.day,h.lane,l.allocation`,
      [j.player],
    );
    for (const { day, lane, allocation, sources } of heads.rows) {
      const k = day + lane,
        next = delta.get(k);
      if (!next)
        delta.set(k, { day, lane, allocation: zeros(), sources: [], reason_code: "withdrawn" });
      else if (
        String(next.sources) === String(sources) &&
        String(next.allocation) === String(allocation)
      )
        delta.delete(k);
    }
    const replayJob = (
      await c.query(
        `INSERT INTO job(player_id,access_epoch,kind,dedupe_key,state,lease_owner,lease_until,fence)
 SELECT player_id,access_epoch,'replay',job_id::text,'leased',lease_owner,lease_until,fence FROM job
 WHERE ${valid} RETURNING job_id`,
        bind(j),
      )
    ).rows[0].job_id;
    const version = (
      await c.query(`SELECT publish($1,$2,$3,$4,$5,$6,$7,'v1-pilot.1/github.1',$8) AS v`, [
        j.player,
        replayJob,
        j.fence,
        j.worker,
        j.revision,
        j.previous,
        j.through,
        JSON.stringify([...delta.values()]),
      ])
    ).rows[0].v;
    for (const [badge, day] of history.grants)
      await c.query(
        "INSERT INTO badge_grant(player_id,badge_id,version,earned_on) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
        [j.player, badge, version, day],
      );
    for (const [form, day] of history.forms)
      await c.query("INSERT INTO form_grant VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING", [
        j.player,
        ...form.split(":"),
        version,
        day,
      ]);
  }
  const summary = {
    full: j.scanFrom === j.floor,
    through: j.through,
    today: j.today,
    preview: preview.map(({ lane, allocation }) => ({ lane, allocation })),
    shipDays: history.shipDays,
    testDays: history.testDays,
    activeDays: history.activeDays,
    held: decisions.filter((d) => d.outcome === "held").length,
    excluded: decisions.filter((d) => d.outcome === "excluded").length,
  };
  if (
    !(
      await c.query(
        `UPDATE job SET state='done',lease_owner=NULL,lease_until=NULL,finished_at=now(),summary=$4 WHERE ${valid}`,
        [...bind(j), summary],
      )
    ).rowCount
  )
    throw Error("Lease expired");
}
