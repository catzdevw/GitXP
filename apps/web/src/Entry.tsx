import { useState } from "react";
import { cast, image, lineup, logo } from "./art";
import { useGame } from "./game";
import { demo } from "./github";
import { Icon } from "./Icon";
import { Launch } from "./Launch";
import { get } from "./model";

export function Home() {
  const { go, show, ready, signed } = useGame();
  return (
    <main id="home" data-style="party">
      <header>
        <nav aria-label="Main navigation">
          <button type="button" aria-current="page" onClick={() => go("home")}>
            Home
          </button>
          <button
            type="button"
            onClick={() =>
              show(
                "How it works",
                <>
                  <ol className="steps">
                    <li>
                      <strong>Connect GitHub</strong>Choose public repositories for XP.
                    </li>
                    <li>
                      <strong>Earn XP</strong>Ship work, collaborate, review and report issues.
                    </li>
                    <li>
                      <strong>Grow your party</strong>Unlock new forms at levels 10, 25 and 50.
                    </li>
                  </ol>
                  <button type="button" className="cta" onClick={() => go("character-0")}>
                    Meet the party <Icon name="right" />
                  </button>
                </>,
              )
            }
          >
            How it works
          </button>
          <button type="button" onClick={() => go("character-0")}>
            Characters
          </button>
        </nav>
      </header>
      <section className="hero">
        <img className="logo" alt="GitXP" src={logo} />
        <h1>
          Level up as you <span>code.</span>
        </h1>
        <p>Earn XP from public GitHub contributions and evolve your characters.</p>
        <div className="actions">
          {signed ? (
            <button
              type="button"
              className="primary"
              onClick={() => go(ready ? "dashboard" : "setup")}
            >
              {ready ? "Open dashboard" : "Resume setup"}
              <Icon name="right" />
            </button>
          ) : (
            <>
              <button type="button" className="primary" onClick={() => go("sign-up")}>
                <Icon name="github" />
                Sign up with GitHub
              </button>
              <button type="button" className="secondary" onClick={() => go("sign-in")}>
                Sign in
                <Icon name="right" />
              </button>
            </>
          )}
        </div>
      </section>
      <div id="party">
        {lineup.map((i) => (
          <button
            type="button"
            key={i}
            aria-label={get(cast, i).name}
            onClick={() => go(`character-${i}`)}
          >
            <img src={image(i)} alt="" />
            <span>{get(cast, i).name}</span>
          </button>
        ))}
      </div>
    </main>
  );
}
export function EntryNav({ setup = false, tour = false }: { setup?: boolean; tour?: boolean }) {
  const { show, go, ready, signed, logout } = useGame();
  const exit = () => go(ready ? "dashboard" : signed ? "setup" : "home");
  return (
    <div className="accountNav">
      <button type="button" aria-label="Home" onClick={() => go("home")}>
        <Icon name="left" />
        <span className="word">Home</span>
      </button>
      <button type="button" aria-label="GitXP home" onClick={() => go("home")}>
        <img src={logo} alt="GitXP" />
      </button>
      {tour ? (
        <button type="button" id="skipTour" onClick={exit}>
          Skip tour
          <Icon name="right" />
        </button>
      ) : setup ? (
        <button type="button" aria-label="Sign out" onClick={logout}>
          <Icon name="out" />
          <span className="word">Sign out</span>
        </button>
      ) : (
        <button
          type="button"
          aria-label="Help"
          onClick={() =>
            show(
              "Signing in with GitHub",
              <p>
                Choose the same GitHub account each time, even after a rename. If a request expires,
                start again. Enter credentials only on GitHub.
              </p>,
            )
          }
        >
          <Icon name="help" />
        </button>
      )}
    </div>
  );
}
function Authorize({ signup, fail }: { signup: boolean; fail: (msg: string) => void }) {
  const { login, close } = useGame();
  const [result, set] = useState(signup ? "New player" : "Returning player");
  return (
    <>
      <p>This browser demo uses sample data. No credentials or GitHub permissions are requested.</p>
      <label htmlFor="result">Simulated response</label>
      <select id="result" value={result} onChange={(e) => set(e.target.value)}>
        {[
          "New player",
          "Returning player",
          "Access declined",
          "Request expired",
          "Connection failed",
        ].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <button
        type="button"
        className="cta"
        onClick={() => {
          if (result.endsWith("player")) login(result === "New player");
          else {
            close();
            fail(result);
          }
        }}
      >
        Continue demo <Icon name="right" />
      </button>
    </>
  );
}
export function Account({ signup }: { signup: boolean }) {
  const { go, show } = useGame();
  const [error, fail] = useState("");
  const [opening, open] = useState(false);
  if (opening) return <Launch intent="github" cancel={() => open(false)} />;
  const start = () =>
    !demo
      ? open(true)
      : show("GitHub authorization", <Authorize signup={signup} fail={fail} />, "Sample account");
  return (
    <main id="account">
      <EntryNav />
      <div id="scene">
        <div className="crew" aria-hidden="true">
          {(signup ? [3, 0, 1] : [6, 1, 4]).map((i) => (
            <img key={i} alt="" src={image(i, signup ? 0 : 2)} />
          ))}
          {Array.from("abcdef", (s) => (
            <svg aria-hidden="true" key={s} className={`spark ${s}`} viewBox="0 0 20 20">
              <path d="M8 0h4v5h3v3h5v4h-5v3h-3v5H8v-5H5v-3H0V8h5V5h3Z" />
            </svg>
          ))}
        </div>
        <section className="panel">
          <h1>
            {signup ? (
              <>
                Join the <span>party.</span>
              </>
            ) : (
              <>
                Welcome <span>back.</span>
              </>
            )}
          </h1>
          <p className="sub">
            {signup
              ? "Earn XP from public repositories you choose. You can skip repository setup."
              : "Use your original GitHub account. Only public repositories can earn XP."}
          </p>
          {error && <p role="alert">{error}. Your account hasn’t changed.</p>}
          <button type="button" className="cta proceed" onClick={start}>
            <Icon name="github" />
            {error ? "Try again" : signup ? "Continue with GitHub" : "Sign in with GitHub"}
          </button>
          <button
            type="button"
            className="smallAction"
            onClick={() =>
              show(
                signup ? "Private by default" : "Trouble signing in?",
                <p>
                  {signup
                    ? "GitXP needs only read access to repository metadata. Select public repositories on GitHub. Sync checks public changes and discussions in memory and saves contribution records and XP."
                    : "Use your original GitHub account, or retry an expired request in this browser."}
                </p>,
              )
            }
          >
            <Icon name={signup ? "lock" : "key"} />
            {signup ? (
              <>
                Private by default <span className="learn">Learn more</span>
              </>
            ) : (
              "Trouble signing in?"
            )}
          </button>
          {!demo && (
            <a className="demoLink" href={`/?demo=1#${signup ? "sign-up" : "sign-in"}`}>
              Explore with sample data
            </a>
          )}
        </section>
        <div className="switch">
          {signup ? "Already have an account?" : "New to GitXP?"}
          <button type="button" onClick={() => go(signup ? "sign-in" : "sign-up")}>
            {signup ? "Sign in" : "Sign up"}
            <Icon name="right" />
          </button>
        </div>
      </div>
    </main>
  );
}
