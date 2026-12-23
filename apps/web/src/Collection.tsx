import { levelProgress, tiers } from "@gitxp/domain";
import { lazy, Suspense, useRef, useState } from "react";
import { asset, badge, cast, image } from "./art";
import { items } from "./catalog";
import { useGame } from "./game";
import { ApiError } from "./github";
import { Icon } from "./Icon";
import { type Badge, cost, forms, get, levels, maxTier, num } from "./model";
import { Track } from "./Track";

const Motion = lazy(() => import("./Motion"));
function Award({ b, replay }: { b: Badge; replay: boolean }) {
  const { go, less } = useGame();
  const [playing, play] = useState(!less && replay);
  return (
    <div className="awardPane">
      <div
        className={`awardArt ${playing ? "playing" : b.day === null ? "dimMedal" : ""}`}
        onAnimationEnd={() => play(false)}
      >
        <img alt="" className="ray" src={asset("effects/burst")} />
        <img alt="" className="spray" src={asset("effects/confetti")} />
        <img alt="" className="medalMain" src={badge(b.id)} />
      </div>
      <p>{b.description}</p>
      <p>
        {b.day !== null
          ? `Unlocked · ${b.earnedOn}`
          : b.target > 1
            ? `${b.value} / ${b.target} ${b.unit}`
            : "Locked"}
      </p>
      {b.day !== null && !less && (
        <button type="button" className="subtle" onClick={() => play(!playing)}>
          {playing ? "Skip" : "Replay"}
        </button>
      )}
      <button
        type="button"
        className="cta"
        onClick={() => go(b.id >= 8 ? `inventory-${b.id - 8}` : "activity")}
      >
        {b.id >= 8 ? "Open wardrobe" : "View activity"}
        <Icon name="right" />
      </button>
    </div>
  );
}
function useAward() {
  const { show } = useGame();
  return (b: Badge, replay = false) =>
    show(b.title, <Award b={b} replay={replay} />, b.id < 8 ? "Milestone" : "Class crest");
}
export function Rack({ profile = false }: { profile?: boolean }) {
  const { data, go } = useGame();
  const open = useAward();
  return (
    <section className="dCard dSection">
      <div className="sectionHead">
        <h2>{profile ? "Badge showcase" : "Achievements"}</h2>
        <button type="button" className="dLink" onClick={() => go("achievements")}>
          View all <Icon name="right" />
        </button>
      </div>
      <div className={profile ? "rackP" : "badgeRack"}>
        {(profile ? data.earned.slice(0, 5) : data.badges.slice(0, 3)).map((b) => (
          <button
            type="button"
            key={b.id}
            className={b.day === null ? "pendingBadge" : ""}
            onClick={() => open(b)}
          >
            <img alt="" src={badge(b.id)} />
            <b>{b.title}</b>
          </button>
        ))}
        {profile && !data.earned.length && <p>Land an eligible change to earn your first badge.</p>}
      </div>
      {!profile && (
        <div className="tally">
          <Track value={(data.earned.length / 15) * 100} />
          {data.earned.length} of 15 unlocked
        </div>
      )}
    </section>
  );
}
function Heading({
  title,
  desc,
  count,
  max,
}: {
  title: string;
  desc: string;
  count: number;
  max: number;
}) {
  return (
    <div className="collectionTop">
      <div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      <div className="collectionCount">
        <span>
          <b>{count}</b> of {max} unlocked<small>{Math.round((count / max) * 100)}%</small>
        </span>
        <Track big value={(count / max) * 100} />
      </div>
    </div>
  );
}
export function Achievements() {
  const { data, less } = useGame();
  const open = useAward();
  const [tab, select] = useState(0);
  const [status, set] = useState("All statuses");
  const [query, search] = useState("");
  const latest = get(data.badges, 0);
  const near = cast
    .map((c) => ({ ...c, x: get(data.points, c.i) }))
    .filter((c) => c.x < cost(10) && !data.earned.some((b) => b.id === c.i + 8))
    .sort((a, b) => b.x - a.x)[0];
  const filtered = data.badges.filter(
    (b) =>
      (tab === 0 || (tab === 1) === b.id < 8) &&
      (status === "All statuses" || (status === "Locked") === (b.day === null)) &&
      b.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <Heading
        title="Achievements"
        desc="Collect milestones and unlock a crest for each class."
        count={data.earned.length}
        max={15}
      />
      <div className="featurePair">
        <section className="featureCard gold dCard">
          <div className="featureCopy">
            <span className="eyeline">
              <Icon name="trophy" />
              {latest.day === null ? "First milestone" : "Latest unlock"}
            </span>
            <h2>{latest.title}</h2>
            <p>{latest.day === null ? latest.description : `Unlocked ${latest.earnedOn}`}</p>
            <div className="heroBtns">
              <button type="button" className="cta" onClick={() => open(latest)}>
                View details <Icon name="right" />
              </button>
              {latest.day !== null && !less && (
                <button type="button" className="quiet" onClick={() => open(latest, true)}>
                  Replay
                </button>
              )}
            </div>
          </div>
          <div className="featArt">
            <img className="halo" alt="" src={asset("effects/burst")} />
            <img alt="" src={badge(latest.id)} />
          </div>
        </section>
        {near && (
          <section className="featureCard near dCard" style={near.style}>
            <div className="featureCopy">
              <span className="eyeline">
                <Icon name="lock" />
                Next crest
              </span>
              <h2>{near.name}</h2>
              <p>{cost(10) - near.x} XP to level 10</p>
              <Track value={(near.x / cost(10)) * 100} />
              <button
                type="button"
                className="dLink"
                onClick={() => {
                  const b = data.badges.find((a) => a.id === near.i + 8);
                  if (b) open(b);
                }}
              >
                Inspect crest <Icon name="right" />
              </button>
            </div>
            <div className="featArt">
              <img alt="" src={image(near.i)} />
            </div>
          </section>
        )}
      </div>
      <div className="collectionTools">
        <div className="switches">
          {["All badges", "Milestones", "Class crests"].map((name, i) => (
            <button type="button" key={name} onClick={() => select(i)} aria-pressed={tab === i}>
              {name}
              <span>{[15, 8, 7][i]}</span>
            </button>
          ))}
        </div>
        <div className="toolset">
          <label className="shelfSearch">
            <Icon name="search" />
            <input
              placeholder="Search badges"
              type="search"
              aria-label="Search badges"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select aria-label="Badge status" value={status} onChange={(e) => set(e.target.value)}>
            {["All statuses", "Unlocked", "Locked"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      </div>
      <div id="badgesGrid" aria-live="polite">
        {filtered.map((b) => (
          <button
            type="button"
            key={b.id}
            className={`dCard medal ${b.day === null ? "unowned" : ""}`}
            onClick={() => open(b)}
            style={get(cast, b.id >= 8 ? b.id - 8 : get([3, 1, 5, 6, 0, 3, 4, 2], b.id)).style}
          >
            <span className="medalArt">
              <img alt="" src={badge(b.id)} />
              <span className="stateDot">
                <Icon name={b.day === null ? "lock" : "check"} />
              </span>
            </span>
            <span className="medalText">
              <b>{b.title}</b>
              {b.day !== null ? (
                <small className="owned">Unlocked · {b.earnedOn}</small>
              ) : (
                <>
                  <small>Locked {b.target > 1 && `· ${b.value} / ${b.target} ${b.unit}`}</small>
                  {b.target > 1 && <Track value={(100 * b.value) / b.target} />}
                </>
              )}
            </span>
          </button>
        ))}
        {!filtered.length && (
          <div className="noneFound">
            <h2>No badges found</h2>
            <button
              type="button"
              className="dLink"
              onClick={() => {
                select(0);
                search("");
                set("All statuses");
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </>
  );
}
function Wardrobe({ i }: { i: number }) {
  const { look, data, go, update, player, less, show, live } = useGame();
  const current = look(i);
  const [t, pick] = useState(current);
  const [stop, pause] = useState(false);
  const [spell, play] = useState(0);
  const still = less || stop;
  const hero = get(cast, i);
  const p = levelProgress(get(data.points, i));
  const lockedAt = (n: number) =>
    live ? !live.characters[i]?.unlocked.includes(get(tiers, n)) : n > maxTier(p.xp);
  const locked = lockedAt(t);
  const [saving, save] = useState(false);
  const [error, fail] = useState("");
  const attempt = useRef<{ request: string; key: string } | null>(null);
  async function apply() {
    if (saving || locked || current === t) return;
    if (!live) return update({ looks: { ...player.looks, [i]: t } });
    const character = get(live.characters, i);
    const request = `${character.wardrobeRevision}:${t}`;
    if (attempt.current?.request !== request)
      attempt.current = { request, key: crypto.randomUUID() };
    save(true);
    fail("");
    try {
      await live.equip(character, get(tiers, t), attempt.current.key);
      attempt.current = null;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        attempt.current = null;
        fail("Your wardrobe changed in another tab. Review the equipped form and try again.");
      } else
        fail(
          e instanceof ApiError && e.code === "form_locked"
            ? "This form is still locked."
            : "Couldn’t save this form. Try again.",
        );
    } finally {
      save(false);
    }
  }
  const fallback = <img alt="" src={image(i, t)} />;
  return (
    <div id="wardrobeBody">
      <div className="dCard" id="heroPick">
        {cast.map((c) => (
          <button
            type="button"
            key={c.id}
            style={c.style}
            onClick={() => go(`inventory-${c.i}`)}
            aria-pressed={c.i === i}
          >
            <img alt="" src={image(c.i, look(c.i))} />
            <span style={{ textAlign: "left" }}>
              <b>{c.name}</b>
              <small>
                Lv. {levelProgress(get(data.points, c.i)).level} · {forms[look(c.i)]}
              </small>
            </span>
          </button>
        ))}
      </div>
      <section id="wardrobePanel" className="dCard" style={hero.style}>
        <div className="wStage">
          <div className="wHead">
            <span className="wTag">
              <Icon name={locked ? "lock" : current === t ? "check" : "spark"} />
              {forms[t]}
            </span>
            <button
              type="button"
              id="stillC"
              aria-label={still ? "Play animation" : "Pause animation"}
              disabled={less}
              onClick={() => {
                pause(!stop);
                play(0);
              }}
            >
              {still ? "▶" : "Ⅱ"}
            </button>
          </div>
          <div
            id="closetArt"
            className={t >= 2 ? "lateForm" : ""}
            role="img"
            aria-label={`${hero.name}, ${forms[t]}`}
          >
            <Suspense fallback={fallback}>
              {still && !spell ? (
                fallback
              ) : (
                <Motion key={spell} i={i} t={t} paused={still} action={spell ? "magic" : "idle"} />
              )}
            </Suspense>
          </div>
          <button
            type="button"
            className="playSpell"
            onClick={() => play(still && spell ? 0 : spell + 1)}
          >
            <Icon name="spark" />
            {still && spell ? "Hide spell" : "Cast spell"}
          </button>
        </div>
        <div className="wDetails">
          <span className="eyeline">
            {locked ? "Locked preview" : current === t ? "Equipped" : "Unlocked preview"} ·{" "}
            {forms[t]}
          </span>
          <h2>
            {hero.name.split(" ")[0]} <span>{hero.name.split(" ")[1]}</span>
          </h2>
          <div className="wTrack">
            <strong>
              Lv. {p.level} · {num(p.xp)} XP
            </strong>
            <span>
              {p.remaining} XP to level {p.level + 1}
            </span>
          </div>
          <Track value={p.percent} />
          <div className="formsHead">
            <h3>Evolution forms</h3>
            <button
              type="button"
              onClick={() =>
                show(
                  hero.name,
                  <div className="compareForms">
                    {forms.map((name, j) => (
                      <button
                        type="button"
                        key={name}
                        onClick={() => {
                          play(0);
                          fail("");
                          pick(j);
                          go(`inventory-${i}`);
                        }}
                      >
                        <img src={image(i, j)} alt="" />
                        {name} · Lv. {levels[j]}
                      </button>
                    ))}
                  </div>,
                  "Compare forms",
                  true,
                )
              }
            >
              Compare
            </button>
          </div>
          <div id="formsGrid">
            {forms.map((name, j) => (
              <button
                type="button"
                key={name}
                aria-pressed={j === t}
                onClick={() => {
                  play(0);
                  fail("");
                  pick(j);
                }}
              >
                <img src={image(i, j)} alt="" />
                {j === current ? <Icon name="check" /> : lockedAt(j) && <Icon name="lock" />}
                {name}
                <small>Lv. {levels[j]}</small>
              </button>
            ))}
          </div>
          <div role="status" className="wRequirement">
            {locked
              ? "Earn " +
                num(cost(get(levels, t)) - p.xp) +
                " more skill XP to unlock " +
                forms[t] +
                "."
              : current === t
                ? `${forms[t]} is equipped. You’ll see this form on your dashboard.`
                : "Change this appearance without affecting your skill XP."}
          </div>
          <button
            type="button"
            id="applyC"
            className={`cta ${current === t ? "currentLook" : ""}`}
            disabled={saving || locked || t === current}
            onClick={apply}
          >
            {saving
              ? "Saving…"
              : current === t
                ? "Equipped"
                : locked
                  ? `Locked · Level ${levels[t]}`
                  : `Equip ${forms[t]}`}
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
      </section>
    </div>
  );
}
export function Inventory({ i, gallery }: { i: number; gallery: boolean }) {
  const { go, data, show, live } = useGame();
  return (
    <>
      <Heading
        title="Inventory"
        desc="Choose a look for every member of your party."
        count={
          live
            ? live.characters.reduce((n, c) => n + c.unlocked.length, 0)
            : data.points.slice(0, 7).reduce((n, x) => n + maxTier(x) + 1, 0)
        }
        max={28}
      />
      <div className="collectionTools wTools">
        <div className="switches">
          <button type="button" onClick={() => go("inventory")} aria-pressed={!gallery}>
            <img src={asset("inventory/pack")} alt="" />
            Wardrobe
          </button>
          <button type="button" onClick={() => go("items")} aria-pressed={gallery}>
            <img src={asset("inventory/chest")} alt="" />
            Item gallery
          </button>
        </div>
        <span className="closetStatus">
          <Icon name="check" />
          Cosmetic only · No XP bonuses
        </span>
      </div>
      {gallery ? (
        <div id="itemsGrid">
          {items.map(([key, title, sub, desc], j) => {
            const src = asset(`inventory/${key.toLowerCase()}`);
            return (
              <button
                type="button"
                key={key}
                className="collectible dCard"
                style={get(cast, j).style}
                onClick={() =>
                  show(
                    title,
                    <>
                      <div className="awardArt">
                        <img className="medalMain" alt="" src={src} />
                      </div>
                      <p>{desc}</p>
                      <p>Display only. Items can’t be equipped or consumed.</p>
                    </>,
                    sub,
                  )
                }
              >
                <span className="itemArt">
                  <img alt="" src={src} />
                </span>
                <span className="itemName">
                  <span style={{ textAlign: "left" }}>
                    <b>{title}</b>
                    <small>{sub}</small>
                  </span>
                  <Icon name="next" />
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <Wardrobe key={i} i={i} />
      )}
    </>
  );
}
