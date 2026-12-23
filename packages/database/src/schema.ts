// Read-only Drizzle mappings. db/migrations owns DDL, policies, constraints and defaults.
import {
  bigint,
  date,
  integer,
  pgSchema,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const gx = pgSchema("gitxp");
const playerId = () => uuid("player_id").notNull();
const slot = () => smallint("skill_id").notNull();
export const players = gx.table("player", {
  playerId: playerId(),
  scoringZone: text("scoring_zone"),
  activeVersion: bigint("active_version", { mode: "bigint" }),
});
export const snapshots = gx.table("snapshot", {
  playerId: playerId(),
  version: bigint("version", { mode: "bigint" }).notNull(),
  throughDate: date("through_day", { mode: "string" }),
  ruleset: text("rules"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  currentStreak: integer("last_run"),
  bestStreak: integer("best_run"),
  // xp_vector is a domain over int4[] in the SQL schema.
  balances: integer("balances").array().notNull(),
});
export const catalog = gx.table("skill", {
  skillId: slot(),
  code: text("code").notNull(),
  classId: text("class_id").notNull(),
});
export const equipment = gx.table("equipment", {
  playerId: playerId(),
  skillId: slot(),
  tier: text("tier").notNull(),
  revision: bigint("revision", { mode: "bigint" }).notNull(),
});
export const grants = gx.table("form_grant", {
  playerId: playerId(),
  skillId: slot(),
  tier: text("tier").notNull(),
  earnedOn: date("earned_on", { mode: "string" }).notNull(),
  version: bigint("version", { mode: "bigint" }),
});
