import { levelProgress } from "@gitxp/domain";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { cast, image, lineup } from "./art";
import { guides, projects } from "./catalog";
import { EntryNav } from "./Entry";
import { Twinkles, useGame, Zone } from "./game";
import { Icon, type IconName } from "./Icon";
import { type Access, get } from "./model";

export function Repositories({
  selected,
  change,
}: {
  selected: number[];
  change: (ids: number[]) => void;
}) {
  const [query, search] = useState("");
  const [access, grant] = useState("ready");
  const limited = access === "public";
  if (access === "install" || access === "pending")
    return (
      <div className="emptyList">
        <strong>
          {access === "install" ? "Connect the GitHub App" : "Waiting for organization approval"}
        </strong>
        <p>Choose the repositories GitXP can read after your organization grants access.</p>
        <button type="button" className="subtle" onClick={() => grant("ready")}>
          {access === "install" ? "Simulate installation" : "Simulate approval"}
        </button>
      </div>
    );
  const shown = projects
    .map((_, i) => i)
    .filter((i) => {
      const [name, visibility] = get(projects, i);
      return (
        (!limited || visibility === "Public") &&
        `mina-dev/${name}`.includes(query.trim().toLowerCase())
      );
    });
  return (
    <>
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
      <div className="repoList">
        {shown.map((i) => {
          const [name, vis] = get(projects, i);
          return (
            <label className="pick" key={name}>
              <input
                type="checkbox"
                checked={selected.includes(i)}
                onChange={(e) =>
                  change(
                    e.target.checked ? [...selected, i].sort() : selected.filter((n) => n !== i),
                  )
                }
              />
              <i>
                <Icon name="check" />
              </i>
              <b>
                <span>mina-dev/</span>
                {name}
              </b>
              <small>
                {vis === "Private" && <Icon name="lock" />}
                {vis}
              </small>
            </label>
          );
        })}
        {!shown.length && (
          <div className="emptyList">
            <strong>No matching repositories</strong>
            <button type="button" className="subtle" onClick={() => search("")}>
              Clear search
            </button>
          </div>
        )}
      </div>
      <div className="line">
        <span role="status">{selected.length} selected</span>
        <select
          className="grantSelect"
          aria-label="Demo repository access"
          value={access}
          onChange={(e) => {
            const mode = e.target.value;
            grant(mode);
            if (mode === "public") change(selected.filter((i) => get(projects, i)[1] === "Public"));
            if (mode === "install" || mode === "pending") change([]);
          }}
        >
          <option value="ready">All projects</option>
          <option value="public">Public only</option>
          <option value="pending">Approval pending</option>
          <option value="install">App missing</option>
        </select>
      </div>
    </>
  );
}
function Fact({
  icon,
  title,
  children,
  step,
}: {
  icon: IconName;
  title: string;
  children: ReactNode;
  step?: number;
}) {
  const { patch } = useGame();
  return (
    <div className="fact">
      <Icon name={icon} />
      <div>
        <strong>{title}</strong>
        <small>{children}</small>
      </div>
      {step !== undefined && (
        <button
          type="button"
          className="subtle"
          aria-label={`Edit ${title}`}
          onClick={() => patch({ step })}
        >
          Edit
        </button>
      )}
    </div>
  );
}
function Sync() {
  const { session, player, patch, update } = useGame();
  const [percent, set] = useState(0);
  const done = percent === 100;
  const { started } = session;
  const success = player.access === "ok" || player.access === "delay";
  useEffect(() => {
    const timer = setInterval(() => {
      const amount = Math.min(
        100,
        Math.floor((Date.now() - started) / (player.access === "delay" ? 65 : 23)),
      );
      set(amount);
      if (amount === 100) {
        clearInterval(timer);
        if (success) patch({ step: 4, player: { ...player, access: "ok" } });
      }
    }, 160);
    return () => clearInterval(timer);
  }, [started, success, patch, player]);
  return done && !success ? (
    <>
      <h1>{player.access === "partial" ? "Some days are missing." : "Sync interrupted."}</h1>
      <p className="intro">No XP has been applied. Your selection is saved.</p>
      <button
        type="button"
        className="cta"
        onClick={() => {
          set(0);
          update({ access: "ok" });
          patch({ started: Date.now() });
        }}
      >
        Retry sync
      </button>
    </>
  ) : (
    <>
      <h1>
        Syncing your <span>work.</span>
      </h1>
      <p className="intro">You can leave and resume in this tab.</p>
      <div className="progress">
        <i style={{ width: `${percent}%` }} />
      </div>
      <div role="status" className="progressText">
        {percent < 40
          ? "Reading repositories"
          : percent < 75
            ? "Checking contributions"
            : "Training your party"}
        <span>{percent}%</span>
      </div>
    </>
  );
}
function Done() {
  const { data, go, show } = useGame();
  return (
    <section className="partyDone">
      <span className="note done">First sync complete</span>
      <h1>
        Meet your <span>party.</span>
      </h1>
      <p className="intro">
        {data.total
          ? `You earned ${data.total} XP. Select a character to see how they evolve.`
          : "No eligible work in the last 90 days. Everyone starts at level 1."}
      </p>
      <div className="roster">
        {lineup.map((i) => {
          const xp = get(data.points, i);
          return (
            <button type="button" key={i} onClick={() => go(`character-${i}`)}>
              <img src={image(i)} alt="" />
              <span>{get(cast, i).name}</span>
              <small>
                Lv. {levelProgress(xp).level} · {xp} XP
              </small>
            </button>
          );
        })}
      </div>
      <div className="stats">
        <div>
          <strong>{data.progress.level}</strong>Player level
        </div>
        <div>
          <strong>{data.total}</strong>Total XP
        </div>
        <div>
          <strong>7</strong>Characters
        </div>
      </div>
      <button type="button" className="cta" onClick={() => go("character-0")}>
        Meet the characters
        <Icon name="right" />
      </button>
      <button
        type="button"
        className="subtle"
        onClick={() =>
          show(
            "XP breakdown",
            <>
              {data.rows.map((e) => (
                <p key={e.repo}>
                  {e.title} · +{e.amount} XP
                </p>
              ))}
              <p>Ship an eligible change on the default branch to earn 20 XP.</p>
            </>,
          )
        }
      >
        See XP breakdown
      </button>
      <button type="button" className="subtle" onClick={() => go("dashboard")}>
        Go to dashboard
      </button>
    </section>
  );
}
export function Setup() {
  const { session, patch, player, update, logout } = useGame();
  const { step } = session;
  const [id, message, bg, dots, glint] = get(guides, step);
  useEffect(() => {
    document.querySelector<HTMLElement>(step === 4 ? ".partyDone h1" : "#journey h1")?.focus();
    window.scrollTo(0, 0);
  }, [step]);
  return (
    <main id="setup">
      <EntryNav setup />
      <div id="journey">
        {step === 4 ? (
          <Done />
        ) : (
          <>
            {step < 3 && (
              <ol aria-label="Setup progress" id="track">
                {["Profile", "Repositories", "Review"].map((name, i) => (
                  <li key={name} className={i < step ? "past" : i === step ? "active" : "future"}>
                    <button
                      type="button"
                      aria-current={step === i ? "step" : undefined}
                      disabled={i >= step}
                      onClick={() => patch({ step: i })}
                    >
                      <b>{i < step ? <Icon name="check" /> : i + 1}</b>
                      {name}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <div className="box">
              <aside
                className="guide"
                style={{ "--bg": bg, "--dots": dots, "--glint": glint } as CSSProperties}
              >
                <div className="toon">
                  <Twinkles />
                  <img alt="" src={image(id)} />
                </div>
                <div>
                  <h2>{get(cast, id).name}</h2>
                  <p>{message}</p>
                </div>
              </aside>
              <section className={`content ${step === 1 ? "repos" : step === 2 ? "summary" : ""}`}>
                {step === 0 && (
                  <>
                    <h1 tabIndex={-1}>
                      Welcome, <span>Mina!</span>
                    </h1>
                    <p className="intro">
                      Confirm your GitHub account and choose the time zone for daily rewards.
                    </p>
                    <div className="player">
                      <Icon name="github" />
                      <div className="who">
                        <strong>Mina Reyes</strong>
                        <small>@mina-dev</small>
                      </div>
                      <button type="button" className="subtle" onClick={logout}>
                        Switch account
                      </button>
                    </div>
                    <label className="fieldTitle" htmlFor="tz">
                      <Icon name="globe" />
                      Scoring time zone
                    </label>
                    <Zone value={player.zone} onChange={(zone) => update({ zone })} />
                    <p className="hint">
                      Each day starts at midnight in this zone. It locks when you start your first
                      sync.
                    </p>
                  </>
                )}
                {step === 1 && (
                  <>
                    <h1 tabIndex={-1}>
                      Choose <span>repositories.</span>
                    </h1>
                    <p className="intro">
                      Select the projects you want to sync. You can change your selection later.
                    </p>
                    <Repositories selected={player.repos} change={(repos) => update({ repos })} />
                  </>
                )}
                {step === 2 && (
                  <>
                    <h1 tabIndex={-1}>
                      Ready to <span>sync?</span>
                    </h1>
                    <p className="intro">Check what GitXP will import for @mina-dev.</p>
                    <Fact icon="repo" title={`${player.repos.length} selected`} step={1}>
                      {player.repos.map((i) => get(projects, i).slice(0, 2).join(" · ")).join(", ")}
                    </Fact>
                    <Fact icon="calendar" title="Last 90 days, including today">
                      Older or inaccessible work is skipped.
                    </Fact>
                    <Fact icon="globe" title={player.zone} step={0}>
                      Your scoring time zone locks when you start.
                    </Fact>
                    <Fact icon="lock" title="Private profile">
                      Nothing is published.
                    </Fact>
                    <label>
                      Demo sync{" "}
                      <select
                        value={player.kind === "empty" ? "empty" : player.access}
                        onChange={(e) => {
                          const mode = e.target.value;
                          update({
                            kind: mode === "empty" ? "empty" : "new",
                            access: mode === "empty" ? "ok" : (mode as Access),
                          });
                        }}
                      >
                        {Object.entries({
                          ok: "Successful import",
                          empty: "No eligible work",
                          partial: "Incomplete history",
                          delay: "Rate limit delay",
                          fail: "Connection failed",
                        }).map(([x, name]) => (
                          <option key={x} value={x}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                {step === 3 ? (
                  <Sync />
                ) : (
                  <div className="goRow">
                    {step > 0 && (
                      <button
                        type="button"
                        className="goBack"
                        onClick={() => patch({ step: step - 1 })}
                      >
                        <Icon name="left" />
                        Back
                      </button>
                    )}
                    <button
                      type="button"
                      className="cta"
                      disabled={step === 1 && !player.repos.length}
                      onClick={() => patch({ step: step + 1, started: Date.now() })}
                    >
                      {["Continue", "Review setup", "Start first sync"][step]}
                      <Icon name="right" />
                    </button>
                  </div>
                )}
              </section>
            </div>
            <p className="below">
              <Icon name="lock" />
              Private by default · Sample GitHub data
            </p>
          </>
        )}
      </div>
    </main>
  );
}
