import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "./style.css";
import { type Character, type ClassId, skills, type Tier, tiers } from "@gitxp/domain";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import icon from "../../../assets/brand/icons/favicon.svg";
import logo from "../../../assets/brand/logos/horizontal-on-dark.svg";
import manifest from "../../../assets/characters/manifest.json";

const art = import.meta.glob<string>("../../../assets/characters/*/*.svg", {
  query: "?url",
  import: "default",
  eager: true,
});
const descriptions: Record<ClassId, string> = {
  "frontend-mage":
    "Cast spells with components, styles and illustrations. Each interface you ship helps your mage grow.",
  "backend-knight":
    "Forge the services behind every quest. Build APIs, handlers and server logic to train your knight.",
  "database-golem":
    "Shape the stone beneath your world. Queries, schemas and migrations strengthen your golem.",
  "devops-ranger":
    "Scout the path from commit to release. Train your ranger with pipelines, infrastructure and deployments.",
  "testing-alchemist":
    "Discover faults before they escape the lab. Test suites and end-to-end checks fuel your alchemist.",
  "security-sentinel":
    "Guard the gates to your projects. Strengthen authentication and permissions to train your sentinel.",
  "documentation-bard":
    "Turn complex ideas into stories other developers can follow. Guides and documentation train your bard.",
};
function title(word: string) {
  return word[0]?.toUpperCase() + word.slice(1);
}
function name(id: ClassId) {
  return id
    .split("-")
    .map((part) => (part === "devops" ? "DevOps" : title(part)))
    .join(" ");
}
function portrait(id: ClassId, tier: Tier) {
  return art[`../../../assets/characters/${id}/${tier}.svg`];
}
const favicon = document.createElement("link");
favicon.rel = "icon";
favicon.href = icon;
document.head.append(favicon);

function App() {
  const [picked, pick] = useState<ClassId>("frontend-mage");
  const [preview, setPreview] = useState<Tier | null>(null);
  const [roster, setRoster] = useState<Character[]>([]);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = roster.find((c) => c.classId === picked);
  const tier = preview ?? selected?.equipped ?? "initiate";
  const slot = skills.findIndex(([, id]) => id === picked);
  useEffect(() => {
    const ac = new AbortController();
    async function load() {
      if (attempt > 0) fail(false);
      try {
        const res = await fetch("/api/v1/me/characters", {
          signal: ac.signal,
          cache: "no-store",
          credentials: "same-origin",
        });
        if (res.status === 401) {
          setRoster([]);
          return;
        }
        if (!res.ok) throw new Error("Unavailable");
        const data: Character[] = await res.json();
        if (!Array.isArray(data) || data.length !== skills.length)
          throw new Error("Invalid roster");
        setRoster(data);
      } catch {
        if (!ac.signal.aborted) fail(true);
      }
    }
    void load();
    return () => ac.abort();
  }, [attempt]);
  function choose(id: ClassId) {
    pick(id);
    setPreview(null);
  }
  function move(offset: number) {
    const option = skills[(slot + offset + skills.length) % skills.length];
    if (option) choose(option[1]);
  }
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <img src={logo} alt="GitXP" width="144" height="45" />
          <button
            className="help flex items-center gap-2"
            type="button"
            onClick={() => dialog.current?.showModal()}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20" />
            </svg>
            How XP works
          </button>
        </div>
      </header>
      <main>
        <section className="world" aria-label="Character preview">
          <div className="wrap hero">
            <div className="copy">
              <div className="eyebrow flex items-center gap-3">
                <span className="spark" />
                Character guide <span className="rule" /> 0{slot + 1} / 07
              </div>
              <div aria-live="polite">
                <h1>{name(picked)}</h1>
                <p className="description">{descriptions[picked]}</p>
                {selected && (
                  <p className="progress">
                    Level {selected.progress.level} · {selected.progress.xp} XP ·{" "}
                    {title(selected.equipped)} equipped
                  </p>
                )}
              </div>
              <fieldset>
                <legend>Evolution preview</legend>
                <div className="stages grid grid-cols-4 gap-2">
                  {tiers.map((t) => {
                    const level = manifest.characters.find(
                      (c) => c.id === picked && c.tier === t,
                    )?.level;
                    return (
                      <button
                        type="button"
                        key={t}
                        aria-pressed={tier === t}
                        onClick={() => setPreview(t)}
                      >
                        <span>Level {level}</span>
                        {title(t)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
            <div className="scene">
              <div className="aura" />
              <img
                key={picked + tier}
                src={portrait(picked, tier)}
                alt={`${name(picked)} · ${title(tier)}`}
                width="360"
                height="360"
              />
              {selected && !selected.unlocked.includes(tier) && (
                <span className="locked">Locked preview</span>
              )}
            </div>
          </div>
        </section>
        <section className="wrap classes" aria-label="Character classes">
          <div className="flex items-center justify-between">
            <h2>{roster.length ? "Your characters" : "Explore the classes"}</h2>
            <div className="flex gap-2">
              {[-1, 1].map((n) => (
                <button
                  key={n}
                  className="arrow"
                  type="button"
                  aria-label={n < 0 ? "Previous class" : "Next class"}
                  onClick={() => move(n)}
                >
                  <svg
                    viewBox="0 0 20 20"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d={n < 0 ? "M13 4l-6 6 6 6" : "M7 4l6 6-6 6"} />
                  </svg>
                </button>
              ))}
            </div>
          </div>
          {failed && (
            <p role="status">
              Saved progress is unavailable. You can still preview every form.{" "}
              <button type="button" className="underline" onClick={() => retry(attempt + 1)}>
                Retry
              </button>
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mt-5">
            {skills.map(([, id]) => (
              <button
                className="card"
                type="button"
                aria-pressed={picked === id}
                key={id}
                onClick={() => choose(id)}
              >
                <img
                  loading="lazy"
                  alt=""
                  width="110"
                  height="110"
                  src={portrait(id, roster.find((c) => c.classId === id)?.equipped ?? "initiate")}
                />
                {name(id)}
              </button>
            ))}
          </div>
        </section>
      </main>
      <dialog ref={dialog} aria-labelledby="guide">
        <h2 id="guide">How XP works</h2>
        <p>
          GitXP rewards verified GitHub work once per scoring day across all selected repositories.
        </p>
        <dl>
          {[
            ["Ship a change", 20],
            ["Get independent review on it", 10],
            ["Review another merged change", 10],
            ["Report a confirmed issue", 5],
          ].map(([label, xp]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt>{label}</dt>
              <dd>+{xp} XP</dd>
            </div>
          ))}
        </dl>
        <p>
          Earn up to 45 XP a day. For example, a 20 XP change to a component and its guide gives 10
          XP each to Frontend and Documentation.
        </p>
        <p>
          Each character evolves at skill levels 10, 25 and 50. Previewing a form never changes your
          equipment.
        </p>
        <button type="button" onClick={() => dialog.current?.close()}>
          Back to characters
        </button>
      </dialog>
    </>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
