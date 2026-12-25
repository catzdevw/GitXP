import { useEffect, useState } from "react";
import { badge, cast } from "./art";
import { useGame } from "./game";
import { api, authorize, type Live } from "./github";
import { Icon } from "./Icon";

const lanes: Record<string, string> = {
  ship: "Ship",
  collaboration: "Collaborate",
  review: "Review",
  report: "Report",
};
function split(allocation: number[]) {
  return allocation
    .map((xp, i) => (xp ? `${cast[i]?.name ?? "General"} +${xp}` : ""))
    .filter(Boolean)
    .join(" · ");
}
export function SyncPanel({ live }: { live: Live }) {
  const { go, route } = useGame();
  const { lastSync: job, snapshot, today, selection, busy, sync, syncError } = live;
  const waiting = !!job?.pollAfterSeconds || busy;
  const stats = snapshot?.stats;
  const blocked = job?.blocker;
  const gap = job?.coverage?.gaps[0];
  const selected = selection.repoIds.length > 0;
  const feedback = !selected
    ? "Choose a repository to start tracking contributions."
    : busy
      ? "Joining the sync queue…"
      : !job
        ? `Sync selected repositories from ${selection.historyFloor}. Today’s XP stays provisional until midnight in ${selection.scoringZone}.`
        : job.phase === "queued"
          ? "Waiting for the worker…"
          : job.phase === "scanning"
            ? "Checking commits, merged pull requests, reviews and issues…"
            : job.phase === "delayed"
              ? blocked === "github_rate_limited"
                ? "GitHub’s request limit was reached. GitXP will retry automatically."
                : "GitXP couldn’t finish reading GitHub history. It will retry automatically."
              : job.phase === "complete"
                ? snapshot?.player.xp === 0
                  ? "No eligible work on closed days yet."
                  : "Progress updated."
                : blocked === "repository_access_changed"
                  ? "Review access and save only public repositories. GitXP requires Metadata read access only."
                  : blocked === "reauthorization_required"
                    ? "Reconnect GitHub, then retry the sync."
                    : blocked === "scan_limit" || blocked === "incomplete_push"
                      ? "History is incomplete. Try a smaller selection. No changes were published."
                      : "Sync interrupted. Your last verified totals are safe.";
  return (
    <div className="syncBox">
      <div className="syncLead">
        <div>
          <p role="status">{syncError || feedback}</p>
          {gap && (
            <small>
              Incomplete {gap.source === "pr" ? "pull request" : gap.source} history ·{" "}
              {gap.fromDate} – {gap.toDate}
            </small>
          )}
          {snapshot && (
            <small>
              Settled through {snapshot.throughDate} · {selection.scoringZone}
              {job?.lastSuccessAt && ` · Last sync ${new Date(job.lastSuccessAt).toLocaleString()}`}
            </small>
          )}
          {stats && !!(stats.held + stats.excluded) && (
            <small>
              {stats.held} held for missing evidence · {stats.excluded} excluded or repeated
            </small>
          )}
        </div>
        <div className="syncActions">
          {job?.nextAction === "reconnect" && (
            <button type="button" className="outlineP" onClick={() => authorize(true)}>
              Reconnect
            </button>
          )}
          {selected ? (
            <button type="button" className="cta" disabled={waiting} onClick={sync}>
              <Icon name="sync" />
              {waiting ? "Syncing…" : "Sync GitHub"}
            </button>
          ) : (
            <button type="button" className="cta" onClick={() => go("setup")}>
              Select repositories
            </button>
          )}
        </div>
      </div>
      {today && (
        <div className="dailySync">
          <div className="syncLead">
            <b>Today · provisional</b>
            {route !== "activity" && (
              <button type="button" className="dLink" onClick={() => go("activity")}>
                View activity <Icon name="right" />
              </button>
            )}
          </div>
          <div className="syncGrid">
            {Object.entries(lanes).map(([key, name]) => {
              const parts = today.lanes.find((l) => l.lane === key)?.allocation ?? [];
              const amount = parts.reduce((a, b) => a + b, 0);
              return (
                <div key={key} className={amount ? "met" : ""}>
                  <b>{name}</b>
                  <span>{amount ? `+${amount} XP` : "—"}</span>
                  {amount > 0 && <small>{split(parts)}</small>}
                </div>
              );
            })}
          </div>
          <small>
            Each reward counts once a day across all repositories. Sync after midnight to settle
            today’s XP.
          </small>
        </div>
      )}
    </div>
  );
}

type Source = { kind: string; id: string };
type Entry = { day: string; lane: string; amount: number; allocation: number[]; sources: Source[] };
type Page = { items: Entry[]; nextCursor: string | null };
function Proof({ source, n }: { source: Source; n: number }) {
  const [state, set] = useState("");
  const check = async () => {
    set("checking");
    try {
      const data = await api<{ url: string }>(`me/activity/${source.id}/source`);
      if (new URL(data.url).origin !== "https://github.com") throw Error();
      location.assign(data.url);
    } catch {
      set("failed");
    }
  };
  return (
    <button type="button" className="dLink" onClick={check} disabled={state === "checking"}>
      <Icon name="github" />
      {state === "checking"
        ? "Checking…"
        : state === "failed"
          ? "Access unavailable"
          : ({ pr: "Pull request", direct: "Commit", report: "Issue", review: "Review" }[
              source.kind
            ] ?? "Source") +
            " " +
            n}
    </button>
  );
}
export function Ledger() {
  const { live, data, go } = useGame();
  const [entries, set] = useState<Entry[]>([]),
    [cursor, more] = useState<string | null>(""),
    [error, fail] = useState(false),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (cursor === null) return;
    const ac = new AbortController();
    wait(true);
    fail(false);
    api<Page>(`me/activity${cursor ? `?cursor=${cursor}` : ""}`, { signal: ac.signal })
      .then((page) => {
        if (ac.signal.aborted) return;
        set((prev) => [...prev, ...page.items]);
        next(page.nextCursor);
      })
      .catch(() => {
        if (!ac.signal.aborted) fail(true);
      })
      .finally(() => {
        if (!ac.signal.aborted) wait(false);
      });
    return () => ac.abort();
  }, [cursor]);
  const [after, next] = useState<string | null>(null);
  const dates = new Map<string, Entry[]>();
  for (const entry of entries) {
    const group = dates.get(entry.day) ?? [];
    group.push(entry);
    dates.set(entry.day, group);
  }
  return (
    <section className="dCard dSection syncLedger">
      <h2>XP history</h2>
      {live?.snapshot && (
        <p>
          Through {live.snapshot.throughDate} · {data.streak} consecutive{" "}
          {data.streak === 1 ? "day" : "days"} · Personal best {data.best}
        </p>
      )}
      <p>Each daily total is split across the characters who earned it.</p>
      {[...dates].map(([day, group]) => {
        const earned = data.earned.filter((b) => b.earnedOn === day);
        const total = group.reduce((n, e) => n + e.amount, 0);
        return (
          <article key={day}>
            <div className="syncLead">
              <h3>{day}</h3>
              <strong>{total} XP</strong>
            </div>
            {group.map((e) => (
              <div className="ledgerLane" key={e.lane}>
                <b>
                  {lanes[e.lane]} · {e.amount ? `+${e.amount} XP` : "Withdrawn"}
                </b>
                {e.amount > 0 && <p>{split(e.allocation)}</p>}
                {e.sources.length > 0 && (
                  <details>
                    <summary>
                      {e.sources.length} verified {e.sources.length === 1 ? "source" : "sources"}
                    </summary>
                    <div className="syncActions">
                      {e.sources.map((s, i) => (
                        <Proof key={s.id} source={s} n={i + 1} />
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ))}
            {earned.length > 0 && (
              <div className="syncActions">
                {earned.map((b) => (
                  <button
                    type="button"
                    className="dLink"
                    key={b.id}
                    onClick={() => go("achievements")}
                  >
                    <img alt="" width="36" height="36" src={badge(b.id)} />
                    {b.title}
                  </button>
                ))}
              </div>
            )}
          </article>
        );
      })}
      {busy ? (
        <p role="status">Loading activity…</p>
      ) : error ? (
        <p role="alert">History is unavailable. Reload to try again.</p>
      ) : after ? (
        <button type="button" className="outlineP" onClick={() => more(after)}>
          Older activity
        </button>
      ) : (
        !entries.length && (
          <p>
            {live?.snapshot
              ? "No settled rewards yet. Land a meaningful change on the default branch to earn 20 XP."
              : "Your daily rewards will appear after the first completed sync."}
          </p>
        )
      )}
    </section>
  );
}
