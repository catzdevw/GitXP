import { calendar, type Evidence } from "@gitxp/domain";
import { Failure, GithubReader, type Grant, unavailable } from "@gitxp/github";
import { classify } from "./classify.js";

type Row = Record<string, unknown>;
function row(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) return unavailable();
  return value as Row;
}
function rows(value: unknown) {
  if (!Array.isArray(value)) return unavailable();
  return value.map(row);
}
function number(v: unknown) {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 1) return unavailable();
  return String(v);
}
function human(v: unknown) {
  return v && row(v).type === "User" ? number(row(v).id) : null;
}
function sha(v: unknown) {
  if (typeof v !== "string" || !/^[a-f0-9]{40}$/.test(v)) return unavailable();
  return v;
}
function time(v: unknown) {
  if (typeof v !== "string" || !Number.isFinite(Date.parse(v))) return unavailable();
  return new Date(v).toISOString();
}
function substantive(v: unknown) {
  return (
    typeof v === "string" &&
    new Set(v.toLowerCase().match(/[\p{L}\d]+/gu)).size >= 5 &&
    v.trim().length >= 30
  );
}
export interface Scope {
  github: string;
  zone: string;
  floor: string;
  scanFrom?: string;
  today: string;
  selected: { repo: string; installation: string }[];
}
export function bounded(send: typeof fetch, guard: () => Promise<void>, max = 600): typeof fetch {
  return async (url, init) => {
    if (--max < 0) throw new Failure(503, "scan_limit");
    await guard();
    return send(url, init);
  };
}
export class Collector extends GithubReader {
  gap?: { repoId: string; source: string; fromDate: string; toDate: string };
  constructor(
    private readonly token: string,
    private readonly scope: Scope,
    send: typeof fetch,
  ) {
    super(send);
  }
  private async page(path: string) {
    const response = await this.response(`https://api.github.com${path}`, this.headers(this.token));
    const link = response.headers.get("link")?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
    let next: string | undefined;
    if (link) {
      const url = new URL(link);
      if (
        url.origin !== "https://api.github.com" ||
        url.username ||
        url.password ||
        !/^\/(?:repos\/|repositories\/)/.test(url.pathname)
      )
        return unavailable();
      // GitHub may return a numeric repository URL in its Link header.
      next = url.pathname + url.search;
    }
    if (response.status !== 200) return unavailable();
    return { data: (await response.json()) as unknown, next };
  }
  private async *list(path: string) {
    let url: string | undefined = `${path + (path.includes("?") ? "&" : "?")}per_page=100`;
    while (url) {
      const page = await this.page(url);
      yield* rows(page.data);
      url = page.next;
    }
  }
  private async all(path: string) {
    const result: Row[] = [];
    for await (const item of this.list(path)) result.push(item);
    return result;
  }
  private async grants() {
    const catalog = await this.catalog(this.token);
    return this.scope.selected.map((s) => {
      const grant = catalog.rows.find(
        (g) => g.repo_id === s.repo && g.installation_id === s.installation,
      );
      if (!grant || !grant.branch || !/^[-\w.]+\/[-\w.]+$/.test(grant.name))
        throw new Failure(403, "repository_access_changed");
      return grant;
    });
  }
  async collect() {
    if ((await this.user(this.token)).githubId !== this.scope.github)
      throw new Failure(403, "reauthorization_required");
    const grants = await this.grants(),
      result: Evidence[] = [];
    for (const grant of grants) result.push(...(await this.repository(grant)));
    this.gap = undefined;
    if (JSON.stringify(grants) !== JSON.stringify(await this.grants()))
      throw new Failure(403, "repository_access_changed");
    return result;
  }
  private async repository(grant: Grant) {
    const { github, zone, floor, today } = this.scope,
      local = calendar(zone);
    const repo = grant.repo_id,
      root = `/repos/${grant.name}`;
    const gap = {
      repoId: repo,
      source: "pr",
      fromDate: this.scope.scanFrom ?? floor,
      toDate: today,
    };
    this.gap = gap;
    const meta = row((await this.page(root)).data);
    if (
      meta.visibility !== "public" ||
      meta.private !== false ||
      number(meta.id) !== repo ||
      meta.default_branch !== grant.branch
    )
      throw new Failure(403, "repository_access_changed");
    const branch = encodeURIComponent(String(grant.branch));
    const evidence: Evidence[] = [];
    const start = new Date(Date.parse(this.scope.scanFrom ?? floor) - 86400000).toISOString();
    const base = (at: string, kind: Evidence["kind"], ref: string, fix: string): Evidence => ({
      repo,
      kind,
      ref,
      fix,
      at,
      day: local(at).day,
      actorAt: null,
      independent: false,
      mask: 0,
      bug: false,
      oss: false,
      fingerprint: null,
    });
    const inside = (at: string) => local(at).day >= floor && local(at).day <= today;
    const landed = new Map<string, { fix: string; by: string; at: string; ship?: Evidence }>();
    for await (const pr of this.list(
      `${root}/pulls?state=closed&sort=updated&direction=desc&base=${branch}`,
    )) {
      if (time(pr.updated_at) < start) break;
      if (!pr.merged_at || row(pr.base).ref !== grant.branch) continue;
      const at = time(pr.merged_at),
        author = human(pr.user),
        ref = number(pr.number),
        fix = `${repo}:pr:${ref}`;
      if (!inside(at) || !author) continue;
      const path = `${root}/pulls/${ref}`;
      gap.source = "review";
      const reviews = await this.all(`${path}/reviews`);
      const candidates = reviews.filter(
        (r) =>
          ["APPROVED", "CHANGES_REQUESTED", "COMMENTED"].includes(String(r.state)) &&
          r.submitted_at &&
          time(r.submitted_at) <= at &&
          human(r.user) &&
          human(r.user) !== author &&
          (author === github || human(r.user) === github),
      );
      gap.source = "pr";
      const files = await this.all(`${path}/files`);
      if (files.length >= 3000) throw new Failure(503, "scan_limit");
      const changes = classify(files);
      const ship =
        author === github
          ? {
              ...base(at, "pr", ref, fix),
              mask: changes.mask,
              fingerprint: changes.fingerprint,
              reason: changes.reason,
            }
          : undefined;
      if (ship) {
        if (human(pr.merged_by) === github) ship.actorAt = at;
        else if (pr.created_at && time(pr.created_at) <= at) ship.actorAt = time(pr.created_at);
        evidence.push(ship);
      }
      if (changes.reason) continue;
      // REST 2026-03-10 omits merge_commit_sha. A PR's head can differ from its landing commit.
      landed.set(ref, { fix, by: author, at, ship });
      if (!candidates.length) continue;
      gap.source = "review";
      const comments = await this.all(`${path}/comments`);
      let review: Evidence | undefined;
      for (const r of candidates.sort((a, b) =>
        time(a.submitted_at).localeCompare(time(b.submitted_at)),
      )) {
        const when = time(r.submitted_at);
        const reviewer = human(r.user);
        for (const c of comments) {
          if (
            c.pull_request_review_id !== r.id ||
            human(c.user) !== reviewer ||
            !substantive(c.body) ||
            (c.updated_at && time(c.updated_at) > at) ||
            typeof c.path !== "string" ||
            !changes.paths.has(c.path) ||
            c.in_reply_to_id
          )
            continue;
          const replied = comments.some(
            (reply) =>
              reply.in_reply_to_id === c.id &&
              human(reply.user) === author &&
              time(reply.created_at) >= when &&
              time(reply.created_at) <= at,
          );
          if (
            ship &&
            (r.commit_id === row(pr.head).sha ||
              (r.state === "CHANGES_REQUESTED" &&
                replied &&
                c.position === null &&
                c.original_commit_id &&
                c.original_commit_id !== row(pr.head).sha))
          )
            ship.independent = true;
          if (!ship && replied && inside(when)) {
            review ??= { ...base(when, "review", ref, fix), actorAt: when, independent: true };
            review.mask |= changes.paths.get(c.path) ?? 0;
          }
        }
      }
      if (review) evidence.push(review);
      if (
        ship?.independent &&
        meta.visibility === "public" &&
        !meta.fork &&
        !meta.mirror_url &&
        grant.account_id !== github &&
        meta.permissions &&
        row(meta.permissions).push === false &&
        meta.license
      ) {
        const license = row(meta.license).spdx_id;
        ship.oss = typeof license === "string" && !["NOASSERTION", "NONE"].includes(license);
      }
    }
    const associations = new Map<string, Row[]>();
    const associatedPulls = async (commit: string) => {
      const known = associations.get(commit);
      if (known) return known;
      const pulls = await this.all(`${root}/commits/${commit}/pulls`);
      associations.set(commit, pulls);
      return pulls;
    };
    // Resolve only potential fixes. A PR association alone could also be an intermediate commit.
    gap.source = "issue";
    if (meta.has_issues !== false) {
      for await (const issue of this.list(
        `${root}/issues?state=closed&since=${encodeURIComponent(start)}`,
      )) {
        if (
          issue.pull_request ||
          !issue.closed_at ||
          !inside(time(issue.closed_at)) ||
          issue.state_reason === "not_planned"
        )
          continue;
        const reporter = human(issue.user),
          created = time(issue.created_at),
          ref = number(issue.number);
        if (
          !reporter ||
          !substantive(issue.body) ||
          !/\b(repro(?:duce|duction)?|steps|expected|actual|error|fails?|crash)\b/i.test(
            String(issue.body),
          )
        )
          continue;
        const events = await this.all(`${root}/issues/${ref}/timeline`);
        const close = events.filter((e) => e.event === "closed").at(-1);
        const commit = close?.commit_id;
        if (!landed.size || typeof commit !== "string" || !/^[a-f0-9]{40}$/.test(commit)) continue;
        if (
          close?.commit_url &&
          close.commit_url !== `https://api.github.com${root}/commits/${commit}`
        )
          continue;
        const pulls = (await associatedPulls(commit)).filter((p) => p.merged_at);
        if (pulls.length !== 1 || !pulls[0]) continue;
        const pr = number(pulls[0].number);
        const match = landed.get(pr);
        if (!match || created >= match.at || reporter === match.by) continue;
        const timeline = await this.all(`${root}/issues/${pr}/timeline`);
        if (!timeline.some((e) => e.event === "merged" && e.commit_id === commit)) continue;
        if (match.ship) match.ship.bug = true;
        if (reporter === github && inside(created))
          evidence.push({
            ...base(created, "report", ref, match.fix),
            independent: true,
            actorAt: created,
          });
      }
    }
    // GitHub's branch activity provides the landing instant. Commit author dates are untrusted.
    gap.source = "push";
    const commits = new Map<string, Evidence>();
    for await (const push of this.list(
      `${root}/activity?activity_type=push&ref=${branch}&direction=desc`,
    )) {
      const at = time(push.pushed_at ?? push.timestamp);
      if (at < start) break;
      if (
        !inside(at) ||
        push.ref !== `refs/heads/${grant.branch}` ||
        /^0+$/.test(String(push.before))
      )
        continue;
      const before = sha(push.before),
        after = sha(push.after);
      const comparison = await this.page(`${root}/compare/${before}...${after}?per_page=100`);
      const data = row(comparison.data),
        list = rows(data.commits);
      if (comparison.next || list.length !== data.total_commits || data.status !== "ahead")
        throw new Failure(503, "incomplete_push");
      for (const item of list) {
        const ref = sha(item.sha);
        if (human(item.author) !== github || rows(item.parents).length > 1) continue;
        const prior = commits.get(ref);
        if (prior) {
          if (at < prior.at) {
            prior.at = at;
            prior.day = local(at).day;
            prior.actorAt = human(push.pusher ?? push.actor) === github ? at : null;
          }
          continue;
        }
        const associated = await associatedPulls(ref);
        if (associated.some((p) => p.merged_at)) continue;
        const detail = await this.page(`${root}/commits/${ref}`);
        if (detail.next) throw new Failure(503, "incomplete_push");
        const commit = row(detail.data);
        if (commit.sha !== ref || human(commit.author) !== github) return unavailable();
        const change = classify(rows(commit.files));
        commits.set(ref, {
          ...base(at, "direct", ref, `${repo}:commit:${ref}`),
          mask: change.mask,
          fingerprint: change.fingerprint,
          actorAt: human(push.pusher ?? push.actor) === github ? at : null,
          reason: associated.length ? "held_association" : change.reason,
        });
      }
    }
    return [...evidence, ...commits.values()];
  }
}
