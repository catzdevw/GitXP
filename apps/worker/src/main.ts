import { randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { connect, queue } from "@gitxp/database";
import { heartbeat } from "./heartbeat.js";
import { syncNext } from "./sync.js";

const jobs = queue(),
  worker = randomUUID();
const db = connect("worker");
const stop = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => stop.abort());
let healthy = false;
const work = async () => {
  while (!stop.signal.aborted) {
    try {
      if (
        await syncNext(jobs, worker, (url, init) =>
          fetch(url, {
            ...init,
            signal: AbortSignal.any([stop.signal, ...(init?.signal ? [init.signal] : [])]),
          }),
        )
      )
        continue;
    } catch {
      console.error("Queue unavailable");
    }
    await sleep(1500);
  }
};
const running = work();
try {
  while (!stop.signal.aborted) {
    try {
      await db.ready();
      await writeFile(heartbeat, String(Date.now()), { mode: 0o600 });
      if (!healthy) console.info("Worker ready. Listening for contribution syncs.");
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
  stop.abort();
  await running;
  await jobs.close();
  await db.close();
  await rm(heartbeat, { force: true });
}
