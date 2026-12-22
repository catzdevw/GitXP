import { asset, badge, cast, image } from "./art";
import { Rack } from "./Collection";
import { History, Squad } from "./Dashboard";
import day from "./day.svg";
import { AccessSummary } from "./GitHubViews";
import { useGame } from "./game";
import { Icon } from "./Icon";
import { forms, get, num } from "./model";
import night from "./night.svg";
import { Track } from "./Track";
export function Sky({ dark }: { dark: boolean }) {
  return <img className="pSky" src={dark ? night : day} alt="" />;
}
export function Lead() {
  const { prefs, prefer, look, close } = useGame();
  return (
    <>
      <p>Pick a companion for your private profile and account menu.</p>
      <div className="leadList">
        {cast.map((c) => (
          <button
            type="button"
            key={c.id}
            aria-pressed={prefs.lead === c.i}
            onClick={() => {
              prefer({ lead: c.i });
              close();
            }}
          >
            <img alt="" src={image(c.i, look(c.i))} />
            {c.name}
          </button>
        ))}
      </div>
    </>
  );
}
export function Profile() {
  const { go, look, data, show, prefs, session, live } = useGame();
  const i = prefs.lead,
    p = data.progress,
    latest = data.earned[0];
  return (
    <>
      <div className="pTop">
        <h1>Developer profile</h1>
        <div>
          <button type="button" className="outlineP" onClick={() => go("settings")}>
            <Icon name="settings" />
            Settings
          </button>
          <button type="button" className="cta" onClick={() => go("sharing")}>
            <Icon name="share" />
            {live ? "Privacy" : session.shared ? "Manage sharing" : "Share profile"}
          </button>
        </div>
      </div>
      <section className={`pBanner dCard ${prefs.night ? "dusk" : ""}`}>
        <Sky dark={prefs.night} />
        <div className="heroP">
          <button
            type="button"
            aria-label="Choose featured character"
            onClick={() => show("Featured character", <Lead />)}
            className="leadP"
          >
            <img alt="" src={image(i, look(i))} />
            <span>
              <Icon name="pen" />
            </span>
          </button>
          <div className="playerP">
            <button type="button" onClick={() => go("sharing")} className="pillP">
              <Icon name={session.shared ? "globe" : "lock"} />
              {session.shared ? "Public preview" : "Private profile"}
            </button>
            <h2>{live?.session.handle ?? "Mina Reyes"}</h2>
            <div className="handleP">
              <Icon name="github" />@{live?.session.handle ?? "mina-dev"}
            </div>
            <button type="button" className="nameP" onClick={() => go(`inventory-${i}`)}>
              {get(cast, i).name} · {forms[look(i)]} <Icon name="next" />
            </button>
          </div>
        </div>
        <div className="summaryP">
          <button type="button" onClick={() => go("dashboard")} className="levelP">
            <img src={asset("crystals/winged")} alt="" />
            <strong>Level {p.level}</strong>
            <b>{num(p.xp)} XP</b>
          </button>
          <Track big value={p.percent} />
          <div className="remainingP">
            {p.remaining} XP to level {p.level + 1}
          </div>
          <div className="numbersP">
            <button
              type="button"
              onClick={() =>
                show(
                  "Current streak",
                  <p>
                    {data.streak} active {data.streak === 1 ? "day" : "days"} through{" "}
                    {live?.snapshot?.throughDate ?? "yesterday"}. Personal best · {data.best}{" "}
                    {data.best === 1 ? "day" : "days"}.
                  </p>,
                )
              }
            >
              <img src={asset(data.streak ? "streaks/active" : "streaks/ember")} alt="" />
              <span>
                <b>
                  {data.streak} {data.streak === 1 ? "day" : "days"}
                </b>
                Current streak
              </span>
            </button>
            <button type="button" onClick={() => go("achievements")}>
              <img src={latest ? badge(latest.id) : asset("inventory/chest")} alt="" />
              <span>
                <b>{data.earned.length} / 15</b>Achievements
              </span>
            </button>
          </div>
        </div>
      </section>
      <Squad profile />
      <div className="lowerP">
        <Rack profile />
        <section className="dCard dSection">
          {live ? <AccessSummary live={live} /> : <History compact />}
        </section>
      </div>
    </>
  );
}
