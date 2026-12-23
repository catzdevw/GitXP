import { minimumXP, skills } from "./index.js";
export const daily = { ship: 20, collaboration: 10, review: 10, report: 5 } as const;
export type Lane = keyof typeof daily;
export interface Evidence {
  repo: string;
  kind: "pr" | "direct" | "review" | "report";
  ref: string;
  fix: string;
  at: string;
  day: string;
  actorAt: string | null;
  independent: boolean;
  mask: number;
  bug: boolean;
  oss: boolean;
  fingerprint: string | null;
  reason?: string;
}
export const keyOf = (e: Evidence) => [e.repo, e.kind, e.ref].join(":");
export type Result = Evidence & {
  outcome: "eligible" | "excluded" | "held" | "withdrawn";
  reason: string;
};
export type Award = { day: string; lane: Lane; allocation: number[]; sources: string[] };
export const zeros = () => Array<number>(8).fill(0);
export const dayNumber = (day: string) => Date.parse(day) / 86400000;
export function calendar(zone: string) {
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hourCycle: "h23",
    hour: "2-digit",
  });
  return (iso: string) => {
    const parts = Object.fromEntries(
      fmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
    );
    return { day: [parts.year, parts.month, parts.day].join("-"), hour: Number(parts.hour) };
  };
}
const priority = { direct: 0, pr: 0, review: 1, report: 2 };
export function resolveRoles(input: Evidence[]): Result[] {
  const patches = new Set<string>(),
    fixes = new Set<string>(),
    seen = new Set<string>();
  const results: Result[] = [];
  for (const e of [...input].sort(
    (a, b) =>
      priority[a.kind] - priority[b.kind] ||
      a.at.localeCompare(b.at) ||
      keyOf(a).localeCompare(keyOf(b)),
  )) {
    const k = keyOf(e);
    if (seen.has(k)) throw Error("Conflicting work");
    seen.add(k);
    let reason = e.reason;
    if (!reason && priority[e.kind] > 0 && !e.independent) reason = "not_independent";
    if (!reason && fixes.has(e.fix)) reason = "same_fix";
    if (!reason && e.fingerprint && patches.has(e.fingerprint)) reason = "repeated_patch";
    if (!reason) {
      fixes.add(e.fix);
      if (e.fingerprint) patches.add(e.fingerprint);
    }
    results.push({
      ...e,
      outcome:
        reason === "withdrawn"
          ? "withdrawn"
          : reason?.startsWith("held_")
            ? "held"
            : reason
              ? "excluded"
              : "eligible",
      reason: reason ?? "verified",
    });
  }
  return results;
}

// Start at the oldest day. Each exact combination of skills has a rotating remainder.
export function replay(evidence: Result[], zone: string, through: string) {
  const local = calendar(zone);
  const days = new Map<string, Result[]>(),
    cursors = new Map<number, number>();
  for (const e of evidence) {
    if (e.outcome !== "eligible") continue;
    const list = days.get(e.day) ?? [];
    list.push(e);
    days.set(e.day, list);
  }
  const balances = zeros(),
    grants = new Map<string, string>(),
    forms = new Map<string, string>(),
    active: number[] = [];
  const awards: Award[] = [],
    provisional: Award[] = [];
  let shipDays = 0,
    testDays = 0;
  function unlock(id: string, day: string) {
    if (!grants.has(id)) grants.set(id, day);
  }
  for (const [day, work] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    const closed = day <= through;
    const ship = work.filter((e) => e.kind === "pr" || e.kind === "direct");
    const groups = {
      ship,
      collaboration: ship.filter((e) => e.kind === "pr" && e.independent),
      review: work.filter((e) => e.kind === "review"),
      report: work.filter((e) => e.kind === "report"),
    };
    for (const lane of Object.keys(daily) as Lane[]) {
      const group = groups[lane];
      if (!group.length) continue;
      const amount = daily[lane],
        mask = lane === "report" ? 0 : group.reduce((a, e) => a | e.mask, 0);
      const slots = skills.map((_, i) => i).filter((i) => mask & (1 << i));
      const allocation = zeros();
      if (!slots.length) allocation[7] = amount;
      else {
        const start = cursors.get(mask) ?? 0;
        slots.forEach((slot, i) => {
          allocation[slot] =
            Math.floor(amount / slots.length) +
            Number((i - start + slots.length) % slots.length < amount % slots.length);
        });
        cursors.set(mask, (start + amount) % slots.length);
      }
      const row = { day, lane, allocation, sources: group.map(keyOf).sort() };
      if (!closed) {
        provisional.push(row);
        continue;
      }
      awards.push(row);
      allocation.forEach((n, i) => {
        balances[i] = (balances[i] ?? 0) + n;
      });
    }
    if (!closed) continue;
    active.push(dayNumber(day));
    while ((active[0] ?? Infinity) <= dayNumber(day) - 42) active.shift();
    if (active.filter((n) => n > dayNumber(day) - 42).length >= 30)
      unlock("consistency-master", day);
    if (ship.length) {
      unlock("first-blood", day);
      if (++shipDays >= 100) unlock("code-warrior", day);
      if (ship.some((e) => e.mask & 16) && ++testDays >= 50) unlock("quality-guardian", day);
      if (ship.some((e) => e.bug)) unlock("bug-slayer", day);
      if (ship.some((e) => e.oss && e.independent)) unlock("open-source-hero", day);
    }
    if (
      work.some((e) => {
        if (!e.actorAt) return false;
        const { hour } = local(e.actorAt);
        return hour >= 22 || hour < 5;
      })
    )
      unlock("night-owl", day);
    skills.forEach(([, id], i) => {
      const xp = balances[i] ?? 0;
      if (xp >= minimumXP(10)) unlock(id, day);
      if (xp >= minimumXP(50)) unlock("architect", day);
      for (const [tier, min] of [
        ["adept", minimumXP(10)],
        ["ascendant", minimumXP(25)],
        ["mythic", minimumXP(50)],
      ] as const) {
        const k = [i + 1, tier].join(":");
        if (xp >= min && !forms.has(k)) forms.set(k, day);
      }
    });
  }
  return {
    awards,
    provisional,
    balances,
    grants,
    forms,
    shipDays,
    testDays,
    activeDays: active.filter((n) => n > dayNumber(through) - 42).length,
  };
}
