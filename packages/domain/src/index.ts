export const skills = [
  ["frontend", "frontend-mage"],
  ["backend", "backend-knight"],
  ["database", "database-golem"],
  ["devops", "devops-ranger"],
  ["testing", "testing-alchemist"],
  ["security", "security-sentinel"],
  ["documentation", "documentation-bard"],
] as const;
export const tiers = ["initiate", "adept", "ascendant", "mythic"] as const;
export type Tier = (typeof tiers)[number];
export type ClassId = (typeof skills)[number][1];
export interface Character {
  classId: ClassId;
  skill: (typeof skills)[number][0];
  progress: ReturnType<typeof levelProgress>;
  equipped: Tier;
  wardrobeRevision: string;
  unlocked: Tier[];
}

// Read model for v1-pilot.1. PostgreSQL balances are nonnegative int4 values.
export function levelProgress(xp: number) {
  if (!Number.isInteger(xp) || xp < 0 || xp > 2147483647) throw new RangeError("Invalid balance");
  const level = Math.floor((Math.sqrt(81 + 2 * xp) - 7) / 2);
  const within = xp - 2 * (level - 1) * (level + 8);
  const nextCost = 20 + 4 * (level - 1);
  return {
    xp,
    level,
    within,
    nextCost,
    remaining: nextCost - within,
    percent: Math.floor((100 * within) / nextCost),
  };
}
export * from "./progression.js";
export * from "./replay.js";
