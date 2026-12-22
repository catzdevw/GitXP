import { type Character, levelProgress, skills } from "@gitxp/domain";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseRoster, summarize } from "./model";

export const demo = new URLSearchParams(location.search).get("demo") === "1";
type Session = {
  handle: string;
  csrfToken: string;
  authenticatedAt: string;
  expiresAt: string;
  onboardingRequired: boolean;
};
export type Selection = {
  repoIds: string[];
  revision: string;
  scoringZone: string | null;
  historyFloor: string | null;
};
export type Repository = {
  repoId: string;
  installationId: string;
  name: string;
  visibility: string;
  selected: boolean;
};
type Catalog = {
  items: Repository[];
  access: string;
  installationUrl: string;
  nextCursor: string | null;
};
export type Sync = {
  coverage?: { gaps: { source: string; fromDate: string; toDate: string }[] };
  id: string;
  phase: string;
  blocker: string | null;
  nextAction: string;
  pollAfterSeconds: number | null;
  lastSuccessAt: string | null;
};
type Snapshot = {
  throughDate: string;
  rewards: Record<string, string>;
  stats: {
    shipDays: number;
    testDays: number;
    activeDays: number;
    held: number;
    excluded: number;
  } | null;
  characters: Character[];
  player: { xp: number };
  currentStreak: number;
  bestStreak: number;
  allocation: { general: number };
};
export type Live = Data & { sync: () => Promise<void>; syncError: string; busy: boolean };
type Data = {
  lastSync: Sync | null;
  today: { day: string; lanes: { lane: string; allocation: number[] }[] } | null;
  session: Session;
  selection: Selection;
  characters: Character[];
  snapshot: Snapshot | null;
};
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}
export function authorize(reauth = false) {
  location.assign(`/api/v1/auth/github/start${reauth ? "?intent=reauthenticate" : ""}`);
}
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/v1/${path}`, {
    ...init,
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && path !== "session") endSession("expired");
    throw new ApiError(response.status, data.code ?? "unavailable");
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export function write<T>(live: Live, path: string, body?: unknown, key?: string) {
  return api<T>(path, {
    method: key ? "PUT" : "POST",
    headers: {
      "X-CSRF-Token": live.session.csrfToken,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
export async function sources(signal: AbortSignal) {
  const page = await api<Catalog>("sources?limit=100", { signal });
  let cursor = page.nextCursor;
  while (cursor) {
    const next = await api<Catalog>(`sources?limit=100&cursor=${encodeURIComponent(cursor)}`, {
      signal,
    });
    page.items.push(...next.items);
    cursor = next.nextCursor;
  }
  return page;
}
function endSession(path: string) {
  location.replace(`/#${path}`);
  location.reload();
}
export async function signOut(live: Live, disconnect = false) {
  await write(
    live,
    disconnect ? "me/disconnect" : "session/logout",
    disconnect ? { confirm: "DISCONNECT" } : undefined,
  );
  endSession("home");
}
async function load(signal: AbortSignal): Promise<Data | null> {
  const session = await api<Session>("session", { signal }).catch((e) => {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  });
  if (!session) return null;
  const [selection, overview] = await Promise.all([
    api<Selection>("me/sources", { signal }),
    api<{ settled: Snapshot | null; lastSync: Sync | null; today: Data["today"] }>("me/overview", {
      signal,
    }),
  ]);
  const characters = parseRoster(
    overview.settled?.characters ?? (await api("me/characters", { signal })),
  );
  if (!session.handle || !session.csrfToken || !Array.isArray(selection.repoIds))
    throw Error("Invalid session");
  const check = await api<Session>("session", { signal });
  if (check.csrfToken !== session.csrfToken) throw Error("Changed session");
  return {
    session,
    selection,
    characters,
    snapshot: overview.settled,
    lastSync: overview.lastSync,
    today: overview.today,
  };
}
export function useGitHub() {
  const [live, set] = useState<Data | null | "loading" | "failed">(demo ? null : "loading");
  useEffect(() => {
    if (demo) return;
    const ac = new AbortController();
    load(ac.signal)
      .then((result) => {
        if (!ac.signal.aborted) set(result);
      })
      .catch(() => {
        if (!ac.signal.aborted) set("failed");
      });
    return () => ac.abort();
  }, []);
  useEffect(() => {
    if (!live || typeof live === "string") return;
    const timer = setTimeout(
      () => endSession("expired"),
      Math.max(0, Date.parse(live.session.expiresAt) - Date.now()),
    );
    const check = async () => {
      if (document.hidden) return;
      try {
        const s = await api<Session>("session");
        if (s.csrfToken !== live.session.csrfToken) location.reload();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) endSession("expired");
      }
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [live]);
  const status = live && typeof live !== "string" ? live.lastSync : null;
  const [syncError, report] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!status?.pollAfterSeconds) return;
    const ac = new AbortController();
    let timer: number;
    const schedule = (seconds: number) => {
      timer = window.setTimeout(poll, seconds * 1000 + Math.random() * 300);
    };
    async function poll() {
      if (document.hidden) {
        schedule(3);
        return;
      }
      try {
        const next = await api<Sync>(`syncs/${status?.id}`, { signal: ac.signal });
        if (!next.pollAfterSeconds) {
          const fresh = await load(ac.signal);
          if (!ac.signal.aborted) {
            report("");
            set(fresh);
          }
        } else if (!ac.signal.aborted) {
          report("");
          set((prev) => (prev && typeof prev !== "string" ? { ...prev, lastSync: next } : prev));
        }
      } catch {
        if (!ac.signal.aborted) {
          report("Reconnecting to the sync…");
          schedule(10);
        }
      }
    }
    schedule(status.pollAfterSeconds);
    return () => {
      ac.abort();
      clearTimeout(timer);
    };
  }, [status]);
  // Only refresh on a return visit after the player has explicitly synced this selection.
  const refreshed = useRef(false);
  const data = live && typeof live !== "string" ? live : null;
  const start = useCallback(async (live: Data) => {
    setBusy(true);
    report("");
    try {
      const next = await api<Sync>("syncs", {
        method: "POST",
        headers: { "X-CSRF-Token": live.session.csrfToken, "Idempotency-Key": crypto.randomUUID() },
      });
      set({ ...live, lastSync: next });
    } catch (e) {
      report(
        e instanceof ApiError && e.status === 429
          ? "Wait a minute before trying again."
          : e instanceof ApiError && e.code === "reauthorization_required"
            ? "Reconnect GitHub in settings to continue."
            : "Couldn’t start a sync. Check repository access and try again.",
      );
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    if (
      !data ||
      refreshed.current ||
      data.lastSync?.phase !== "complete" ||
      !data.selection.repoIds.length ||
      data.today
    )
      return;
    refreshed.current = true;
    void start(data);
  }, [data, start]);
  if (!live || typeof live === "string") return live;
  return { ...live, sync: () => start(live), syncError, busy };
}

export function liveSummary({ characters, snapshot }: Live) {
  const d = summarize([]);
  const total = snapshot?.player.xp ?? 0;
  const ids = [
    "first-blood",
    "code-warrior",
    "bug-slayer",
    "open-source-hero",
    "night-owl",
    "consistency-master",
    "quality-guardian",
    "architect",
    ...skills.map(([, id]) => id),
  ];
  const badges = d.badges
    .map((b) => {
      const date = snapshot?.rewards[ids[b.id] ?? ""];
      const stats = snapshot?.stats;
      const value =
        b.id === 1
          ? stats?.shipDays
          : b.id === 5
            ? stats?.activeDays
            : b.id === 6
              ? stats?.testDays
              : b.id === 7
                ? Math.max(...characters.map((c) => c.progress.level))
                : characters[b.id - 8]?.progress.level;
      return {
        ...b,
        earnedOn: date ?? null,
        day: date ? -Date.parse(date) / 86400000 : null,
        value: date ? b.target : Math.min(b.target, value ?? 0),
      };
    })
    .sort((a, b) => (a.day ?? Infinity) - (b.day ?? Infinity));
  return {
    ...d,
    badges,
    earned: badges.filter((b) => b.day !== null),
    total,
    progress: levelProgress(total),
    points: [...characters.map((c) => c.progress.xp), snapshot?.allocation.general ?? 0],
    streak: snapshot?.currentStreak ?? 0,
    best: snapshot?.bestStreak ?? 0,
  };
}
