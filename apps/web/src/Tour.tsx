import { type Character, levelProgress, tiers } from "@gitxp/domain";
import { type CSSProperties, lazy, Suspense, useEffect, useState } from "react";
import { asset, cast, image } from "./art";
import { EntryNav } from "./Entry";
import { Twinkles, useGame } from "./game";
import { demo as demoMode, landing } from "./github";
import { Icon } from "./Icon";
import { cost, forms, get, levels, num, parseRoster } from "./model";

const Motion = lazy(() => import("./Motion"));
function useRoster(demo: boolean) {
  const [attempt, retry] = useState(0);
  const [roster, set] = useState<Character[] | "loading" | "failed">(demo ? [] : "loading");
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    if (attempt > 0) set("loading");
    fetch("/api/v1/me/characters", {
      signal: controller.signal,
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (res) => {
        if (res.status === 401) return [];
        if (!res.ok) throw Error("Unavailable");
        return parseRoster(await res.json());
      })
      .then((rows) => {
        if (!controller.signal.aborted) set(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) set("failed");
      });
    return () => controller.abort();
  }, [demo, attempt]);
  return { roster, retry: () => retry(attempt + 1) };
}
export function Tour({ i }: { i: number }) {
  const { ready, signed, live, less, go, data, look, show } = useGame();
  const { roster, retry } = useRoster(signed || demoMode || landing);
  const remote = live?.characters[i] ?? (Array.isArray(roster) ? roster[i] : undefined);
  const xp = ready ? get(data.points, i) : remote?.progress.xp;
  const current = ready ? look(i) : remote ? tiers.indexOf(remote.equipped) : 0;
  const hero = get(cast, i);
  const [preview, view] = useState<number | null>(null);
  const [paused, pause] = useState(less);
  const [spell, castSpell] = useState(0);
  const t = preview ?? current;
  const [evolve, change] = useState(false);
  const locked = remote
    ? !remote.unlocked.includes(get(tiers, t))
    : get(levels, t) > levelProgress(xp ?? 0).level;
  const leave = () => go(ready ? "dashboard" : signed ? "setup" : "home");
  const focus = (k: number) => go(`character-${k}`);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]") || e.altKey || e.ctrlKey) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft")
        location.hash = `character-${(i + (e.key === "ArrowLeft" ? 6 : 1)) % 7}`;
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [i]);
  const still = less || paused;
  const fallback = (
    <div id="liveArt">
      <img alt="" src={image(i, t)} />
    </div>
  );
  return (
    <main id="tour" style={{ ...hero.style, "--paper": hero.tone } as CSSProperties}>
      <EntryNav tour />
      <div className="tourContent">
        <div id="tourBox">
          <section className="gallery" aria-label="Character preview">
            <div className="top">
              <span className="portraitLabel" id="tag">
                <Icon name={locked ? "lock" : "check"} />
                {forms[t]} {t !== current && "preview"}
              </span>
              <button
                type="button"
                id="motionToggle"
                aria-label={still ? "Play animation" : "Pause animation"}
                disabled={less}
                onClick={() => {
                  pause(!paused);
                  castSpell(0);
                  change(false);
                }}
              >
                {still ? "▶" : "Ⅱ"}
              </button>
            </div>
            <div id="picture" role="img" aria-label={`${hero.name} ${forms[t]}`}>
              <Twinkles />
              <Suspense fallback={fallback}>
                {still && !spell ? (
                  fallback
                ) : (
                  <Motion
                    key={spell}
                    i={i}
                    t={t}
                    paused={still}
                    action={spell ? "magic" : evolve && !still ? "evolve" : "idle"}
                  />
                )}
              </Suspense>
            </div>
            <button
              type="button"
              className="cast"
              id="spell"
              onClick={() => castSpell(still && spell ? 0 : spell + 1)}
            >
              <Icon name="spark" />
              {still ? (spell ? "Hide spell" : "Show spell") : "Cast spell"}
            </button>
          </section>
          <section id="tourInfo">
            <div id="chapter">
              <img alt="" src={asset(`skills/${hero.id}`)} />
              Meet the party <i /> 0{i + 1} / 07
            </div>
            <h1 id="tourName">
              {hero.name.split(" ")[0]} <span>{hero.name.split(" ")[1]}</span>
            </h1>
            <p id="bio">{hero.bio}</p>
            <div id="scoreCard">
              <img alt="" src={asset("crystals/shard")} />
              <div className="earned" id="earned">
                {xp !== undefined ? (
                  <>
                    Level {levelProgress(xp).level}
                    <i />
                    {num(xp)} XP
                  </>
                ) : roster === "loading" ? (
                  "Loading…"
                ) : roster === "failed" ? (
                  <button type="button" onClick={retry}>
                    Retry progress
                  </button>
                ) : (
                  "Class preview"
                )}
              </div>
              <button
                type="button"
                id="xpDetails"
                onClick={() =>
                  show(
                    "How XP works",
                    <>
                      <p>{hero.example}</p>
                      <p>
                        Shared work divides the award among matching skills. Previewing a form never
                        changes your XP.
                      </p>
                      {ready && (
                        <button type="button" className="cta" onClick={() => go(`inventory-${i}`)}>
                          Open wardrobe
                        </button>
                      )}
                    </>,
                    hero.name,
                  )
                }
              >
                How XP works
                <Icon name="help" />
              </button>
            </div>
            <h2 id="tierTitle">Evolution forms</h2>
            <div id="looks">
              {forms.map((name, n) => (
                <button
                  type="button"
                  key={name}
                  aria-pressed={t === n}
                  onClick={() => {
                    change(n === t + 1);
                    view(n);
                    castSpell(0);
                  }}
                >
                  {(remote
                    ? !remote.unlocked.includes(get(tiers, n))
                    : get(levels, n) > levelProgress(xp ?? 0).level) && <Icon name="lock" />}
                  <img src={image(i, n)} alt="" />
                  {name}
                  <small>Lv. {levels[n]}</small>
                </button>
              ))}
            </div>
            <div id="tierNote" role="status">
              <Icon name={locked ? "lock" : "help"} />
              <span>
                {locked && xp !== undefined
                  ? num(Math.max(0, cost(get(levels, t)) - xp)) +
                    " more XP to reach level " +
                    levels[t] +
                    "."
                  : t === current && ready
                    ? "Equipped · Change forms in Inventory."
                    : "Preview any form. Each character levels up independently."}
              </span>
            </div>
          </section>
        </div>
        <div className="partyControls">
          <button type="button" id="tourPrev" onClick={() => focus((i + 6) % 7)}>
            <Icon name="left" />
            Previous
          </button>
          <div id="members">
            {cast.map((c) => (
              <button
                type="button"
                key={c.id}
                aria-label={c.name}
                title={c.name}
                aria-pressed={i === c.i}
                style={{ "--tint": c.tone } as CSSProperties}
                onClick={() => focus(c.i)}
              >
                <img alt="" src={image(c.i)} />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="cta"
            id="tourNext"
            onClick={() => (i === 6 ? leave() : focus(i + 1))}
          >
            {i === 6 ? "Finish tour" : "Next character"}
            <Icon name="right" />
          </button>
        </div>
        <p className="tourFoot">
          {ready
            ? live
              ? "Your progress"
              : "Sample progress"
            : roster === "failed"
              ? "Progress unavailable"
              : remote
                ? "Your progress"
                : "Meet all seven characters"}{" "}
          · Use ← and → to explore.
        </p>
      </div>
    </main>
  );
}
