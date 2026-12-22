import assert from "node:assert/strict";
import { test } from "node:test";
import {
  badgeProgress,
  evolutionLevels,
  levelProgress,
  minimumXP,
  rewardRecap,
  skills,
  zeros,
} from "../packages/domain/dist/index.js";

test("Each evolution crosses its exact character XP boundary", () => {
  assert.deepEqual(evolutionLevels.map(minimumXP), [0, 324, 1584, 5684]);
  for (const level of evolutionLevels) {
    const xp = minimumXP(level);
    assert.equal(levelProgress(xp).level, level);
    assert.equal(levelProgress(xp).within, 0);
    if (level > 1) assert.equal(levelProgress(xp - 1).remaining, 1);
  }
});
test("All seven skills advance independently and previously earned badges survive a correction", () => {
  for (const [slot, [, id]] of skills.entries()) {
    const points = zeros();
    points[slot] = 324;
    const badges = badgeProgress(points, {}, { shipDays: 18, testDays: 9, activeDays: 21 });
    assert.equal(new Set(badges.map((b) => b.id)).size, 15);
    assert.equal(badges[1].progress, 18);
    assert.equal(badges[5].progress, 21);
    assert.equal(badges[6].progress, 9);
    assert.equal(badges[7].progress, 10);
    assert.deepEqual(
      badges
        .slice(8)
        .filter((b) => b.progress === 10)
        .map((b) => b.id),
      [id],
    );
    const retained = badgeProgress(zeros(), { [id]: "2026-12-21" }, null)[slot + 8];
    assert.equal(retained.earnedOn, "2026-12-21");
    assert.equal(retained.progress, 10);
  }
});
test("Recaps preserve multi-tier unlocks, general XP and zero-net reallocations without repeat grants", () => {
  const before = zeros(),
    after = zeros();
  assert.equal(rewardRecap("1", false, before, after, [], []), null);
  after[3] = 5684;
  after[7] = 20;
  const forms = ["adept", "ascendant", "mythic"].map((tier) => ({ slot: 3, tier }));
  const r = rewardRecap("5", false, before, after, forms, ["architect"]);
  assert.deepEqual(
    r.party[0].unlocked,
    forms.map((f) => f.tier),
  );
  assert.equal(r.general, 20);
  assert.equal(r.player.xp, 5704);
  const corrected = [...after];
  corrected[3] -= 20;
  corrected[0] += 20;
  const next = rewardRecap("6", false, after, corrected, [], []);
  assert.equal(next.player.xp, 0);
  assert.deepEqual(
    next.party.map((c) => c.xp),
    [20, -20],
  );
  assert.deepEqual(next.badges, []);
  assert.deepEqual(
    next.party.flatMap((c) => c.unlocked),
    [],
  );
});
