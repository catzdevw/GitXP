import { useEffect, useState } from "react";
import { useGame } from "./game";
import { Icon } from "./Icon";
export const states = {
  ok: "Connected",
  partial: "Partial sync",
  delay: "Sync delayed",
  lost: "Reconnect GitHub",
  fail: "Sync failed",
};
export function SyncButton() {
  const { player, update, show, go, close } = useGame();
  const [busy, set] = useState(false);
  const [done, finish] = useState(false);
  const { access } = player;
  useEffect(() => {
    if (!busy) return;
    const id = setTimeout(() => {
      update({ access: "ok" });
      set(false);
      finish(true);
    }, 1000);
    return () => clearTimeout(id);
  }, [busy, update]);
  function sync() {
    if (access === "lost")
      show(
        "Reconnect GitHub?",
        <>
          <p>Confirm the same sample account to restore access. Your share card stays private.</p>
          <button
            type="button"
            className="cta"
            onClick={() => {
              close();
              set(true);
            }}
          >
            Simulate reconnection
          </button>
        </>,
        "Sample account",
      );
    else set(true);
  }
  return (
    <div className="statusArea">
      <button
        type="button"
        className={`statusLink ${access === "ok" ? "" : "warn"}`}
        aria-live="polite"
        onClick={() => go("connection")}
      >
        {busy
          ? "Checking repositories"
          : access === "ok"
            ? done
              ? "Synced just now"
              : "Synced 5 min ago"
            : states[access]}
      </button>
      <button
        type="button"
        className={`cta ${busy ? "working" : ""}`}
        disabled={busy}
        onClick={sync}
      >
        <Icon name="sync" />
        {busy
          ? "Syncing…"
          : access === "lost"
            ? "Reconnect"
            : access === "ok"
              ? "Sync now"
              : "Retry sync"}
      </button>
    </div>
  );
}
