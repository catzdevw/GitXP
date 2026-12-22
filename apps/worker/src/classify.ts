import { skills } from "@gitxp/domain";
import { digest } from "@gitxp/github";

// v1-pilot.1, ordered by precedence. One class per path.
const excluded =
  /(^|\/)(node_modules|vendor|generated|coverage|dist|build|snapshots|__snapshots__)(\/|$)|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|.*\.lock|.*\.min\.(css|js)|.*\.map|.*\.generated\..*)$/i;
const patterns = [
  ["documentation", /(^|\/)(docs?|guides?)\/|\.(md|mdx|rst|adoc)$/i],
  [
    "testing",
    /(^|\/)(__tests__|tests?|specs?|e2e|cypress)\/|\.(spec|test)\.[^/]+$|(^|\/)(test_[^/]+\.py|[^/]+_test\.(py|go))$/i,
  ],
  [
    "devops",
    /(^|\/)(\.github\/workflows|ci|infra|deploy|k8s|terraform)\/|(^|\/)(dockerfile(\..+)?|compose\.ya?ml|\.gitlab-ci\.yml)$|\.tf$/i,
  ],
  ["security", /(^|\/)(auth|authorization|security|permissions|access-control)\/|\.rego$/i],
  ["database", /(^|\/)(db|database|migrations?|prisma)\/|\.(sql|prisma)$/i],
  [
    "frontend",
    /(^|\/)(frontend|client|ui|components|views)\/|\.(jsx|tsx|vue|svelte|css|scss|html|svg)$/i,
  ],
  ["backend", /(^|\/)(backend|server|api|routes|services|controllers|workers)\//i],
] as const;
export function classify(files: Record<string, unknown>[]) {
  const paths = new Map<string, number>(),
    changes: string[] = [];
  let mask = 0,
    missing = false;
  for (const f of files) {
    if (typeof f.filename !== "string") throw Error("Missing filename");
    const path = f.filename;
    if (excluded.test(path) || f.changes === 0) continue;
    if (typeof f.patch !== "string") {
      missing = true;
      continue;
    }
    const plus: string[] = [],
      minus: string[] = [];
    for (const line of f.patch.split("\n")) {
      const content = line.slice(1).trimEnd();
      if (!content.trim()) continue;
      if (line.startsWith("+")) plus.push(content);
      if (line.startsWith("-")) minus.push(content);
    }
    const normalized = (lines: string[]) => lines.join("").replace(/\s+/g, "");
    const a = normalized(plus),
      b = normalized(minus);
    if (a === b || !/[a-z0-9\p{L}]/iu.test(a + b)) continue;
    // Sort directions to catch reversals. Never persist code or paths.
    changes.push(
      JSON.stringify(
        [plus, minus].sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y))),
      ),
    );
    const hint = patterns.find(([, r]) => r.test(path))?.[0];
    const bit = hint ? 1 << skills.findIndex(([s]) => s === hint) : 0;
    mask |= bit;
    paths.set(path, bit);
  }
  return {
    paths,
    mask,
    fingerprint: changes.length ? digest(JSON.stringify(changes.sort())).toString("hex") : null,
    reason: changes.length ? undefined : missing ? "held_missing_patch" : "noise_only",
  };
}
