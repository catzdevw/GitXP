import { databaseOptions, revision } from "./deployment.js";

export { incident, revision, validateHosted } from "./deployment.js";

import {
  badgeProgress,
  type Character,
  type Counters,
  evolutionLevels,
  levelProgress,
  minimumXP,
  rewardRecap,
  skills,
  tiers,
} from "@gitxp/domain";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { catalog, equipment, grants, players, snapshots } from "./schema.js";

export function connect(service: "api" | "worker") {
  const pool = new pg.Pool({
    ...databaseOptions(service),
    max: service === "api" ? 6 : 2,
    connectionTimeoutMillis: 2500,
    statement_timeout: 4000,
  });
  pool.on("error", () => console.error("Database connection interrupted"));
  const db = drizzle(pool);
  async function ready() {
    const capability =
      service === "api" ? "gitxp.worker_ready(text)" : "gitxp.worker_pulse(uuid,text)";
    const check = await pool.query(
      "SELECT has_function_privilege(current_user,$1,'EXECUTE') AND NOT pg_has_role(current_user,'gxp_owner','MEMBER') AS valid",
      [capability],
    );
    if (!check.rows[0]?.valid) throw Error("Expected a migrated, unprivileged service role");
    const result = await db.select().from(catalog).orderBy(catalog.skillId);
    if (
      result.length !== skills.length ||
      skills.some(
        ([code, id], i) =>
          result[i]?.code !== code || result[i]?.classId !== id || result[i]?.skillId !== i + 1,
      )
    ) {
      throw new Error("Unexpected skill catalog");
    }
  }
  async function read(token: string) {
    if (service !== "api") throw new Error("API connection required");
    return db.transaction(
      async (tx) => {
        // The session value is bound, transaction-local, and never a caller-provided player ID.
        await tx.execute(sql`select set_config('gitxp.session', ${token}, true)`);
        const baseline = sql`case when gitxp.player.reward_seen=gitxp.player.active_version then gitxp.player.reward_base else gitxp.player.reward_seen end`;
        const [owner] = await tx
          .select({
            id: players.playerId,
            version: players.activeVersion,
            balances: snapshots.balances,
            scoringZone: players.scoringZone,
            throughDate: snapshots.throughDate,
            publishedAt: sql<string>`to_char(${snapshots.publishedAt} at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
            ruleset: snapshots.ruleset,
            currentStreak: sql<number>`case when gitxp.snapshot.last_active=gitxp.snapshot.through_day then ${snapshots.currentStreak} else 0 end`,
            lastSync: sql<unknown>`gitxp.sync_view(null)`,
            seen: sql<boolean>`gitxp.player.reward_seen=gitxp.player.active_version`,
            baseline: sql<string>`(${baseline})::text`,
            before: sql<
              number[] | null
            >`(select to_jsonb(balances) from gitxp.snapshot prev where prev.player_id=${players.playerId} and prev.version=${baseline})`,
            newBadges: sql<
              string[] | null
            >`(select jsonb_agg(badge_id order by earned_on,badge_id) from gitxp.badge_grant where player_id=${players.playerId} and version>${baseline})`,
            rewards: sql<
              Record<string, string>
            >`coalesce((select jsonb_object_agg(badge_id,earned_on) from gitxp.badge_grant where player_id=${players.playerId}),'{}'::jsonb)`,
            stats: sql<Counters | null>`(select summary - 'preview' from gitxp.job where player_id=${players.playerId} and kind='sync' and state='done' order by finished_at desc limit 1)`,
            today: sql<unknown>`(select jsonb_build_object('day',summary->>'today','lanes',summary->'preview') from gitxp.job where player_id=${players.playerId} and kind='sync' and state='done' and access_epoch=gitxp.player.access_epoch and summary->>'today'=(now() at time zone ${players.scoringZone})::date::text order by finished_at desc limit 1)`,
            bestStreak: snapshots.bestStreak,
          })
          .from(players)
          .leftJoin(
            snapshots,
            and(
              eq(players.playerId, snapshots.playerId),
              eq(players.activeVersion, snapshots.version),
            ),
          )
          .where(sql`${players.playerId}=gitxp.session_player()`);
        if (!owner) return null;
        if (owner.version !== null && owner.balances?.length !== 8)
          throw new Error("Missing active balances");
        const rows = await tx
          .select({
            skillId: equipment.skillId,
            equipped: equipment.tier,
            revision: equipment.revision,
            tier: grants.tier,
            version: grants.version,
            earnedOn: grants.earnedOn,
          })
          .from(equipment)
          .innerJoin(
            grants,
            and(eq(grants.playerId, equipment.playerId), eq(grants.skillId, equipment.skillId)),
          )
          .where(eq(equipment.playerId, owner.id));
        const characters: Character[] = skills.map(([skill, classId], i) => {
          const slot = rows.filter((r) => r.skillId === i + 1);
          const first = slot[0];
          const unlocked = tiers.filter((t) => slot.some((r) => r.tier === t));
          const equipped = unlocked.find((t) => t === first?.equipped);
          if (!first || !equipped || slot.length !== unlocked.length)
            throw new Error("Invalid wardrobe");
          return {
            classId,
            skill,
            equipped,
            unlocked,
            progress: levelProgress(owner.balances?.[i] ?? 0),
            wardrobeRevision: String(first.revision),
          };
        });
        const {
          scoringZone,
          version,
          balances,
          throughDate,
          ruleset,
          currentStreak,
          bestStreak,
          publishedAt,
        } = owner;
        const badges = badgeProgress(balances ?? [], owner.rewards, owner.stats);
        const details = characters.map((character, i) => ({
          character,
          forms: tiers.map((tier, j) => {
            const grant = rows.find((r) => r.skillId === i + 1 && r.tier === tier);
            const level = evolutionLevels[j] ?? 1;
            return {
              tier,
              level,
              threshold: minimumXP(level),
              unlocked: !!grant,
              earnedOn: grant?.earnedOn ?? null,
            };
          }),
        }));
        const newForms = characters.flatMap((c, slot) =>
          c.unlocked
            .filter((tier) => {
              const grant = rows.find((r) => r.skillId === slot + 1 && r.tier === tier);
              return grant?.version != null && grant.version > BigInt(owner.baseline);
            })
            .map((tier) => ({ slot, tier })),
        );
        const settled =
          version === null || !balances
            ? null
            : {
                version: String(version),
                rewards: owner.rewards,
                stats: owner.stats,
                throughDate,
                ruleset,
                publishedAt,
                currentStreak,
                bestStreak,
                characters,
                player: levelProgress(balances.reduce((sum, n) => sum + n, 0)),
                allocation: {
                  skills: Object.fromEntries(skills.map(([skill], i) => [skill, balances[i]])),
                  general: balances[7],
                },
              };
        return {
          characters,
          details,
          badges,
          overview: {
            recap:
              version && balances
                ? rewardRecap(
                    String(version),
                    owner.seen,
                    owner.before ?? [],
                    balances,
                    newForms,
                    owner.newBadges ?? [],
                  )
                : null,
            scoringZone,
            settled,
            today: owner.today,
            lastSync: owner.lastSync,
            latestChange: null,
          },
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
  return {
    ready,
    async pulse(id: string) {
      await pool.query("SELECT gitxp.worker_pulse($1,$2)", [id, revision]);
    },
    async workerReady() {
      const result = await pool.query("SELECT gitxp.worker_ready($1) AS healthy", [revision]);
      return result.rows[0]?.healthy === true;
    },
    details: async (token: string) => (await read(token))?.details ?? null,
    badges: async (token: string) => (await read(token))?.badges ?? null,
    roster: async (token: string) => (await read(token))?.characters ?? null,
    overview: async (token: string) => (await read(token))?.overview ?? null,
    close: () => pool.end(),
  };
}
export { connectIdentity } from "./identity.js";
export { queue, type Task } from "./jobs.js";
