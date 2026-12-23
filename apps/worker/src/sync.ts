import type { queue } from "@gitxp/database";
import { Failure, open, type Tokens } from "@gitxp/github";
import { bounded, Collector } from "./collect.js";

export async function syncNext(
  db: ReturnType<typeof queue>,
  worker: string,
  send: typeof fetch = fetch,
  onPoll?: () => void,
) {
  const task = await db.claim(worker);
  onPoll?.();
  if (!task) return false;
  let client: Collector | undefined;
  try {
    const key = process.env.GITXP_TOKEN_KEY;
    if (!key) throw new Failure(503, "worker_config");
    const creds = open<Tokens>(Buffer.from(key, "hex"), `github:${task.github}`, task.sealed);
    client = new Collector(
      creds.access,
      task,
      bounded(send, () => db.guard(task)),
    );
    const rows = await client.collect();
    await db.finish(task, rows);
  } catch (error) {
    const reason = error instanceof Failure ? error.code : "sync_failed";
    const delay =
      error instanceof Failure && error.retrySeconds
        ? error.retrySeconds
        : reason === "github_unavailable"
          ? 15 * 2 ** (task.attempts - 1)
          : 0;
    await db.fail(task, reason, delay, client?.gap);
    console.warn("Sync paused", reason);
  }
  return true;
}
