import { rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { connect } from "@gitxp/database";
import { heartbeat } from "./heartbeat.js";

// Private worker foundation. Leave jobs unclaimed until a verifier is installed.
const db = connect("worker");
const stop = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => stop.abort());
let healthy = false;
try {
  while (!stop.signal.aborted) {
    try {
      await db.ready();
      await writeFile(heartbeat, String(Date.now()), { mode: 0o600 });
      if (!healthy) console.info("Worker ready. Queue processing disabled.");
      healthy = true;
    } catch {
      healthy = false;
      console.error("Worker readiness failed");
      await rm(heartbeat, { force: true });
    }
    await sleep(10000, undefined, { signal: stop.signal }).catch((error) => {
      if (!stop.signal.aborted) throw error;
    });
  }
} finally {
  await db.close();
  await rm(heartbeat, { force: true });
}
