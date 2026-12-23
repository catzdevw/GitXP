import { tiers } from "@gitxp/domain";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { projects } from "./catalog";
import { demo, liveSummary, signOut, useGitHub } from "./github";
import { equipped, events, type Field, type Player, returning, summarize } from "./model";

export const zones = Array.from(
  new Set([
    "Asia/Manila",
    "UTC",
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...Intl.supportedValuesOf("timeZone"),
  ]),
);
type Settings = { night: boolean; still: boolean; lead: number; display: string };
type Session = {
  player: Player;
  signed: boolean;
  step: number;
  started: number;
  selection: Field[];
  shared: boolean;
};
const initial = (): Session => ({
  player: returning(),
  signed: false,
  step: 0,
  started: 0,
  selection: ["identity", "xp"],
  shared: false,
});
function validSession(s: Session) {
  const p = s.player;
  return (
    typeof s.signed === "boolean" &&
    [0, 1, 2, 3, 4].includes(s.step) &&
    Number.isFinite(s.started) &&
    Array.isArray(s.selection) &&
    typeof s.shared === "boolean" &&
    zones.includes(p.zone) &&
    ["returning", "new", "empty"].includes(p.kind) &&
    ["ok", "partial", "lost", "fail", "delay"].includes(p.access) &&
    Array.isArray(p.repos) &&
    p.repos.every((i) => Number.isInteger(i) && i >= 0 && i < projects.length) &&
    !!p.looks &&
    typeof p.looks === "object"
  );
}
function useStored<T>(key: string, defaultValue: T, valid: (value: T) => boolean, local = false) {
  const [value, set] = useState<T>(() => {
    try {
      if (!local && !demo) return defaultValue;
      const saved = JSON.parse((local ? localStorage : sessionStorage).getItem(key) ?? "null");
      return saved && valid(saved) ? saved : defaultValue;
    } catch {
      return defaultValue;
    }
  });
  useEffect(() => {
    try {
      if (!local && !demo) return;
      (local ? localStorage : sessionStorage).setItem(key, JSON.stringify(value));
    } catch {
      /* In-memory session if storage is blocked. */
    }
  }, [value, local, key]);
  return [value, set] as const;
}
type Sheet = { title: string; body: ReactNode; label: string; wide: boolean };
function useStore() {
  const server = useGitHub();
  const live = typeof server === "string" ? null : server;
  const [sample, setSession] = useStored("gitxp:demo:v1", initial(), validSession);
  const [prefs, setPrefs] = useStored<Settings>(
    "gitxp:preferences:v1",
    { night: false, still: false, lead: 0, display: "" },
    (p) =>
      typeof p.night === "boolean" &&
      typeof p.still === "boolean" &&
      Number.isInteger(p.lead) &&
      p.lead >= 0 &&
      p.lead < 7 &&
      (p.display === "" || zones.includes(p.display)),
    true,
  );
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [route, setRoute] = useState(location.hash.slice(1) || "home");
  const [reduced, reduce] = useState(matchMedia("(prefers-reduced-motion: reduce)").matches);
  const dialog = useRef<HTMLDialogElement>(null);
  const session: Session = demo
    ? sample
    : {
        ...initial(),
        signed: !!live,
        step: live && !live.session.onboardingRequired ? 4 : 0,
        player: {
          kind: "empty",
          zone: live?.selection.scoringZone ?? "UTC",
          looks: {},
          repos: [],
          access: "ok",
        },
      };
  const { player, signed } = session;
  const data = useMemo(
    () => (live ? liveSummary(live) : summarize(events(player))),
    [player, live],
  );
  const patch = useCallback(
    (changes: Partial<Session>) => {
      setSession((s) => ({ ...s, ...changes }));
    },
    [setSession],
  );
  const update = useCallback(
    (changes: Partial<Player>) => {
      setSession((s) => ({ ...s, player: { ...s.player, ...changes } }));
    },
    [setSession],
  );
  function prefer(changes: Partial<Settings>) {
    setPrefs((p) => ({ ...p, ...changes }));
  }
  function close() {
    dialog.current?.close();
    setSheet(null);
  }
  function show(title: string, body: ReactNode, label = "GitXP", wide = false) {
    setSheet({ title, body, label, wide });
  }
  function go(to: string) {
    close();
    location.hash = to;
  }
  function login(fresh: boolean) {
    setSession({
      ...initial(),
      signed: true,
      step: fresh ? 0 : 4,
      player: fresh ? { ...returning(), kind: "new", repos: [] } : returning(),
    });
    go(fresh ? "setup" : "dashboard");
  }
  function logout() {
    if (live) {
      signOut(live).catch(() =>
        show("Couldn’t sign out", <p>Check your connection and try again.</p>),
      );
      return;
    }
    setSession(initial());
    go("home");
  }
  useEffect(() => {
    const change = () => {
      dialog.current?.close();
      setSheet(null);
      setRoute(location.hash.slice(1) || "home");
    };
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => reduce(media.matches);
    window.addEventListener("hashchange", change);
    media.addEventListener("change", sync);
    return () => {
      window.removeEventListener("hashchange", change);
      media.removeEventListener("change", sync);
    };
  }, []);
  useEffect(() => {
    if (sheet) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    }
  }, [sheet]);
  useEffect(() => {
    document.title = `GitXP · ${route.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase())}`;
    window.scrollTo(0, 0);
    const heading = document.querySelector("main h1");
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [route]);
  const less = reduced || prefs.still;
  useEffect(() => {
    document.documentElement.dataset.less = String(less);
  }, [less]);
  return {
    session,
    live,
    server,
    player,
    signed,
    ready: signed && session.step === 4,
    data,
    look: (i: number) =>
      live ? tiers.indexOf(live.characters[i]?.equipped ?? "initiate") : equipped(player, data, i),
    prefs,
    less,
    reduced,
    route,
    dialog,
    sheet,
    show,
    close,
    go,
    login,
    logout,
    patch,
    update,
    prefer,
  };
}
const Store = createContext<ReturnType<typeof useStore> | null>(null);
export function useGame() {
  const game = useContext(Store);
  if (!game) throw Error("Missing game provider");
  return game;
}
export function Game({ children }: { children: ReactNode }) {
  const game = useStore();
  const { sheet, close, dialog } = game;
  return (
    <Store.Provider value={game}>
      {children}
      <dialog ref={dialog} id="sheet" aria-labelledby="heading" onCancel={close}>
        <button type="button" className="close" aria-label="Close" onClick={close}>
          ×
        </button>
        {sheet && (
          <div id="body">
            <span className="label">{sheet.label}</span>
            <h2 id="heading">{sheet.title}</h2>
            <div className={`dashDialog${sheet.wide ? " wide" : ""}`}>{sheet.body}</div>
          </div>
        )}
      </dialog>
    </Store.Provider>
  );
}
export function Twinkles() {
  return (
    <>
      {[1, 2, 3, 4].map((n) => (
        <i key={n} className={`twinkle tw${n}`} />
      ))}
    </>
  );
}
export function Zone({ value, onChange }: { value: string; onChange: (zone: string) => void }) {
  return (
    <select id="tz" aria-label="Time zone" value={value} onChange={(e) => onChange(e.target.value)}>
      {zones.map((z) => (
        <option key={z} value={z}>
          {z.replaceAll("_", " ")}
        </option>
      ))}
    </select>
  );
}
