import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { levelProgress, skills, tiers } from "../packages/domain/dist/index.js";

test("pilot level boundaries, including every evolution", () => {
  for (const [xp, level] of [
    [0, 1],
    [19, 1],
    [20, 2],
    [323, 9],
    [324, 10],
    [1584, 25],
    [5684, 50],
  ]) {
    assert.equal(levelProgress(xp).level, level);
  }
  for (let level = 1; level <= 1000; level++) {
    const xp = 2 * (level - 1) * (level + 8);
    const cost = 20 + 4 * (level - 1);
    assert.deepEqual(levelProgress(xp), {
      xp,
      level,
      within: 0,
      nextCost: cost,
      remaining: cost,
      percent: 0,
    });
    assert.equal(levelProgress(xp + cost - 1).remaining, 1);
  }
  for (const xp of [-1, 0.5, NaN, Infinity, 2 ** 31])
    assert.throws(() => levelProgress(xp), RangeError);
});
test("roster and asset IDs match all 28 manifest entries", () => {
  const base = new URL("../assets/characters/", import.meta.url);
  const { characters } = JSON.parse(readFileSync(new URL("manifest.json", base), "utf8"));
  assert.equal(characters.length, 28);
  for (const [, id] of skills) {
    for (const [index, tier] of tiers.entries()) {
      const path = `${id}/${tier}.svg`;
      assert.equal(
        characters.find((c) => c.id === id && c.tier === tier && c.path === path)?.level,
        [1, 10, 25, 50][index],
      );
      assert.match(readFileSync(new URL(path, base), "utf8"), /viewBox="0 0 256 256"/);
    }
  }
});
