import { readFile } from "node:fs/promises";
import { heartbeat } from "./heartbeat.js";

const age = Date.now() - Number(await readFile(heartbeat, "utf8"));
process.exitCode = age >= 0 && age < 30000 ? 0 : 1;
