import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const keys = ["DB_ADMIN_PASSWORD", "API_DB_PASSWORD", "WORKER_DB_PASSWORD"];
const content = keys.map((key) => `${key}=${randomBytes(32).toString("hex")}\n`).join("");
try {
  writeFileSync(".env", content, { mode: 0o600, flag: "wx" });
  console.info("Local database credentials generated in .env");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.info("Keeping the existing .env");
}
