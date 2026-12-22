import { type Character, levelProgress } from "@gitxp/domain";
import { useEffect, useState } from "react";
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
type Snapshot = {
  characters: Character[];
  player: { xp: number };
  currentStreak: number;
  bestStreak: number;
  allocation: { general: number };
};
export type Live = {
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
async function load(signal: AbortSignal): Promise<Live | null> {
  const session = await api<Session>("session", { signal }).catch((e) => {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  });
  if (!session) return null;
  const [selection, overview] = await Promise.all([
    api<Selection>("me/sources", { signal }),
    api<{ settled: Snapshot | null }>("me/overview", { signal }),
  ]);
  const characters = parseRoster(
    overview.settled?.characters ?? (await api("me/characters", { signal })),
  );
  if (!session.handle || !session.csrfToken || !Array.isArray(selection.repoIds))
    throw Error("Invalid session");
  const check = await api<Session>("session", { signal });
  if (check.csrfToken !== session.csrfToken) throw Error("Changed session");
  return { session, selection, characters, snapshot: overview.settled };
}
export function useGitHub() {
  const [live, set] = useState<Live | null | "loading" | "failed">(demo ? null : "loading");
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
  return live;
}
export function liveSummary({ characters, snapshot }: Live) {
  const d = summarize([]);
  const total = snapshot?.player.xp ?? 0;
  return {
    ...d,
    total,
    progress: levelProgress(total),
    points: [...characters.map((c) => c.progress.xp), snapshot?.allocation.general ?? 0],
    streak: snapshot?.currentStreak ?? 0,
    best: snapshot?.bestStreak ?? 0,
  };
}
