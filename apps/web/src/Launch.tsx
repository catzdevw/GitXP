import { useEffect, useState } from "react";
import flame from "../../../assets/brand/logos/symbol.svg";
import { image, logo } from "./art";
import { useGame } from "./game";
import { authorize, landing } from "./github";
import { Icon } from "./Icon";
import "./styles/launch.css";

// The public bundle never accepts a destination from a link or a readiness response.
const origin = landing ? "https://gitxp-free-ylje.onrender.com" : location.origin;
type Intent = "sign-in" | "sign-up" | "github";
type Phase = "waiting" | "slow" | "offline" | "timeout";

export function Launch({ intent, cancel }: { intent: Intent; cancel?: () => void }) {
  const { go } = useGame();
  const [attempt, retry] = useState(0);
  const [phase, setPhase] = useState<Phase>("waiting");

  useEffect(() => {
    if (attempt > 0) setPhase("waiting");
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    const slow = window.setTimeout(() => setPhase("slow"), 6000);
    const limit = window.setTimeout(() => stop("timeout"), 90000);
    function stop(reason?: Phase) {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(slow);
      clearTimeout(limit);
      if (reason) setPhase(reason);
    }
    function offline() {
      stop("offline");
    }
    async function check() {
      if (!navigator.onLine) return offline();
      try {
        const response = await fetch(`${origin}/health/ready`, {
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        });
        if (
          response.ok &&
          response.headers.get("content-type")?.startsWith("application/json") &&
          (await response.json()).status === "ready" &&
          !signal.aborted
        ) {
          stop();
          // OAuth still starts on the app origin after the account screen's explicit action.
          if (intent === "github") authorize();
          else location.replace(`${origin}/#${intent}`);
          return;
        }
      } catch {
        // A sleeping host can return HTML or fail CORS until the API takes over.
      }
      if (!signal.aborted) timer = window.setTimeout(check, 3000);
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    window.addEventListener("offline", offline);
    window.addEventListener("pageshow", restore);
    check();
    return () => {
      stop();
      window.removeEventListener("offline", offline);
      window.removeEventListener("pageshow", restore);
    };
  }, [intent, attempt]);

  return (
    <PartyScreen
      phase={phase}
      cancel={cancel ?? (() => go("home"))}
      retry={() => retry((n) => n + 1)}
    />
  );
}

export function PartyScreen({
  phase,
  cancel,
  retry,
}: {
  phase?: Phase;
  cancel?: () => void;
  retry?: () => void;
}) {
  const failed = phase === "timeout" || phase === "offline";
  return (
    <main id="account" className="launch">
      <img className="launchLogo" src={logo} alt="GitXP" />
      <div id="scene">
        <div className="crew" aria-hidden="true">
          <img src={image(0)} alt="" />
          <img className="campFlame" src={flame} alt="" />
          <img src={image(1)} alt="" />
          {Array.from("abcd", (key) => (
            <i key={key} className={`spark ${key}`} />
          ))}
        </div>
        <section className="panel">
          <div role="status" aria-atomic="true">
            <h1>
              {phase === "offline" ? (
                <>
                  You’re <span>offline.</span>
                </>
              ) : failed ? (
                <>
                  Still <span>waiting?</span>
                </>
              ) : (
                <>
                  Gathering <span>your party…</span>
                </>
              )}
            </h1>
            <p className="sub">
              {phase === "offline"
                ? "Check your connection and try again."
                : failed
                  ? "GitXP is taking longer than usual to start. Please try again."
                  : phase === "slow"
                    ? "GitXP is waking up. This can take about a minute. We’ll continue automatically."
                    : phase
                      ? "Getting ready for GitHub sign-in."
                      : "Checking your GitXP session."}
            </p>
          </div>
          {failed ? (
            <button type="button" className="cta proceed" onClick={retry}>
              <Icon name="sync" /> Try again
            </button>
          ) : (
            <div className="campTrack" aria-hidden="true">
              <i />
            </div>
          )}
          {cancel && (
            <button type="button" className="smallAction" onClick={cancel}>
              <Icon name="left" /> Go back
            </button>
          )}
        </section>
      </div>
    </main>
  );
}
