import { levelProgress } from "@gitxp/domain";
import { useRef, useState } from "react";
import { asset, cast, image } from "./art";
import { Rack } from "./Collection";
import { useGame } from "./game";
import { Icon } from "./Icon";
import { dateFor, days, type EventRow, get, lanes, num, rewards } from "./model";
import { SyncButton } from "./SyncButton";
import { Track } from "./Track";
export function Stats() {
  const { data, show, go } = useGame();
  const p = data.progress;
  const today = data.rows.filter((e) => e.status === "Pending");
  const pending = today.reduce((x, e) => x + e.amount, 0);
  return (
    <div className="dCols">
      <button
        type="button"
        className="dCard stat focusCard"
        onClick={() =>
          show(
            `Level ${p.level}`,
            <>
              <p>
                {p.remaining} XP until level {p.level + 1}. Settled XP is split between the matching
                skills.
              </p>
              {data.points.map((v, i) => (
                <div key={cast[i]?.name ?? "General"} className="line">
                  {cast[i]?.name ?? "General"}
                  <b>{num(v)} XP</b>
                </div>
              ))}
              <button type="button" className="cta" onClick={() => go("activity")}>
                View activity
              </button>
            </>,
            "Player progress",
          )
        }
      >
        <img className="wing" alt="" src={asset("crystals/winged")} />
        <span>
          <span className="big">Level {p.level}</span>
          <span className="total">{num(p.xp)} XP total</span>
        </span>
        <span>
          <Track big value={p.percent} />
          <span className="trackText">
            <span>
              {p.within} / {p.nextCost} XP
            </span>
            <span>
              {p.remaining} XP to level {p.level + 1}
            </span>
          </span>
        </span>
      </button>
      <button
        type="button"
        className="dCard stat streakCard"
        onClick={() =>
          show(
            "Current streak",
            <p>
              {data.streak} consecutive days through yesterday. Your longest run was {data.best}{" "}
              days. Earn settled XP on consecutive dates to continue.
            </p>,
          )
        }
      >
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
        <span className="dayRow">
          {days(7).map((k) => (
            <span key={k} title={dateFor(6 - k)}>
              {"WTFSSMT"[k]}
              <i className={data.active.has(6 - k) ? "hit" : k === 6 ? "openDay" : ""}>
                {data.active.has(6 - k) && <Icon name="check" />}
              </i>
            </span>
          ))}
        </span>
      </button>
      <button
        type="button"
        className="dCard stat"
        onClick={() =>
          show(
            "Today’s rewards",
            <>
              <p>
                One eligible award per category each day. Pending XP settles after verification.
              </p>
              {lanes.map((lane, i) => (
                <div className="line" key={lane}>
                  {lane}
                  <b>
                    {rewards[i]} XP · {today.some((e) => e.lane === i) ? "Pending" : "Available"}
                  </b>
                </div>
              ))}
            </>,
          )
        }
      >
        <span>
          <span className="rewardHead">
            <span className="kicker">Today’s rewards</span>
            <small>{pending ? "Pending" : "In progress"}</small>
          </span>
          <span className="big">
            {pending} <em>/ 45 XP</em>
          </span>
          <span className="narrowPending">{pending ? "Pending" : "In progress"}</span>
        </span>
        <span className="rewardGrid">
          {[0, 2, 1, 3].map((i) => {
            const done = today.some((e) => e.lane === i);
            return (
              <span key={i} className={done ? "doneLane" : ""}>
                <i className={`laneIcon ${done ? "yes" : ""}`}>{done && <Icon name="check" />}</i>
                {lanes[i]}
              </span>
            );
          })}
        </span>
      </button>
    </div>
  );
}
export function Squad({ profile = false }: { profile?: boolean }) {
  const { go, look, data, show, less } = useGame();
  const rail = useRef<HTMLDivElement>(null);
  function slide(k: number) {
    rail.current?.scrollBy({ left: k * 260, behavior: less ? "instant" : "smooth" });
  }
  return (
    <>
      <div className="sectionHead">
        <h2>Your party</h2>
        <div className="railBtns">
          <button
            type="button"
            className="dLink"
            onClick={() => go(profile ? "inventory" : "character-0")}
          >
            {profile ? "Open wardrobe" : "Character tour"}
            <Icon name="right" />
          </button>
          {!profile && (
            <>
              <button
                type="button"
                id="partyLeft"
                aria-label="Previous characters"
                onClick={() => slide(-1)}
              >
                <Icon name="left" />
              </button>
              <button
                type="button"
                id="partyRight"
                aria-label="Next characters"
                onClick={() => slide(1)}
              >
                <Icon name="right" />
              </button>
            </>
          )}
        </div>
      </div>
      <div className={profile ? "partyP" : "squad"} ref={rail}>
        {cast.map(({ name, i, style, bio, tone }) => {
          const p = levelProgress(get(data.points, i));
          const src = image(i, look(i));
          function open() {
            show(
              name,
              <>
                <div className="skillPanel" style={{ background: tone }}>
                  <img width="108" alt="" src={src} />
                  <b>
                    Level {p.level} · {p.xp} XP
                    <br />
                    {p.remaining} XP to next level
                  </b>
                </div>
                <p>{bio}</p>
                <button type="button" className="cta" onClick={() => go(`inventory-${i}`)}>
                  Open wardrobe
                </button>
                <button type="button" className="subtle" onClick={() => go(`character-${i}`)}>
                  Character tour
                </button>
              </>,
              "Your party",
            );
          }
          return (
            <button
              type="button"
              key={name}
              className={`dCard ${profile ? "portraitP" : "companion"}`}
              style={style}
              onClick={open}
              aria-label={`${name}, level ${p.level}, ${p.xp} XP`}
            >
              {profile ? (
                <>
                  <span className="picP">
                    <img alt="" src={src} />
                  </span>
                  <span className="descP">
                    <b>{name}</b>
                    <small>
                      Lv. {p.level} · {p.xp} XP
                    </small>
                    <Track value={p.percent} />
                  </span>
                </>
              ) : (
                <>
                  <span className="dArt">
                    <b>Lv. {p.level}</b>
                    <img alt="" src={src} />
                  </span>
                  <span className="cardMeta">
                    <strong>
                      {name.split(" ")[0]} <span>{name.split(" ")[1]}</span>
                    </strong>
                    <Track value={p.percent} />
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
function Rows({ rows }: { rows: EventRow[] }) {
  const { player, show, go } = useGame();
  if (player.access === "lost")
    return (
      <div className="dBlank">
        <strong>Activity hidden</strong>
        <button type="button" className="dLink" onClick={() => go("connection")}>
          Reconnect GitHub
        </button>
      </div>
    );
  return rows.length ? (
    <div className="dEvents">
      {rows.map((e) => (
        <button
          type="button"
          className="eventRow"
          key={`${e.day}-${e.lane}-${e.repo}`}
          onClick={() =>
            show(
              e.title,
              <>
                <p>
                  {dateFor(e.day)} · {e.repo}
                </p>
                <p>
                  {e.status === "Excluded"
                    ? "Automated changes don’t earn XP."
                    : e.status === "Pending"
                      ? "Pending verification. No XP added yet."
                      : e.slots
                          .map(
                            (i) =>
                              (cast[i]?.name ?? "General") +
                              " +" +
                              e.amount / e.slots.length +
                              " XP",
                          )
                          .join(" · ")}
                </p>
              </>,
              `${get(lanes, e.lane)} · ${e.status}`,
            )
          }
        >
          <span className={`evSymbol s${e.lane}`}>
            <Icon name={get(["ship", "collab", "review", "issue"] as const, e.lane)} />
          </span>
          <span className="evCopy">
            <strong>{e.title}</strong>
            <small>
              {lanes[e.lane]} · {e.repo} · {dateFor(e.day)}
            </small>
          </span>
          <span className="evGain">
            +{e.amount} XP{e.status !== "Settled" && <small>{e.status}</small>}
          </span>
          <Icon name="next" />
        </button>
      ))}
    </div>
  ) : (
    <div className="dBlank">
      <strong>No matching activity</strong>Merge an eligible change or check your filters.
    </div>
  );
}
export function Activity() {
  const { data } = useGame();
  const [status, set] = useState("All statuses");
  const [skill, pick] = useState(-1);
  const [lane, choose] = useState(-1);
  const [count, more] = useState(12);
  const filtered = data.rows.filter(
    (e) =>
      (status === "All statuses" || e.status === status) &&
      (skill < 0 || e.slots.includes(skill)) &&
      (lane < 0 || lane === e.lane),
  );
  return (
    <>
      <div className="pTop">
        <h1>Activity</h1>
      </div>
      <section className="dCard dSection">
        <div className="filters">
          <select aria-label="Status" value={status} onChange={(e) => set(e.target.value)}>
            {["All statuses", "Settled", "Pending", "Excluded"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select aria-label="Skill" value={skill} onChange={(e) => pick(Number(e.target.value))}>
            <option value="-1">All skills</option>
            {[...cast.map((c) => c.name), "General"].map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
          <select aria-label="Reward" value={lane} onChange={(e) => choose(Number(e.target.value))}>
            <option value="-1">All rewards</option>
            {lanes.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="dLink"
            onClick={() => {
              set("All statuses");
              pick(-1);
              choose(-1);
            }}
          >
            Clear filters
          </button>
        </div>
        <Rows rows={filtered.slice(0, count)} />
        {filtered.length > count && (
          <button type="button" className="dLink" onClick={() => more(count + 12)}>
            Show more
          </button>
        )}
      </section>
    </>
  );
}
export function History({ compact = false }: { compact?: boolean }) {
  const { data, show, go } = useGame();
  const [range, set] = useState(compact ? 30 : 7);
  const sums = days(range).map((k) => {
    const day = range - k - (compact ? 0 : 1);
    const rows = data.rows.filter((r) => r.day === day);
    const xp = rows.reduce((n, e) => n + e.amount, 0);
    const label = `${dateFor(day)} · ${xp} XP${day ? "" : " pending"}`;
    const open = () => show(dateFor(day), <Rows rows={rows} />, "Activity");
    return { day, label, xp, open };
  });
  return compact ? (
    <>
      <div className="sectionHead">
        <h2>Last 30 days</h2>
        <button type="button" className="dLink" onClick={() => go("activity")}>
          Activity <Icon name="right" />
        </button>
      </div>
      <div className="daysP">
        <b>{sums.filter((s) => s.xp).length}</b> active days <i />
        <b>{num(sums.reduce((total, s) => total + s.xp, 0))}</b> XP
      </div>
      <div className="barsP">
        {sums.map((s) => (
          <button type="button" key={s.day} onClick={s.open} aria-label={s.label} title={s.label}>
            <span style={{ height: `${(s.xp / 45) * 100}%` }} />
          </button>
        ))}
      </div>
    </>
  ) : (
    <section id="historyD" className="dCard dSection">
      <div className="sectionHead">
        <h2>XP history</h2>
        <select
          aria-label="XP history date range"
          id="rangeD"
          value={range}
          onChange={(e) => set(Number(e.target.value))}
        >
          {[7, 14, 30].map((v) => (
            <option key={v} value={v}>
              Last {v} days
            </option>
          ))}
        </select>
      </div>
      <div className="plotWindow">
        <div className="plot" style={{ gridTemplateColumns: `repeat(${range},minmax(31px,1fr))` }}>
          {sums.map((s) => (
            <button
              type="button"
              key={s.day}
              className={`plotDay ${s.day ? "" : "unsettled"}`}
              onClick={s.open}
              aria-label={s.label}
            >
              <span className="barWell">
                <span className="historyBar" style={{ height: `${(s.xp / 45) * 100}%` }} />
              </span>
              <small>{dateFor(s.day).split(" ")[0]}</small>
              <span className="dateTip">{s.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
export function Dashboard() {
  const { data, go, player } = useGame();
  return (
    <>
      <div className="greet">
        <h1>
          {player.kind === "returning" ? "Welcome back," : "Welcome,"} <span>Mina!</span>
        </h1>
        <SyncButton />
      </div>
      <Stats />
      <Squad />
      <div className="dBottom">
        <section className="dCard dSection">
          <div className="sectionHead">
            <h2>Recent activity</h2>
            <button type="button" className="dLink" onClick={() => go("activity")}>
              View all <Icon name="right" />
            </button>
          </div>
          <Rows rows={data.rows.filter((r) => r.status !== "Excluded").slice(0, 3)} />
        </section>
        <Rack />
      </div>
      <History />
    </>
  );
}
