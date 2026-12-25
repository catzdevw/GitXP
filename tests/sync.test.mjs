import assert from "node:assert/strict";
import { test } from "node:test";
import { classify } from "../apps/worker/dist/classify.js";
import { bounded, Collector } from "../apps/worker/dist/collect.js";
import { calendar, levelProgress, replay, resolveRoles } from "../packages/domain/dist/index.js";

const day = "2026-08-01",
  at = `${day}T15:00:00.000Z`;
const base = {
  repo: "42",
  kind: "pr",
  ref: "1",
  fix: "1",
  day,
  at,
  actorAt: null,
  mask: 22,
  independent: true,
  bug: false,
  oss: false,
  fingerprint: "patch",
};
const calc = (entries, through = day) => replay(resolveRoles(entries), "Asia/Manila", through);
test("Four daily caps, role precedence, integer rotation, duplicate protection and provisional isolation", () => {
  const review = { ...base, kind: "review", fix: "2", ref: "2", mask: 1, fingerprint: null };
  const report = { ...review, kind: "report", fix: "3", ref: "3", mask: 127 };
  const items = [
    base,
    { ...base, repo: "24", ref: "8", fix: "4", fingerprint: "new" },
    review,
    report,
    { ...report, ref: "4", fix: "2" },
    { ...base, repo: "93", ref: "9", fix: "5", day: "2026-08-02", at: "2026-08-02T05:00:00Z" },
    {
      ...base,
      repo: "94",
      ref: "12",
      fix: "10",
      day: "2026-08-02",
      fingerprint: "today",
      at: "2026-08-02T05:00:03Z",
    },
  ];
  const result = calc(items);
  assert.deepEqual(result.balances, [10, 10, 10, 0, 10, 0, 0, 5]);
  assert.deepEqual(
    result.awards.map((a) => a.sources.length),
    [2, 2, 1, 1],
  );
  assert.deepEqual(result.awards[0].allocation, [0, 7, 7, 0, 6, 0, 0, 0]);
  assert.equal(result.provisional.length, 2);
  assert.equal(result.provisional[0].sources.length, 1);
  assert.deepEqual(calc([...items].reverse()), result);
  assert.equal(calc([{ ...base, independent: false, mask: 0 }]).balances[7], 20);
  assert.equal(calc([{ ...review, independent: false }]).awards.length, 0);
  assert.throws(() => calc([base, base]), /Conflicting/);
});
test("IANA dates cross daylight saving and midnight; award tiers and achievements only on closed days", () => {
  const local = calendar("America/New_York");
  assert.equal(local("2026-03-08T04:59:00Z").day, "2026-03-07");
  assert.equal(local("2026-03-08T07:00:00Z").hour, 3);
  assert.deepEqual(local("2026-11-01T05:30:00Z"), local("2026-11-01T06:30:00Z"));
  const items = Array.from({ length: 285 }, (_, i) => {
    const date = new Date(Date.UTC(2025, 0, i + 1, 15)).toISOString();
    return {
      ...base,
      day: date.slice(0, 10),
      at: date,
      actorAt: date,
      ref: String(i + 1),
      fix: String(i),
      fingerprint: String(i),
      mask: 16,
      bug: true,
      oss: i === 0,
      independent: i === 0,
    };
  });
  const r = calc(items);
  assert.equal(levelProgress(r.balances[4]).level, 50);
  assert.equal(r.forms.size, 3);
  assert.equal(r.grants.size, 9);
  assert.equal(r.grants.get("testing-alchemist"), items[15].day);
  assert.equal(r.grants.get("consistency-master"), items[29].day);
  assert.equal(r.grants.get("quality-guardian"), items[49].day);
  assert.equal(r.grants.get("code-warrior"), items[99].day);
  assert.equal(calc(items, "2024-12-31").grants.size, 0);
});
test("Class evidence is ordered, filters noise and matches reversals across renamed paths", () => {
  const files = [
    "client/index.tsx",
    "api/route.ts",
    "db/mig.sql",
    ".github/workflows/a.yml",
    "auth/key.test.ts",
    "security/check.ts",
    "docs/db/query.sql",
  ].map((filename, i) => ({ filename, patch: `+useful improvement ${i}` }));
  assert.deepEqual(
    files.map((f) => classify([f]).mask),
    [1, 2, 4, 8, 16, 32, 64],
  );
  assert.equal(classify(files).mask, 127);
  assert.equal(
    classify([
      { filename: "dist/app.ts", patch: "+feature" },
      { filename: "auth/x.ts", patch: "-a = b\n+a=b" },
      { filename: "yarn.lock", patch: "+library" },
    ]).reason,
    "noise_only",
  );
  assert.equal(classify([{ filename: "logo.png", changes: 4 }]).reason, "held_missing_patch");
  assert.equal(
    classify(files).fingerprint,
    classify(
      files.reverse().map((f) => ({ filename: "other.ts", patch: f.patch.replace("+", "-") })),
    ).fingerprint,
  );
});

const user = (id) => ({ id, type: "User" });
const root = "/repos/owner/project",
  before = "b".repeat(40),
  after = "e".repeat(40);
const scope = {
  github: "1",
  selected: [{ repo: "42", installation: "3" }],
  floor: "2026-07-15",
  today: "2026-08-02",
  zone: "Asia/Manila",
};
function provider(path, url) {
  if (path === "/user") return { id: 1, login: "dev" };
  if (path === "/user/installations")
    return {
      total_count: 1,
      installations: [{ permissions: { metadata: "read" }, id: 3, account: { id: 5 } }],
    };
  if (path === "/user/installations/3/repositories")
    return {
      total_count: 1,
      repositories: [
        {
          id: 42,
          owner: { id: 5 },
          visibility: "public",
          private: false,
          default_branch: "main",
          full_name: "owner/project",
        },
      ],
    };
  if (path === root)
    return {
      id: 42,
      default_branch: "main",
      permissions: { push: false },
      visibility: "public",
      private: false,
      license: { spdx_id: "MIT" },
    };
  const p = path.slice(root.length);
  if (p === "/pulls") {
    if (url.searchParams.get("page") === "2") return [];
    return Response.json(
      [1, 2, 3].map((n) => ({
        number: n,
        base: { ref: "main" },
        head: { sha: before },
        merged_at: at,
        updated_at: at,
        user: user(n),
      })),
      { headers: { link: `<https://api.github.com${root}/pulls?page=2>; rel="next"` } },
    );
  }
  if (p.endsWith("/files")) return [{ filename: "client/a.ts", patch: `+updated function ${p}` }];
  if (p.endsWith("/reviews"))
    return [
      {
        id: 6,
        state: "COMMENTED",
        user: user(p.includes("/1/") ? 2 : 1),
        commit_id: before,
        submitted_at: "2026-08-01T12:00:00Z",
      },
    ];
  if (p.endsWith("/comments")) {
    const n = Number(p.split("/")[2]);
    return [
      {
        id: 4,
        user: user(n === 1 ? 2 : 1),
        path: "client/a.ts",
        pull_request_review_id: 6,
        body: n === 3 ? "LGTM" : "Consider the empty case here before sorting this array.",
      },
      { id: 5, in_reply_to_id: 4, user: user(n), created_at: "2026-08-01T13:00:00Z" },
    ];
  }
  if (p === "/issues")
    return [1, 3].map((n) => ({
      number: n + 10,
      user: user(n === 3 ? 1 : 3),
      created_at: "2026-08-01T09:00:00Z",
      closed_at: at,
      body: "Steps to reproduce the error when saving an empty array",
    }));
  if (p.endsWith("/timeline")) {
    const id = Number(p.split("/")[2]);
    const commit = String(id % 10).repeat(40);
    return id < 10
      ? [{ event: "merged", commit_id: commit }]
      : [
          {
            event: "closed",
            commit_id: commit,
            commit_url: `https://api.github.com${root}/commits/${commit}`,
          },
        ];
  }
  if (p === "/activity")
    return [{ ref: "refs/heads/main", before, after, pushed_at: at, pusher: user(1) }];
  if (p.startsWith("/compare/"))
    return {
      status: "ahead",
      total_commits: 4,
      commits: [
        { author: user(1), sha: after, parents: [{}] },
        { author: user(1), sha: "f".repeat(40), parents: [{}] },
        { author: user(1), sha: "1".repeat(40), parents: [{}] },
        { author: { type: "Bot", id: 1 }, sha: "c".repeat(40) },
      ],
    };
  if (p.endsWith("/pulls")) {
    const commit = p.split("/")[2];
    if (commit === after) return [];
    return [{ number: commit.startsWith("f") ? 4 : Number(commit[0]), merged_at: at }];
  }
  if (p === `/commits/${after}`)
    return {
      author: user(1),
      sha: after,
      files: [{ filename: "db/changes.sql", patch: "+create table project" }],
    };
  throw Error("Unexpected path");
}
test("Selected repository import verifies independent collaboration, inline reviews, reports, pushes and pagination", async () => {
  const paths = [];
  const send = async (path, init) => {
    const url = new URL(path);
    paths.push(url.href);
    assert.equal(url.origin, "https://api.github.com");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers["X-GitHub-Api-Version"], "2026-03-10");
    const data = provider(url.pathname, url);
    return data instanceof Response ? data : Response.json(data);
  };
  const evidence = await new Collector("fixture", scope, send).collect();
  assert.deepEqual(
    evidence.map((e) => e.kind),
    ["pr", "review", "report", "direct"],
  );
  assert.equal(evidence[0].bug, true);
  assert.equal(evidence[0].oss, true);
  assert.ok(paths.some((p) => p.endsWith("page=2")));
  assert.equal(paths.filter((p) => p.includes(`/commits/${"1".repeat(40)}/pulls`)).length, 1);
  assert.deepEqual(calc(evidence).balances, [30, 0, 10, 0, 0, 0, 0, 5]);
});
test("Merged PRs without merge_commit_sha earn XP, but intermediate commits and ambiguous links cannot prove a fix", async () => {
  const evidence = await new Collector("fixture", scope, async (path) => {
    const u = new URL(path);
    if (u.pathname.endsWith("/issues/1/timeline"))
      return Response.json([{ event: "merged", commit_id: before }]);
    if (u.pathname.endsWith(`/commits/${"3".repeat(40)}/pulls`))
      return Response.json([
        { number: 3, merged_at: at },
        { number: 2, merged_at: at },
      ]);
    const data = provider(u.pathname, u);
    return data instanceof Response ? data : Response.json(data);
  }).collect();
  assert.deepEqual(
    evidence.map((e) => e.kind),
    ["pr", "review", "direct"],
  );
  assert.equal(evidence[0].bug, false);
  assert.equal(calc(evidence).balances[0], 30);
});
test("Quota, scan ceiling and partial reads fail closed", async () => {
  await assert.rejects(
    () =>
      new Collector(
        "fixture",
        scope,
        async () => new Response(null, { status: 429, headers: { "retry-after": "180" } }),
      ).collect(),
    { code: "github_rate_limited", retrySeconds: 180 },
  );
  await assert.rejects(
    () =>
      new Collector(
        "fixture",
        scope,
        bounded(fetch, async () => {}, 0),
      ).collect(),
    { code: "scan_limit" },
  );
  await assert.rejects(
    () =>
      new Collector("fixture", scope, async (path) => {
        const u = new URL(path);
        if (u.pathname.endsWith("/issues")) return new Response(null, { status: 403 });
        const data = provider(u.pathname, u);
        return data instanceof Response ? data : Response.json(data);
      }).collect(),
    { code: "repository_access_changed" },
  );
});

test("Private, ambiguous and overprivileged sources never reach contribution endpoints", async () => {
  for (const permissions of [
    undefined,
    {},
    { metadata: "read", contents: "read" },
    { metadata: "read", pull_requests: "read" },
    { metadata: "write" },
  ]) {
    await assert.rejects(
      new Collector("fixture", scope, async (path) => {
        const u = new URL(path);
        assert.ok(["/user", "/user/installations"].includes(u.pathname));
        const data = provider(u.pathname, u);
        if (data.installations) data.installations[0].permissions = permissions;
        return Response.json(data);
      }).collect(),
      { code: "repository_access_changed" },
    );
  }
  for (const stage of ["catalog", "repository", "recheck"]) {
    for (const flags of [
      { visibility: "internal" },
      { visibility: "private" },
      { visibility: undefined },
      { private: true },
      { private: undefined },
    ]) {
      let checks = 0;
      await assert.rejects(
        new Collector("fixture", scope, async (path) => {
          const u = new URL(path);
          if (stage !== "recheck" && !u.pathname.startsWith("/user"))
            assert.equal(u.pathname, stage === "repository" ? root : "blocked");
          const data = provider(u.pathname, u);
          if (data.repositories && (stage === "catalog" || (stage === "recheck" && ++checks === 2)))
            Object.assign(data.repositories[0], flags);
          if (stage === "repository" && u.pathname === root) Object.assign(data, flags);
          return data instanceof Response ? data : Response.json(data);
        }).collect(),
        { code: "repository_access_changed" },
      );
    }
  }
});
