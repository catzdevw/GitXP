import { levelProgress, skills, type Tier } from "./index.js";

export const evolutionLevels = [1, 10, 25, 50] as const;
export const minimumXP = (level: number) => 2 * (level - 1) * (level + 8);

export type Counters = { shipDays: number; testDays: number; activeDays: number };
export function badgeProgress(
  points: number[],
  grants: Record<string, string>,
  stats: Counters | null,
) {
  const levels = skills.map((_, i) => levelProgress(points[i] ?? 0).level);
  function badge(id: string, unit = "verified_action", target = 1, value = 0) {
    const earnedOn = grants[id] ?? null;
    return { id, unit, target, progress: earnedOn ? target : Math.min(value, target), earnedOn };
  }
  return [
    badge("first-blood", "shipment"),
    badge("code-warrior", "dates", 100, stats?.shipDays),
    badge("bug-slayer"),
    badge("open-source-hero"),
    badge("night-owl"),
    badge("consistency-master", "dates", 30, stats?.activeDays),
    badge("quality-guardian", "dates", 50, stats?.testDays),
    badge("architect", "skill_level", 50, Math.max(...levels)),
    ...skills.map(([, id], i) => badge(id, "skill_level", 10, levels[i])),
  ];
}

export type RewardRecap = NonNullable<ReturnType<typeof rewardRecap>>;
export function rewardRecap(
  version: string,
  seen: boolean,
  before: number[],
  after: number[],
  forms: { slot: number; tier: Tier }[],
  badges: string[],
) {
  function change(from: number, to: number) {
    return { xp: to - from, fromLevel: levelProgress(from).level, level: levelProgress(to).level };
  }
  const total = (values: number[]) => values.reduce((sum, v) => sum + v, 0);
  const player = change(total(before), total(after));
  const party = skills
    .map(([, classId], i) => ({
      classId,
      slot: i,
      ...change(before[i] ?? 0, after[i] ?? 0),
      unlocked: forms.filter((f) => f.slot === i).map((f) => f.tier),
    }))
    .filter((c) => c.xp !== 0 || c.unlocked.length);
  const general = (after[7] ?? 0) - (before[7] ?? 0);
  if (!party.length && !badges.length && !general) return null;
  return { version, seen, player, party, general, badges };
}
