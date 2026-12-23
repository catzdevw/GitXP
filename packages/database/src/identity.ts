import pg from "pg";

// The authentication login only inherits gxp_auth, never the API or worker roles.
export function connectIdentity() {
  return transactions("auth");
}
export function connectWorker() {
  return transactions("worker");
}
function transactions(role: "auth" | "worker") {
  const password = role === "auth" ? process.env.AUTH_DB_PASSWORD : process.env.WORKER_DB_PASSWORD;
  if (!password) throw Error("Missing service database password");
  const pool = new pg.Pool({
    host: process.env.DB_HOST ?? "127.0.0.1",
    database: process.env.DB_NAME ?? "gitxp",
    port: Number(process.env.DB_PORT ?? 5432),
    user: `gitxp_${role}`,
    password,
    max: 5,
    connectionTimeoutMillis: 3000,
    statement_timeout: role === "auth" ? 5000 : 15000,
    idle_in_transaction_session_timeout: 15000,
    application_name: `gitxp-${role}`,
  });
  pool.on("error", () => console.error("Service database connection interrupted"));
  async function transaction<T>(
    fn: (client: pg.PoolClient) => Promise<T>,
    session?: string,
  ): Promise<T> {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL search_path=pg_catalog,gitxp,pg_temp");
      if (session) await client.query("SELECT set_config('gitxp.session',$1,true)", [session]);
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      client.release(discard);
    }
  }
  return { transaction, close: () => pool.end() };
}
