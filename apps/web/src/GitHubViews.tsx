import { type CSSProperties, useEffect, useRef, useState } from "react";
import { asset, cast, image } from "./art";
import { Rack } from "./Collection";
import { guides } from "./catalog";
import { Squad } from "./Dashboard";
import { EntryNav } from "./Entry";
import { Twinkles, useGame, Zone } from "./game";
import { ApiError, authorize, type Live, type Repository, signOut, sources, write } from "./github";
import { Icon } from "./Icon";
import { get, num } from "./model";
import { RewardStrip } from "./Rewards";
import { SyncPanel } from "./SyncPanel";
import { Track } from "./Track";

const issues: Record<string, string> = {
  "auth-denied": "GitHub access was declined. You can try again whenever you’re ready.",
  "auth-expired": "This sign-in request expired or was already used. Start again in this browser.",
  "auth-mismatch": "Use the GitHub account you signed in with to verify this action.",
  "auth-configuration": "GitHub sign-in needs a configured GitHub App on this server.",
  "auth-unavailable": "GitHub couldn’t complete sign-in. Try again in a moment.",
};
export function AuthNotice() {
  const { route, signed, go } = useGame();
  return (
    <main id="uError">
      <div className="uErrorBox">
        <img alt="" src={image(5, 1)} />
        <h1>Sign-in paused</h1>
        <p role="alert">
          {issues[route] ?? "Couldn’t check your session. Check your connection and try again."}
        </p>
        <button
          type="button"
          className="cta"
          onClick={() => {
            if (!issues[route]) location.reload();
            else go(signed ? "home" : "sign-in");
          }}
        >
          {!issues[route] ? "Retry" : signed ? "Return home" : "Back to sign in"}
        </button>
        {route === "auth-configuration" && <a href="/?demo=1#sign-in">Explore the demo</a>}
      </div>
    </main>
  );
}

export function GitHubSetup({ live }: { live: Live }) {
  const { go, logout } = useGame();
  const editing = !live.session.onboardingRequired;
  const [step, move] = useState(editing ? 1 : 0);
  const [zone, setZone] = useState(
    live.selection.scoringZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [list, setList] = useState<Repository[]>([]);
  const [selected, choose] = useState(live.selection.repoIds);
  const [install, url] = useState("");
  const [status, setStatus] = useState("loading");
  const [attempt, refresh] = useState(0);
  const [query, search] = useState("");
  const [busy, wait] = useState(false);
  const [failure, fail] = useState("");
  const saveKey = useRef({ body: "", id: "" });
  const [id, message, bg, dots, glint] = get(guides, step);
  useEffect(() => {
    const ac = new AbortController();
    if (attempt > 0) setStatus("loading");
    sources(ac.signal)
      .then((data) => {
        if (ac.signal.aborted) return;
        const eligible = data.items.filter((r) => r.visibility === "public");
        setList(eligible);
        url(data.installationUrl);
        choose((previous) => previous.filter((x) => eligible.some((r) => r.repoId === x)));
        setStatus(data.access);
      })
      .catch((e) => {
        if (!ac.signal.aborted) setStatus(e instanceof ApiError ? e.code : "unavailable");
      });
    return () => ac.abort();
  }, [attempt]);
  const visible = list.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()));
  const chosen = list.filter((r) => selected.includes(r.repoId));
  const loaded = ["ready", "limited", "installation_required"].includes(status);
  const skip = !editing && selected.length === 0;
  const removingAll = editing && selected.length === 0 && live.selection.repoIds.length > 0;
  const canReview = loaded && (skip || removingAll || selected.length > 0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (step >= 0) heading.current?.focus();
  }, [step]);
  async function save() {
    if (busy) return;
    wait(true);
    fail("");
    const changes = {
      repoIds: selected,
      scoringZone: zone,
      expectedRevision: live.selection.revision,
    };
    const body = JSON.stringify(changes);
    if (body !== saveKey.current.body) saveKey.current = { body, id: crypto.randomUUID() };
    try {
      await write(live, "me/sources", changes, saveKey.current.id);
      location.replace(editing ? "/#connection" : "/#dashboard");
      location.reload();
    } catch (e) {
      wait(false);
      fail(e instanceof ApiError ? e.code : "unavailable");
    }
  }
  return (
    <main id="setup">
      <EntryNav setup />
      <div id="journey">
        <ol aria-label="Setup progress" id="track">
          {["Profile", "Repositories", "Review"].map((name, n) => (
            <li key={name} className={n < step ? "past" : n === step ? "active" : "future"}>
              <button
                type="button"
                aria-current={step === n ? "step" : undefined}
                disabled={busy || n >= step}
                onClick={() => move(n)}
              >
                <b>{n < step ? <Icon name="check" /> : n + 1}</b>
                {name}
              </button>
            </li>
          ))}
        </ol>
        <div className="box">
          <aside
            className="guide"
            style={{ "--bg": bg, "--dots": dots, "--glint": glint } as CSSProperties}
          >
            <div className="toon">
              <Twinkles />
              <img src={image(id)} alt="" />
            </div>
            <div>
              <h2>{get(cast, id).name}</h2>
              <p>{message}</p>
            </div>
          </aside>
          <section className={`content ${step === 1 ? "repos" : step === 2 ? "summary" : ""}`}>
            <h1 ref={heading} tabIndex={-1}>
              {step === 0 ? (
                <>
                  Welcome to <span>GitXP!</span>
                </>
              ) : step === 1 ? (
                <>
                  Choose <span>repositories.</span>
                </>
              ) : (
                <>
                  Review <span>{skip ? "setup." : "access."}</span>
                </>
              )}
            </h1>
            {step === 0 && (
              <>
                <p className="intro">Confirm your GitHub account and daily scoring calendar.</p>
                <div className="player">
                  <Icon name="github" />
                  <div className="who">
                    <strong>@{live.session.handle}</strong>
                    <small>Connected with GitHub</small>
                  </div>
                  <button type="button" className="subtle" onClick={logout}>
                    Switch account
                  </button>
                </div>
                <label className="fieldTitle" htmlFor="tz">
                  <Icon name="globe" />
                  Scoring time zone
                </label>
                {editing ? <b>{zone}</b> : <Zone value={zone} onChange={setZone} />}
                <p className="hint">
                  Each day starts at midnight in this zone. It locks when you confirm setup.
                </p>
              </>
            )}
            {step === 1 && (
              <>
                <p className="intro">
                  Select only public repositories when installing GitXP. Sync checks public code
                  changes and discussions for XP.
                </p>
                {loaded && !!list.length && (
                  <label className="find">
                    <Icon name="search" />
                    <input
                      type="search"
                      aria-label="Search repositories"
                      placeholder="Search repositories"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                )}
                <div className="repoList">
                  {!loaded ? (
                    <div className="emptyList" role="status">
                      {status === "loading" ? (
                        "Checking GitHub access…"
                      ) : status === "reauthorization_required" ? (
                        <button type="button" className="subtle" onClick={() => authorize(true)}>
                          Reconnect GitHub
                        </button>
                      ) : status === "repository_access_changed" ? (
                        "Sync paused. GitXP requires read-only Metadata permission alone. Contact the app owner."
                      ) : status === "github_rate_limited" ? (
                        "GitHub rate limit reached. Try again later."
                      ) : (
                        "Couldn’t load repositories. Retry the access check."
                      )}
                    </div>
                  ) : !visible.length ? (
                    <div className="emptyList">
                      <strong>{list.length ? "No matches" : "No repositories available"}</strong>
                      {!list.length &&
                        (editing
                          ? "Give GitXP access to a public repository, then check again."
                          : "You can skip this step and add a repository from your dashboard later.")}
                    </div>
                  ) : (
                    visible.map((r) => (
                      <label key={r.repoId} className="pick">
                        <input
                          type="checkbox"
                          checked={selected.includes(r.repoId)}
                          onChange={(e) =>
                            choose(
                              e.target.checked
                                ? [...selected, r.repoId]
                                : selected.filter((x) => x !== r.repoId),
                            )
                          }
                        />
                        <i>
                          <Icon name="check" />
                        </i>
                        <b title={r.name}>{r.name}</b>
                        <small>{r.visibility}</small>
                      </label>
                    ))
                  )}
                </div>
                <div className="line">
                  <span>{selected.length} selected</span>
                  {install && (
                    <a className="subtle" href={install} target="_blank" rel="noopener noreferrer">
                      Install app
                    </a>
                  )}
                  <button
                    type="button"
                    className="subtle"
                    disabled={status === "loading"}
                    onClick={() => refresh(attempt + 1)}
                  >
                    Check again
                  </button>
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <p className="intro">
                  {skip
                    ? "Meet your party at Level 1. Add a repository and sync when you’re ready to earn XP."
                    : removingAll
                      ? "Saving will stop tracking contributions from all your repositories."
                      : "Save your selection, then choose Sync GitHub to import your contribution history."}
                </p>
                <div className="fact">
                  <Icon name="repo" />
                  <div>
                    <strong>
                      {skip ? "No repositories selected" : `${chosen.length} selected`}
                    </strong>
                    <small>
                      {skip
                        ? "Add one later from your dashboard."
                        : chosen.map((r) => r.name).join(", ") || "Disable every repository"}
                    </small>
                  </div>
                </div>
                <div className="fact">
                  <Icon name="globe" />
                  <div>
                    <strong>{zone}</strong>
                    <small>
                      {editing
                        ? "Scoring time zone"
                        : "Scoring time zone · Locks when you finish setup"}
                    </small>
                  </div>
                </div>
                {failure && (
                  <p role="alert">
                    {failure === "selection_conflict"
                      ? "Selection changed in another session."
                      : failure === "repository_access_changed"
                        ? "GitHub permissions changed."
                        : "Couldn’t save your setup."}{" "}
                    <button type="button" className="subtle" onClick={() => location.reload()}>
                      Reload access
                    </button>
                  </p>
                )}
              </>
            )}
            <div className="goRow">
              {(step > 0 || editing) && (
                <button
                  type="button"
                  className="goBack"
                  disabled={busy}
                  onClick={() => (editing && step < 2 ? go("connection") : move(step - 1))}
                >
                  <Icon name="left" />
                  Back
                </button>
              )}
              <button
                type="button"
                className="cta"
                disabled={busy || (step === 1 && !canReview)}
                onClick={() => (step === 2 ? save() : move(step + 1))}
              >
                {busy
                  ? "Saving…"
                  : [
                      "Continue",
                      skip ? "Skip for now" : "Review setup",
                      skip ? "Finish setup" : "Save selection",
                    ][step]}
                <Icon name="right" />
              </button>
            </div>
          </section>
        </div>
        <p className="below">
          <Icon name="lock" />
          Private by default · GitHub connected
        </p>
      </div>
    </main>
  );
}

function Disconnect({ live }: { live: Live }) {
  const [failed, set] = useState(false);
  const [busy, wait] = useState(false);
  const stale = Date.now() - Date.parse(live.session.authenticatedAt) > 295000;
  return (
    <>
      <p>
        Disconnecting stops collection, withdraws shared access and signs you out everywhere.
        Settled progress is kept.
      </p>
      {failed && <p role="alert">Verify your GitHub account and try again.</p>}
      <button
        type="button"
        className="cta"
        disabled={busy}
        onClick={() => {
          if (stale || failed) return authorize(true);
          wait(true);
          signOut(live, true).catch(() => {
            set(true);
            wait(false);
          });
        }}
      >
        {stale || failed ? "Verify with GitHub" : "Confirm disconnect"}
      </button>
    </>
  );
}
export function GitHubSettings({ live }: { live: Live }) {
  const { go, route, show, logout } = useGame();
  if (route === "sharing")
    return (
      <section className="dCard panelP">
        <h2>Private profile</h2>
        <p>Your GitXP profile stays private. Only selected public repositories earn XP.</p>
      </section>
    );
  return (
    <section className="dCard panelP">
      <h2>{route === "account" ? "Account" : "GitHub connection"}</h2>
      <div className="rowP">
        <div>
          <h3>
            <Icon name="github" /> @{live.session.handle}
          </h3>
          <p>Signed in with GitHub</p>
        </div>
        <button type="button" className="outlineP" onClick={logout}>
          Sign out
        </button>
      </div>
      <details>
        <summary>What does GitXP read?</summary>
        <p>
          Only public repositories earn XP. GitXP requires read-only Metadata access. GitHub may
          send private repository names and IDs if you install on all repositories. Choose
          individual public repositories instead.
        </p>
        <p>
          Sync examines public diffs and discussions in memory. GitXP saves your account, encrypted
          GitHub tokens, repository selections, contribution evidence and rewards. Earlier records
          may remain after you change access.
        </p>
        <a
          className="subtle"
          href="https://github.com/settings/installations"
          target="_blank"
          rel="noopener noreferrer"
        >
          Review GitHub installations
        </a>
      </details>
      <div className="rowP">
        <div>
          <h3>Repository access</h3>
          <p>{live.selection.repoIds.length} selected</p>
        </div>
        <button type="button" className="outlineP" onClick={() => go("setup")}>
          Manage repositories
        </button>
      </div>
      <div className="rowP">
        <div>
          <h3>Verify account</h3>
          <p>Reconnect the same GitHub identity.</p>
        </div>
        <button type="button" className="outlineP" onClick={() => authorize(true)}>
          Verify with GitHub
        </button>
      </div>
      <div className="rowP">
        <div>
          <h3>Disconnect GitHub</h3>
          <p>Revoke GitXP sessions and clear stored credentials.</p>
        </div>
        <button
          type="button"
          className="outlineP danger"
          onClick={() => show("Disconnect GitHub?", <Disconnect live={live} />)}
        >
          Disconnect
        </button>
      </div>
    </section>
  );
}
export function AccessSummary({ live }: { live: Live }) {
  const { go } = useGame();
  return (
    <section className="dCard dSection">
      <div className="sectionHead">
        <h2>GitHub connected</h2>
        <button type="button" className="dLink" onClick={() => go("connection")}>
          Manage access <Icon name="right" />
        </button>
      </div>
      <p>
        @{live.session.handle} · {live.selection.repoIds.length}{" "}
        {live.selection.repoIds.length === 1 ? "repository" : "repositories"} selected
      </p>
      <SyncPanel live={live} />
    </section>
  );
}
export function ConnectedDashboard({ live }: { live: Live }) {
  const { go, data } = useGame();
  const p = data.progress;
  return (
    <>
      <div className="greet">
        <h1>
          Welcome, <span>{live.session.handle}!</span>
        </h1>
        <button type="button" className="cta" onClick={() => go("connection")}>
          <Icon name="github" />
          GitHub settings
        </button>
      </div>
      <div className="dCols">
        <button type="button" className="dCard stat focusCard" onClick={() => go("profile")}>
          <img className="wing" src={asset("crystals/winged")} alt="" />
          <span>
            <span className="big">Level {p.level}</span>
            <span className="total">
              {live.snapshot
                ? `${num(p.xp)} XP total`
                : live.lastSync
                  ? "Awaiting first sync"
                  : "No settled XP yet"}
            </span>
          </span>
          <span>
            <Track big value={p.percent} />
            <span className="trackText">
              {p.remaining} XP to level {p.level + 1}
            </span>
          </span>
        </button>
        <button type="button" className="dCard stat streakCard" onClick={() => go("activity")}>
          <img
            className="streakFire"
            alt=""
            src={asset(data.streak ? "streaks/active" : "streaks/ember")}
          />
          <span>
            <span className="kicker">Streak</span>
            <span className="big">
              {data.streak} {data.streak === 1 ? "day" : "days"}
            </span>
          </span>
          <span className="kicker">Personal best · {data.best}</span>
        </button>
        <button type="button" className="dCard stat" onClick={() => go("setup")}>
          <span>
            <span className="kicker">Repositories</span>
            <span className="big">{live.selection.repoIds.length} selected</span>
          </span>
          <span className="dLink">
            {live.selection.repoIds.length ? "Review access" : "Add repositories"}{" "}
            <Icon name="right" />
          </span>
        </button>
      </div>
      <RewardStrip live={live} />
      <div className="connectedSummary">
        <AccessSummary live={live} />
      </div>
      <Squad />
      {live.snapshot && <Rack />}
    </>
  );
}
