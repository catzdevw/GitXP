import { tmpdir } from "node:os";
import { join } from "node:path";
export const heartbeat = join(tmpdir(), "gitxp-worker-heartbeat");
