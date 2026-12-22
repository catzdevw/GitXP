import { useState } from "react";
import { image } from "./art";
import { projects } from "./catalog";
import { GitHubSettings } from "./GitHubViews";
import { useGame, Zone } from "./game";
import { Icon } from "./Icon";
import { get } from "./model";
import { Lead, Sky } from "./Profile";
import { Repositories } from "./Setup";
import { Sharing } from "./Sharing";
import { SyncButton, states } from "./SyncButton";
export const tabs = [
  ["settings", "Preferences", "tune"],
  ["sharing", "Profile sharing", "share"],
  ["connection", "GitHub connection", "github"],
  ["account", "Account", "user"],
] as const;
function Preferences() {
  const { player, prefs, prefer, look, reduced, less } = useGame();
  const zone = prefs.display || player.zone;
  return (
    <>
      <section className="dCard panelP">
        <div className="headingP">
          <h2>Appearance</h2>
          <span id="savedP">
            <Icon name="check" />
            Device preferences
          </span>
        </div>
        <p>Choose a look for your player pages.</p>
        <div className="themesP">
          {["Daylight", "Moonlight"].map((name, i) => (
            <button
              type="button"
              key={name}
              data-night={!!i}
              onClick={() => prefer({ night: !!i })}
              aria-pressed={prefs.night === !!i}
            >
              <span className="themePic">
                <Sky dark={!!i} />
                <img src={image(i ? 5 : 0, look(i ? 5 : 0))} alt="" />
              </span>
              <span className="themeCaption">
                <Icon name={i ? "moon" : "sun"} />
                {name}
                <i>
                  <Icon name="check" />
                </i>
              </span>
            </button>
          ))}
        </div>
        <div className="rowP">
          <div>
            <h3>Reduce motion</h3>
            <p>
              {reduced
                ? "Your device has reduced motion enabled."
                : "Pause character loops and show still reward effects."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Reduce motion"
            aria-checked={less}
            disabled={reduced}
            onClick={() => prefer({ still: !prefs.still })}
          >
            <i />
          </button>
        </div>
      </section>
      <section className="dCard panelP">
        <h2>Time zone</h2>
        <p>Choose a local display time.</p>
        <div className="zoneP">
          <label htmlFor="tz">
            Display time zone
            <Zone value={zone} onChange={(display) => prefer({ display })} />
          </label>
          <span>
            <Icon name="clock" />
            {new Date().toLocaleTimeString("en-US", {
              timeZone: zone,
              hour: "numeric",
              minute: "2-digit",
            })}
          </span>
        </div>
        <div className="noteP">
          <Icon name="lock" />
          <span>
            <b>Scoring time zone · {player.zone}</b>XP and streaks follow your onboarding calendar.
          </span>
        </div>
      </section>
    </>
  );
}
function AccessEditor() {
  const { player, update, patch, close } = useGame();
  const [ids, change] = useState(player.repos);
  return (
    <>
      <Repositories selected={ids} change={change} />
      <p>
        Changing scope resets the sample history to one qualifying change per selected project and
        withdraws your card.
      </p>
      <button
        type="button"
        className="cta"
        disabled={!ids.length}
        onClick={() => {
          update({ kind: "new", repos: ids, looks: {} });
          patch({ shared: false });
          close();
        }}
      >
        Apply sample sync
      </button>
    </>
  );
}
function Connection() {
  const { player, show, update, patch, close } = useGame();
  const lost = player.access === "lost";
  return (
    <>
      <section className="dCard panelP">
        <div className="headingP">
          <h2>GitHub connection</h2>
          <span className="statusP">{states[player.access]}</span>
        </div>
        <div className="rowP">
          <div>
            <h3>
              <Icon name="github" /> @mina-dev
            </h3>
            <p>Sample account</p>
          </div>
          <SyncButton />
        </div>
        <div className="noteP">
          <Icon name="key" />
          <span>
            <b>Read access</b>GitXP checks contributions in selected projects. It can’t change your
            code.
          </span>
        </div>
      </section>
      <section className="dCard panelP">
        <h2>Repository access</h2>
        <p>
          {lost
            ? "Reconnect to review projects."
            : `${player.repos.length} selected · Only eligible work earns XP.`}
        </p>
        {!lost && (
          <>
            {player.repos.map((i) => (
              <div key={i} className="repoP">
                <Icon name="repo" />
                {get(projects, i)[0]}
                <small>{get(projects, i)[1]}</small>
              </div>
            ))}
            <button
              type="button"
              className="dLink"
              onClick={() => show("Choose repositories", <AccessEditor />)}
            >
              Manage repositories
            </button>
            <div className="rowP">
              <div>
                <h3>Disconnect GitHub</h3>
                <p>Stop syncing and keep settled progress.</p>
              </div>
              <button
                type="button"
                className="outlineP danger"
                onClick={() =>
                  show(
                    "Disconnect GitHub?",
                    <>
                      <p>Activity details will be hidden and your public preview withdrawn.</p>
                      <button
                        type="button"
                        className="cta"
                        onClick={() => {
                          update({ access: "lost" });
                          patch({ shared: false });
                          close();
                        }}
                      >
                        Confirm disconnect
                      </button>
                    </>,
                  )
                }
              >
                Disconnect
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
function Delete() {
  const { logout, prefer } = useGame();
  const [verified, verify] = useState(false);
  const [text, set] = useState("");
  return (
    <>
      <p>This clears the sample session and preferences. No GitHub account is affected.</p>
      {verified ? (
        <>
          <label htmlFor="confirm">Type DELETE to confirm</label>
          <input id="confirm" value={text} onChange={(e) => set(e.target.value)} />
          <button
            type="button"
            className="cta"
            disabled={text !== "DELETE"}
            onClick={() => {
              prefer({ night: false, lead: 0, display: "", still: false });
              logout();
            }}
          >
            Delete demo account
          </button>
        </>
      ) : (
        <button type="button" className="cta" onClick={() => verify(true)}>
          Verify sample account
        </button>
      )}
    </>
  );
}
function Account() {
  const { show, logout } = useGame();
  return (
    <section className="dCard panelP">
      <h2>Account</h2>
      <div className="rowP">
        <div>
          <h3>Mina Reyes</h3>
          <p>@mina-dev · Sample account</p>
        </div>
        <button
          type="button"
          className="outlineP"
          onClick={() => show("Featured character", <Lead />)}
        >
          Change character
        </button>
      </div>
      <div className="rowP">
        <div>
          <h3>Sign out</h3>
          <p>End the sample session in this tab.</p>
        </div>
        <button
          type="button"
          className="outlineP"
          onClick={() =>
            show(
              "Sign out?",
              <button type="button" className="cta" onClick={logout}>
                Confirm sign out
              </button>,
            )
          }
        >
          <Icon name="out" />
          Sign out
        </button>
      </div>
      <div className="rowP">
        <div>
          <h3>Delete account</h3>
          <p>Clear your sample data and device preferences.</p>
        </div>
        <button
          type="button"
          className="outlineP danger"
          onClick={() => show("Delete demo account?", <Delete />)}
        >
          Delete account
        </button>
      </div>
    </section>
  );
}
export function Settings() {
  const { route, go, prefs, look, live } = useGame();
  return (
    <>
      <div className="pTop">
        <h1>Settings &amp; preferences</h1>
        <button type="button" className="outlineP" onClick={() => go("profile")}>
          <Icon name="left" />
          My profile
        </button>
      </div>
      <div className="layoutP">
        <aside className="sideP dCard">
          <button type="button" className="memberP" onClick={() => go("profile")}>
            <span className="face">
              <img alt="" src={image(prefs.lead, look(prefs.lead))} />
            </span>
            <span>
              {live?.session.handle ?? "Mina Reyes"}
              <small>@{live?.session.handle ?? "mina-dev"}</small>
            </span>
            <Icon name="next" />
          </button>
          <div className="tabsP">
            {tabs.map(([k, name, icon]) => (
              <button
                type="button"
                key={k}
                aria-current={route === k ? "page" : undefined}
                onClick={() => go(k)}
              >
                <Icon name={icon} />
                {name}
              </button>
            ))}
          </div>
        </aside>
        <div id="paneP">
          {route === "settings" ? (
            <Preferences />
          ) : live ? (
            <GitHubSettings live={live} />
          ) : route === "sharing" ? (
            <Sharing />
          ) : route === "connection" ? (
            <Connection />
          ) : (
            <Account />
          )}
        </div>
      </div>
    </>
  );
}
