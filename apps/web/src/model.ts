import {
  type Character,
  evolutionLevels,
  levelProgress,
  minimumXP,
  skills,
  tiers,
} from "@gitxp/domain";
import { criteria, projects } from "./catalog.ts";

export const forms = ["Initiate", "Adept", "Ascendant", "Mythic"];
export const levels = evolutionLevels;
export const lanes = ["Ship", "Collaborate", "Review", "Report"];
export const rewards = [20, 10, 10, 5];
export const days = (n: number) => Array.from({ length: n }, (_, i) => i);
export const num = (n: number) => n.toLocaleString("en-US");
export const cost = minimumXP;
export const maxTier = (xp: number) =>
  levels.filter((l) => l <= levelProgress(xp).level).length - 1;
export function get<T>(xs: readonly T[], i: number): T {
  const v = xs[i];
  if (v === undefined) throw Error("Unknown catalog index");
  return v;
}
export const dateFor = (day: number) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(Date.UTC(2026, 11, 22 - day));
export type Access = "ok" | "partial" | "lost" | "delay" | "fail";
export type Player = {
  kind: "returning" | "new" | "empty";
  repos: number[];
  zone: string;
  looks: Record<number, number>;
  access: Access;
};
export const returning = (): Player => ({
  kind: "returning",
  repos: [0, 1, 2, 3],
  zone: "Asia/Manila",
  looks: {},
  access: "ok",
});
export type EventRow = {
  day: number;
  lane: number;
  slots: number[];
  title: string;
  repo: string;
  amount: number;
  status: "Settled" | "Pending" | "Excluded";
};

// Deterministic UI fixtures. No live roster, GitHub identity or server balance enters this model.
export function events(player: Player) {
  const rows: EventRow[] = [];
  function add(
    day: number,
    lane: number,
    slots: number[],
    title: string,
    repo: string,
    excluded = false,
  ) {
    rows.push({
      day,
      lane,
      slots,
      title,
      repo,
      status: excluded ? "Excluded" : day ? "Settled" : "Pending",
      amount: excluded ? 0 : get(rewards, lane),
    });
  }
  if (player.kind === "new") {
    for (const id of [...player.repos].reverse()) {
      const [repo, , slot, day, what] = get(projects, id);
      add(day, 0, [slot], `Ship ${what}`, repo);
    }
  }
  if (player.kind !== "returning") return rows;
  add(0, 2, [1], "Review session validation", "quest-api");
  add(0, 0, [0, 6], "Add a profile switcher", "pixel-studio");
  add(0, 0, [3], "Automated dependency bump", "build-tools", true);
  const names = [
    "Improve keyboard navigation",
    "Add a profile endpoint",
    "Index activity records",
    "Automate preview builds",
    "Improve regression coverage",
    "Validate session scope",
    "Update setup guide",
    "Report missing icons",
  ];
  const repos = [
    "pixel-studio",
    "quest-api",
    "quest-api",
    "build-tools",
    "build-tools",
    "quest-api",
    "field-notes",
    "pixel-studio",
  ];
  const schedule = [0, 4, 1, 0, 2, 3, 0, 6, 5, 1, 0, 4, 2, 1, 6, 0, 3];
  for (let day = 1; day <= 89; day++) {
    if (day === 13 || (day > 13 && [0, 6].includes(day % 7))) continue;
    const slot = get(schedule, (day - 1) % schedule.length);
    const slots = day === 1 ? [0, 4] : [slot];
    const title =
      day === 1
        ? "Improve the command menu"
        : day === 2
          ? "Fix a flaky login test"
          : get(names, slot);
    if (day % 9 === 0) add(day, 3, [7], get(names, 7), get(repos, 7));
    if (day % 3 === 0) {
      const review = (slot + 2) % 7;
      add(day, 2, [review], `Review · ${get(names, review)}`, get(repos, review));
    }
    if (day % 2 === 1) add(day, 1, slots, title, get(repos, slot));
    add(day, 0, slots, title, get(repos, slot));
  }
  return rows;
}
export function summarize(rows: EventRow[]) {
  const valid = rows.filter((e) => e.status === "Settled");
  const active = new Set(valid.map((e) => e.day));
  const points = days(8).map((i) =>
    valid.reduce((x, e) => x + (e.slots.includes(i) ? e.amount / e.slots.length : 0), 0),
  );
  const total = points.reduce((a, b) => a + b, 0);
  let streak = 0,
    best = 0,
    consistent: number | null = null;
  for (let j = 89; j > 0; j--) {
    streak = active.has(j) ? streak + 1 : 0;
    best = Math.max(streak, best);
    if (consistent === null && [...active].filter((n) => n >= j && n < j + 42).length >= 30)
      consistent = j;
  }
  const shipped = valid.filter((r) => r.lane === 0);
  const badges = criteria
    .map(([title, description], i) => {
      let day: number | null = null,
        value = 0,
        target = 1,
        unit = "";
      if (i === 0) day = shipped.at(-1)?.day ?? null;
      if (i === 2) day = shipped.find((e) => e.title === "Fix a flaky login test")?.day ?? null;
      if (i === 4) day = shipped.find((e) => e.day === 18)?.day ?? null;
      if ([1, 5, 6].includes(i)) {
        unit = "days";
        target = i === 1 ? 100 : i === 5 ? 30 : 50;
        if (i === 5) {
          day = consistent;
          value = consistent ? 30 : [...active].filter((n) => n <= 42).length;
        } else
          value = new Set(shipped.filter((e) => i === 1 || e.slots.includes(4)).map((e) => e.day))
            .size;
      }
      if (i >= 7) {
        unit = "levels";
        target = i === 7 ? 50 : 10;
        const xp = i === 7 ? Math.max(...points.slice(0, 7)) : get(points, i - 8);
        value = Math.min(target, levelProgress(xp).level);
        if (i >= 8) {
          let progress = 0;
          for (const row of [...valid].reverse()) {
            if (row.slots.includes(i - 8)) progress += row.amount / row.slots.length;
            if (progress >= cost(10)) {
              day = row.day;
              break;
            }
          }
        }
      }
      return {
        id: i,
        title,
        description,
        day,
        target,
        value,
        unit,
        earnedOn: day === null ? null : dateFor(day),
      };
    })
    .sort((a, b) => (a.day ?? 1000) - (b.day ?? 1000));
  const earned = badges.filter((b) => b.day !== null);
  return {
    rows,
    points,
    active,
    total,
    streak,
    best,
    badges,
    earned,
    progress: levelProgress(total),
  };
}
export type Summary = ReturnType<typeof summarize>;
export type Badge = Summary["badges"][number];
export function equipped(player: Player, data: Summary, index: number) {
  const max = maxTier(get(data.points, index)),
    n = player.looks[index];
  return n !== undefined && Number.isInteger(n) && n >= 0 && n <= max ? n : max;
}
export const fields = {
  identity: "GitHub handle",
  xp: "Level & XP",
  classes: "Skill levels",
  equipment: "Equipped forms",
  streak: "Current streak",
  badges: "Earned badges",
};
export type Field = keyof typeof fields;
export function projection(player: Player, chosen: Field[]) {
  if (player.access !== "ok" || !chosen.length) return null;
  const allowed = new Set<string>(
    projects.filter((p, i) => player.repos.includes(i) && p[1] === "Public").map((p) => p[0]),
  );
  const raw = events(player);
  const visible = summarize(raw.filter((r) => allowed.has(r.repo)));
  if (!visible.total) return null;
  const owner = summarize(raw);
  const permitted = skills.map((_, i) => {
    const t = equipped(player, owner, i);
    return t <= maxTier(get(visible.points, i)) ? t : null;
  });
  return {
    ...(chosen.includes("identity") && { identity: "@mina-dev" }),
    ...(chosen.includes("xp") && { xp: visible.total }),
    ...(chosen.includes("classes") && {
      classes: visible.points.slice(0, 7).map((n) => levelProgress(n).level),
    }),
    ...(chosen.includes("equipment") && { equipment: permitted }),
    ...(chosen.includes("streak") && { streak: visible.streak }),
    ...(chosen.includes("badges") && { badges: visible.earned.map((b) => b.id) }),
  };
}
export type Card = NonNullable<ReturnType<typeof projection>>;

// The public tour can use Phase 11's read-only session. Never fall back to fixture XP here.
export function parseRoster(input: unknown): Character[] {
  if (!Array.isArray(input) || input.length !== skills.length) throw Error("Invalid roster");
  return skills.map(([skill, id]) => {
    const row = input.find((r) => r?.classId === id);
    if (
      !row ||
      row.skill !== skill ||
      !tiers.includes(row.equipped) ||
      !Array.isArray(row.unlocked) ||
      !row.unlocked.includes(row.equipped) ||
      row.unlocked.some((tier: string) => !tiers.some((t) => t === tier))
    )
      throw Error("Invalid equipment");
    return { ...row, progress: levelProgress(row.progress.xp) };
  });
}
