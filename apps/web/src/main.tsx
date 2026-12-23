import { AccessSummary, AuthNotice, ConnectedDashboard, GitHubSetup } from "./GitHubViews";
import { RewardStrip } from "./Rewards";
import { Ledger } from "./SyncPanel";
import "./style.css";
import { Component, type ReactNode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import icon from "../../../assets/brand/icons/favicon.svg";
import { cast, darkLogo, image, logo } from "./art";
import { Achievements, Inventory } from "./Collection";
import { Activity, Dashboard } from "./Dashboard";
import { Account, Home } from "./Entry";
import { Game, useGame } from "./game";
import { demo, landing } from "./github";
import { Icon } from "./Icon";
import { Launch, PartyScreen } from "./Launch";
import { type Access, get, returning } from "./model";
import { Profile } from "./Profile";
import { Settings, tabs } from "./Settings";
import { Setup } from "./Setup";
import { states } from "./SyncButton";
import { Tour } from "./Tour";

const favicon = document.createElement("link");
favicon.rel = "icon";
favicon.href = icon;
document.head.append(favicon);
const nav = [
  ["dashboard", "Dashboard", "repo"],
  ["character-0", "Characters", "spark"],
  ["activity", "Activity", "ship"],
  ["achievements", "Achievements", "trophy"],
  ["inventory", "Inventory", "key"],
] as const;
function Header() {
  const { route, prefs, go, look, live } = useGame();
  const i = prefs.lead;
  return (
    <div className="dTop">
      <div className="dWrap">
        <button
          type="button"
          className="dLogo"
          aria-label="GitXP dashboard"
          onClick={() => go("dashboard")}
        >
          <img src={prefs.night ? darkLogo : logo} alt="GitXP" />
        </button>
        <nav className="dNav" aria-label="Player navigation">
          {nav.map(([to, name, ico]) => (
            <button
              type="button"
              key={to}
              aria-current={
                route === to ||
                (to === "inventory" && (route === "items" || route.startsWith("inventory-")))
                  ? "page"
                  : undefined
              }
              onClick={() => go(to)}
            >
              <Icon name={ico} />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="uUser">
          <button
            type="button"
            className="dUser"
            aria-label={`${live?.session.handle ?? "Mina Reyes"}, developer profile`}
            aria-current={route === "profile" ? "page" : undefined}
            onClick={() => go("profile")}
          >
            <span className="face" style={{ background: get(cast, i).tone }}>
              <img alt="" src={image(i, look(i))} />
            </span>
            <span>{live?.session.handle ?? "Mina Reyes"}</span>
          </button>
          <button
            type="button"
            className="uGear"
            aria-label="Settings and preferences"
            aria-current={tabs.some(([k]) => route === k) ? "page" : undefined}
            onClick={() => go("settings")}
          >
            <Icon name="settings" />
          </button>
        </div>
      </div>
    </div>
  );
}
function Options() {
  const { player, patch, go, logout } = useGame();
  const [mode, select] = useState("keep");
  const [access, set] = useState(player.access);
  return (
    <>
      <p>Explore sample states in this tab. Changing the player resets sample progress.</p>
      <label htmlFor="mode">Player</label>
      <select id="mode" value={mode} onChange={(e) => select(e.target.value)}>
        {["keep", "returning", "new", "empty"].map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
      <label htmlFor="access">GitHub access</label>
      <select id="access" value={access} onChange={(e) => set(e.target.value as Access)}>
        {Object.entries(states).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="cta"
        onClick={() => {
          patch({
            player: {
              ...(mode === "keep" ? player : { ...returning(), kind: mode as typeof player.kind }),
              access,
            },
            shared: false,
          });
          go("dashboard");
        }}
      >
        Apply demo
      </button>
      <button
        type="button"
        className="subtle"
        onClick={() => {
          logout();
          go("expired");
        }}
      >
        Expire session
      </button>
    </>
  );
}
function Loading() {
  return (
    <section className="uLoad" aria-busy="true">
      <div className="greet">
        <h1>Loading your party…</h1>
      </div>
      <div className="uSkeleton">
        {[1, 2, 3].map((i) => (
          <section key={i} className="dCard">
            <i />
            <i />
            <i />
          </section>
        ))}
      </div>
      <div className="uSkParty">
        {cast.map((c) => (
          <section key={c.id} className="dCard">
            <i />
            <i />
          </section>
        ))}
      </div>
    </section>
  );
}
function PlayerPage({ children }: { children: ReactNode }) {
  const { go, player, show, prefs, less, live, logout } = useGame();
  const [loading, wait] = useState(true);
  useEffect(() => {
    if (!loading) {
      const title = document.querySelector<HTMLElement>("#dash h1");
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
      return;
    }
    const id = setTimeout(() => wait(false), 300);
    return () => clearTimeout(id);
  }, [loading]);
  return (
    <main id="dash" className={(prefs.night ? "night " : "") + (less ? "still" : "")}>
      <Header />
      <div className="dWrap">
        {loading ? (
          <Loading />
        ) : (
          <>
            {player.access !== "ok" && (
              <div className="noticeBar" role="status">
                <Icon name="issue" />
                {states[player.access]} ·{" "}
                {player.access === "lost"
                  ? "Activity hidden until reconnection."
                  : "Showing your last verified progress."}
                <button type="button" className="dLink" onClick={() => go("connection")}>
                  Connection
                </button>
              </div>
            )}
            {children}
          </>
        )}
        <div className="dFoot">
          <span>
            <Icon name="lock" />
            {live ? "Private profile" : "Sample data"} · {player.zone}
          </span>
          {live ? (
            <button type="button" onClick={logout}>
              Sign out
            </button>
          ) : (
            <button type="button" onClick={() => show("Demo options", <Options />)}>
              <Icon name="tune" />
              Demo options
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
function ErrorScreen({ expired = false, failed = false }: { expired?: boolean; failed?: boolean }) {
  return (
    <main id="uError">
      <div className="uErrorBox">
        <img src={image(5, 1)} alt="" />
        <span>{failed ? "Unavailable" : expired ? "Session ended" : "404"}</span>
        <h1>{failed ? "Something went wrong." : expired ? "Sign in again." : "Page not found."}</h1>
        <p>
          {expired
            ? "Your party is waiting for you."
            : "Return to GitXP to continue your adventure."}
        </p>
        <button
          type="button"
          className="cta"
          onClick={() => {
            location.hash = expired ? "sign-in" : "home";
            if (failed) location.reload();
          }}
        >
          {expired ? "Sign in" : "Go home"}
          <Icon name="right" />
        </button>
      </div>
    </main>
  );
}
class Boundary extends Component<{ children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <ErrorScreen failed /> : this.props.children;
  }
}
function App() {
  const { route, signed, ready, live, server } = useGame();
  if (landing && !demo) {
    if (route === "sign-in" || route === "sign-up") return <Launch key={route} intent={route} />;
    if (/^character-[0-6]$/.test(route)) return <Tour key={route} i={Number(route.at(-1))} />;
    return <Home />;
  }
  if (server === "loading") return <PartyScreen />;
  if (server === "failed" || route.startsWith("auth-")) return <AuthNotice />;
  if (live) {
    if (route === "home") return <Home />;
    if (route === "setup" || !ready) return <GitHubSetup live={live} />;
    if (["sign-in", "sign-up", "dashboard"].includes(route))
      return (
        <PlayerPage>
          <ConnectedDashboard live={live} />
        </PlayerPage>
      );
    if (route === "activity")
      return (
        <PlayerPage>
          <div className="pTop">
            <h1>Activity</h1>
          </div>
          <RewardStrip live={live} />
          <AccessSummary live={live} />
          <Ledger
            key={live.snapshot?.throughDate + String(live.lastSync?.id) + live.lastSync?.phase}
          />
        </PlayerPage>
      );
  }
  if (route === "home") return <Home />;
  if (route === "sign-up" || route === "sign-in")
    return signed ? (
      ready ? (
        <PlayerPage>
          <Dashboard />
        </PlayerPage>
      ) : (
        <Setup />
      )
    ) : (
      <Account key={route} signup={route === "sign-up"} />
    );
  if (/^character-[0-6]$/.test(route)) return <Tour key={route} i={Number(route.at(-1))} />;
  if (route === "expired") return <ErrorScreen expired />;
  if (route === "setup") return signed ? <Setup /> : <ErrorScreen expired />;
  const pages: Record<string, ReactNode> = {
    dashboard: <Dashboard />,
    activity: <Activity />,
    achievements: <Achievements />,
    profile: <Profile />,
  };
  const view = Object.hasOwn(pages, route) ? (
    pages[route]
  ) : tabs.some(([k]) => k === route) ? (
    <Settings />
  ) : /^inventory(-[0-6])?$/.test(route) || route === "items" ? (
    <Inventory i={Number(route.split("-")[1] ?? 0)} gallery={route === "items"} />
  ) : null;
  if (!view) return <ErrorScreen />;
  if (!signed) return <ErrorScreen expired />;
  if (!ready) return <Setup />;
  return <PlayerPage>{view}</PlayerPage>;
}
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <Boundary>
      <Game>
        <App />
      </Game>
    </Boundary>,
  );
