// Run locally as an administrator with an authenticated GitHub CLI. No PAT in arguments.
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";

const repo = "catzdevw/GitXP";
const apply = process.argv[2] === "--apply";
function api(path = "", method = "GET", body) {
  const args = ["api", "--hostname", "github.com", "--method", method, `repos/${repo}${path}`];
  if (body) args.push("--input", "-");
  const result = execFileSync("gh", args, {
    input: body ? JSON.stringify(body) : undefined,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
  });
  return result ? JSON.parse(result) : undefined;
}
const project = api();
if (
  !project.permissions?.admin ||
  project.private ||
  project.default_branch !== "main" ||
  project.full_name !== repo
)
  throw Error("Expected the public GitXP repository, main and repository administrator access.");
const desired = {
  name: "GitXP protected main",
  target: "branch",
  enforcement: "active",
  conditions: { ref_name: { include: ["refs/heads/main"], exclude: [] } },
  bypass_actors: [],
  rules: [
    { type: "deletion" },
    { type: "non_fast_forward" },
    {
      type: "pull_request",
      parameters: {
        dismiss_stale_reviews_on_push: true,
        require_code_owner_review: false,
        require_last_push_approval: false,
        required_approving_review_count: 0,
        required_review_thread_resolution: true,
      },
    },
    {
      type: "required_status_checks",
      parameters: {
        strict_required_status_checks_policy: true,
        required_status_checks: [{ context: "verify", integration_id: 15368 }],
      },
    },
  ],
};
function getRule() {
  return api("/rulesets?includes_parents=false&per_page=100").find((r) => r.name === desired.name);
}
if (apply) {
  if (!getRule()) api("/rulesets", "POST", desired);
  api("", "PATCH", {
    security_and_analysis: {
      secret_scanning: { status: "enabled" },
      secret_scanning_push_protection: { status: "enabled" },
    },
  });
  for (const feature of [
    "vulnerability-alerts",
    "automated-security-fixes",
    "private-vulnerability-reporting",
  ])
    api(`/${feature}`, "PUT");
}
const ref = getRule();
const rule = ref && api(`/rulesets/${ref.id}`);
const security = api().security_and_analysis;
const checks = {
  main:
    rule?.enforcement === "active" &&
    rule.target === "branch" &&
    isDeepStrictEqual(rule.conditions.ref_name, desired.conditions.ref_name) &&
    rule.bypass_actors?.length === 0 &&
    desired.rules.every((w) =>
      rule.rules.some(
        (r) =>
          r.type === w.type &&
          Object.entries(w.parameters ?? {}).every(([k, v]) =>
            isDeepStrictEqual(r.parameters[k], v),
          ),
      ),
    ),
  scanning: security?.secret_scanning?.status === "enabled",
  pushProtection: security?.secret_scanning_push_protection?.status === "enabled",
  privateReports: api("/private-vulnerability-reporting").enabled,
  dependabot: api("/automated-security-fixes").enabled,
};
api("/vulnerability-alerts");
console.table(checks);
if (!Object.values(checks).every(Boolean)) process.exitCode = 1;
