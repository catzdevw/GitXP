import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const keys = [
  "DB_ADMIN_PASSWORD",
  "API_DB_PASSWORD",
  "WORKER_DB_PASSWORD",
  "AUTH_DB_PASSWORD",
  "GITXP_TOKEN_KEY",
];
const content = existsSync(".env") ? readFileSync(".env", "utf8") : "";
const missing = keys.filter((k) => !new RegExp(`^(?:export\\s+)?${k}\\s*=`, "m").test(content));
if (missing.length) {
  const suffix = missing.map((key) => `${key}=${randomBytes(32).toString("hex")}\n`).join("");
  appendFileSync(".env", (content && !content.endsWith("\n") ? "\n" : "") + suffix, {
    mode: 0o600,
  });
  console.info("Added missing local keys to .env. Existing values were preserved.");
} else console.info("Keeping the existing .env");
