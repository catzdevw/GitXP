import { type RewardRecap, tiers } from "@gitxp/domain";
import { lazy, Suspense, useEffect, useState } from "react";
import { asset, badge, cast, image } from "./art";
import { useGame } from "./game";
import { type Live, liveSummary } from "./github";
import { Icon } from "./Icon";
import { forms, get, num } from "./model";

const Motion = lazy(() => import("./Motion"));
const delta = (xp: number) => `${xp > 0 ? "+" : ""}${num(xp)} XP`;
function headline({ player, party, badges }: RewardRecap) {
  if (player.level > player.fromLevel) return `Level ${player.level} reached!`;
  if (party.some((c) => c.unlocked.length)) return "New forms unlocked!";
  if (player.xp > 0) return "Your party earned XP";
  if (badges.length) return "New achievements";
  return "XP updated";
}

export function RewardStrip({ live }: { live: Live }) {
  const { show } = useGame();
  const r = live.recap;
  if (!r || !live.snapshot) return null;
  const earned = liveSummary(live).earned.filter((b) => b.grantId && r.badges.includes(b.grantId));
  const unlocked = r.party.reduce((n, c) => n + c.unlocked.length, 0);
  const highlights = [
    r.player.xp
      ? delta(r.player.xp)
      : r.party.some((c) => c.xp)
        ? "Skill allocation updated"
        : null,
    unlocked ? `${unlocked} new form${unlocked === 1 ? "" : "s"}` : null,
    earned.length ? `${earned.length} badge${earned.length === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  const title = headline(r);
  const open = () => {
    const receipt = r.seen
      ? null
      : live.acknowledge(r.version).then(
          () => true,
          () => false,
        );
    show(
      title,
      <Reveal recap={r} earned={earned} receipt={receipt} />,
      `Settlement · through ${live.snapshot?.throughDate}`,
      true,
    );
  };
  return (
    <section className={`dCard rewardStrip ${r.seen ? "past" : ""}`} aria-label="Latest settlement">
      <img alt="" src={asset(r.player.xp < 0 ? "inventory/scroll" : "inventory/chest")} />
      <div>
        <h2>{r.seen ? "Last settlement" : title}</h2>
        <p>{highlights.join(" · ")}</p>
      </div>
      <div className="rewardPreview" aria-hidden="true">
        {earned.slice(0, 3).map((b) => (
          <img key={b.id} alt="" src={badge(b.id)} />
        ))}
      </div>
      <button type="button" className={r.seen ? "dLink" : "cta"} onClick={open}>
        {r.seen ? "Review settlement" : r.player.xp < 0 ? "View changes" : "View rewards"}{" "}
        <Icon name="right" />
      </button>
    </section>
  );
}
type Earned = ReturnType<typeof liveSummary>["earned"];
function Reveal({
  recap: r,
  earned,
  receipt,
}: {
  recap: RewardRecap;
  earned: Earned;
  receipt: Promise<boolean> | null;
}) {
  const { go, close, look, less } = useGame();
  const initial =
    r.party.find((c) => c.unlocked.length) ??
    r.party.find((c) => c.level > c.fromLevel) ??
    r.party.find((c) => c.xp > 0) ??
    r.party[0];
  const [member, pick] = useState(initial);
  const [preview, view] = useState<number | null>(null);
  const [stopped, stop] = useState(false);
  const [run, restart] = useState(0);
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (receipt) void receipt.then((ok) => fail(!ok));
  }, [receipt]);
  const i = member?.slot ?? 0;
  const hero = get(cast, i);
  const unlock = member?.unlocked.at(-1);
  const t = preview ?? (unlock ? tiers.indexOf(unlock) : look(i));
  const promoted = r.player.level > r.player.fromLevel && member === initial;
  const action =
    member && t > 0 && member.unlocked.includes(get(tiers, t))
      ? "evolve"
      : member && (member.level > member.fromLevel || (promoted && member.xp > 0))
        ? "level"
        : member && member.xp > 0
          ? "xp"
          : "idle";
  const still = (
    <img className="rewardStill" alt="" src={member ? image(i, t) : asset("crystals/winged")} />
  );
  const play = () => {
    stop(false);
    restart((n) => n + 1);
  };
  return (
    <div className="rewardReveal">
      <div className="rewardLayout">
        <div className="rewardPortrait" style={hero.style}>
          <div className="rewardPose" aria-hidden="true">
            {member && !less && !stopped ? (
              <Suspense fallback={still}>
                <Motion
                  key={run}
                  i={i}
                  t={t}
                  action={action}
                  paused={false}
                  collect={preview === null && member.xp > 0}
                  celebrate={preview === null && (promoted || member.level > member.fromLevel)}
                />
              </Suspense>
            ) : (
              still
            )}
          </div>
          <strong aria-live="polite">{member ? hero.name : "General XP"}</strong>
          {member && (
            <span>
              {forms[t]} · Level {member.level}
            </span>
          )}
          {member && !less && (
            <div className="rewardControls">
              {!stopped && (
                <button type="button" onClick={() => stop(true)}>
                  Pause
                </button>
              )}
              <button type="button" onClick={play}>
                Replay
              </button>
            </div>
          )}
        </div>
        <div className="rewardBreakdown">
          <p>
            <b>{delta(r.player.xp)}</b> · Player{" "}
            {r.player.fromLevel !== r.player.level ? `Lv. ${r.player.fromLevel} → ` : ""}Lv.{" "}
            {r.player.level}
          </p>
          {r.party.map((c) => {
            const h = get(cast, c.slot);
            return (
              <div className="rewardRow" key={c.slot} style={h.style}>
                <button
                  type="button"
                  aria-pressed={member === c}
                  onClick={() => {
                    pick(c);
                    view(null);
                    play();
                  }}
                >
                  <img alt="" src={image(c.slot, look(c.slot))} />
                  <span>
                    {h.name}
                    <small>
                      Lv. {c.fromLevel}
                      {c.level !== c.fromLevel ? ` → ${c.level}` : ""}
                    </small>
                  </span>
                  <b>{delta(c.xp)}</b>
                </button>
                {c.unlocked.map((u) => (
                  <button
                    type="button"
                    className="rewardForm"
                    key={u}
                    onClick={() => {
                      pick(c);
                      view(tiers.indexOf(u));
                      play();
                    }}
                  >
                    <Icon name="spark" />
                    {get(forms, tiers.indexOf(u))} unlocked <Icon name="right" />
                  </button>
                ))}
              </div>
            );
          })}
          {!!r.general && <p>General · {delta(r.general)}</p>}
          {r.party.some((c) => c.xp < 0) || r.general < 0 ? (
            <p>Corrected history can change XP. Earned badges and forms stay unlocked.</p>
          ) : null}
        </div>
      </div>
      {!!earned.length && (
        <div className="rewardMedals">
          {earned.map((b) => (
            <button type="button" key={b.id} onClick={() => go("achievements")}>
              <img src={badge(b.id)} alt="" />
              <span>
                {b.title}
                <small>{b.earnedOn}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      {failed && <p role="alert">Couldn’t mark this recap as seen. Your rewards are saved.</p>}
      <div className="rewardActions">
        {member && (
          <button className="subtle" type="button" onClick={() => go(`inventory-${i}`)}>
            Open wardrobe
          </button>
        )}
        <button className="cta" type="button" onClick={close}>
          Done <Icon name="check" />
        </button>
      </div>
    </div>
  );
}
