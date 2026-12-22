import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  equipped,
  events,
  fields,
  maxTier,
  parseRoster,
  projection,
  returning,
  summarize,
} from "../apps/web/src/model.ts";
import { bind, frame } from "../assets/motion/motion.mjs";
import { skills, tiers } from "../packages/domain/dist/index.js";

test("Dashboard reconciles settled XP, split contributions and earned badges", () => {
  const rows = events(returning());
  const d = summarize(rows);
  assert.equal(d.total, 1935);
  assert.equal(d.streak, 12);
  assert.equal(d.earned.length, 5);
  assert.equal(d.points[0], 475);
  assert.equal(d.points[1], 320);
  assert.equal(
    d.total,
    rows.filter((e) => e.status === "Settled").reduce((n, e) => n + e.amount, 0),
  );
  assert.equal(summarize(rows.filter((e) => e.day === 0)).total, 0);
});
test("Onboarding uses selected projects and handles an empty import", () => {
  const player = { ...returning(), kind: "new", repos: [1, 3] };
  const d = summarize(events(player));
  assert.equal(d.total, 40);
  assert.equal(d.points[1], 20);
  assert.equal(d.points[6], 20);
  assert.equal(projection(player, ["xp"]), null);
  const empty = summarize(events({ ...player, kind: "empty" }));
  assert.equal(empty.progress.level, 1);
  assert.equal(empty.earned.length, 0);
});
test("Equipment respects skill unlocks independently of overall level", () => {
  assert.deepEqual([0, 323, 324, 1583, 1584, 5683, 5684].map(maxTier), [0, 0, 1, 1, 2, 2, 3]);
  const player = returning(),
    d = summarize(events(player));
  assert.equal(equipped(player, d, 0), 1);
  player.looks = { 0: 0, 1: 3 };
  assert.equal(equipped(player, d, 0), 0);
  assert.equal(equipped(player, d, 1), 0);
});
test("Card replays public activity, applies a field allowlist and fails closed", () => {
  const player = returning();
  assert.deepEqual(projection(player, ["xp"]), { xp: 1035 });
  assert.deepEqual(projection(player, ["identity"]), { identity: "@mina-dev" });
  const card = projection(player, Object.keys(fields));
  assert.equal(card.classes[1], 1);
  assert.equal(card.classes[6], 1);
  assert.doesNotMatch(JSON.stringify(card), /quest-api|field-notes|repo|date|1935/);
  for (const access of ["partial", "lost", "delay", "fail"])
    assert.equal(projection({ ...player, access }, ["xp"]), null);
  assert.equal(projection(player, []), null);
});
test("Read-only roster orders the server response and rejects incomplete or malformed data", () => {
  const rows = skills
    .map(([skill, classId]) => ({
      skill,
      classId,
      progress: { xp: 0 },
      equipped: "initiate",
      unlocked: ["initiate"],
    }))
    .reverse();
  assert.equal(parseRoster(rows)[0].classId, "frontend-mage");
  assert.throws(() => parseRoster(rows.slice(1)));
  assert.throws(() => parseRoster([...rows.slice(1), rows[1]]));
  assert.throws(() => parseRoster([{ ...rows[0], equipped: "mythic" }, ...rows.slice(1)]));
  assert.throws(() => parseRoster([{ ...rows[0], progress: { xp: -1 } }, ...rows.slice(1)]));
});
test("Every illustration binds to its rig and produces valid motion samples", () => {
  const rig = JSON.parse(readFileSync("assets/motion/rig.json", "utf8"));
  for (const [, id] of skills) {
    const roster = {
      [id]: tiers.map((tier) => {
        const file = `${id}/${tier}.svg`;
        return bind(
          readFileSync(`assets/characters/${file}`, "utf8").replaceAll("\r\n", "\n"),
          rig[file],
        );
      }),
    };
    for (const [index] of tiers.entries()) {
      for (const action of ["idle", "magic", "xp", "level", "evolve"]) {
        if (index === 3 && action === "evolve") continue;
        const svg = frame(roster, id, index, action, 1.5, "test");
        assert.match(svg, /^<svg /);
        assert.doesNotMatch(svg, /undefined|NaN|BLINK/);
      }
    }
  }
});
