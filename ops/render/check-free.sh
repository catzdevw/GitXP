#!/usr/bin/env bash
# A private Docker network stands in for Neon. No client traffic leaves this network.
set -euo pipefail
dir=$(mktemp -d)
net=$(docker network create --internal "gitxp-free-$RANDOM-$$")
cleanup() {
  if [[ -n ${app:-} ]]; then docker rm -f "$app" >/dev/null || true; fi
  if [[ -n ${pg:-} ]]; then docker rm -f "$pg" >/dev/null || true; fi
  docker network rm "$net" >/dev/null
  rm -rf "$dir"
}
trap cleanup EXIT
export DB_HOST=ep-ci-test.local.neon.tech
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=$DB_HOST" \
  -addext "subjectAltName=DNS:$DB_HOST" -keyout "$dir/key" -out "$dir/root.crt" 2>/dev/null
for key in POSTGRES_PASSWORD API_DB_PASSWORD AUTH_DB_PASSWORD WORKER_DB_PASSWORD \
  MIGRATION_DB_PASSWORD GITHUB_CLIENT_SECRET GITXP_TOKEN_KEY; do
  export "$key=$(openssl rand -hex 32)"
done
pg=$(docker run -d --network "$net" --network-alias "$DB_HOST" -e POSTGRES_PASSWORD \
  -v "$dir:/tls:ro" postgres:17-bookworm bash -ec '
    install -m 600 -o postgres /tls/key /tmp/server.key
    install -m 644 /tls/root.crt /tmp/server.crt
    exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key
  ')
for _ in {1..40}; do
  if docker exec "$pg" pg_isready -U postgres -h 127.0.0.1 -q; then break; fi
  sleep 1
done
docker exec -i "$pg" psql -X -v ON_ERROR_STOP=1 -U postgres <<'SQL'
\getenv owner_password POSTGRES_PASSWORD
CREATE ROLE neon_owner LOGIN CREATEROLE PASSWORD :'owner_password';
CREATE DATABASE gitxp_free OWNER neon_owner;
SQL
client() {
  docker run --rm -i --network "$net" -v "$PWD/db:/src/db:ro" \
    -v "$PWD/ops/render:/src/ops/render:ro" -v "$dir/root.crt:/ca.crt:ro" \
    -e PGSSLROOTCERT=/ca.crt -w /src postgres:17-bookworm bash ops/render/neon.sh "$1"
}
printf '%s\n' "$DB_HOST" neon_owner "$POSTGRES_PASSWORD" "$API_DB_PASSWORD" \
  "$AUTH_DB_PASSWORD" "$WORKER_DB_PASSWORD" "$MIGRATION_DB_PASSWORD" | client init
printf '%s\n' "$DB_HOST" "$MIGRATION_DB_PASSWORD" | client migrate

# Restore only the isolated fixture into a new database on the disposable cluster.
docker exec "$pg" bash -ec '
  set -o pipefail
  createdb -U postgres gitxp_rehearsal
  pg_dump -U postgres -Fc -n gitxp gitxp_free |
    pg_restore -U postgres --exit-on-error -d gitxp_rehearsal
  for db in gitxp_free gitxp_rehearsal; do
    psql -XAt -U postgres -d "$db" -v ON_ERROR_STOP=1 \
      -c "SELECT version,checksum FROM gitxp.schema_migration ORDER BY version" > "/tmp/$db.ledger"
  done
  test -s /tmp/gitxp_free.ledger
  test "$(cat /tmp/gitxp_free.ledger)" = "$(cat /tmp/gitxp_rehearsal.ledger)"
'
echo "Disposable database restore and migration ledger verified."

app=$(docker run -d --network "$net" -v "$dir/root.crt:/ca.crt:ro" -e NODE_EXTRA_CA_CERTS=/ca.crt \
  -e DB_HOST -e DB_TLS=verify-full -e DB_NAME=gitxp_free -e GITXP_ENV=free \
  -e RENDER_GIT_COMMIT="$GITHUB_SHA" -e RENDER_EXTERNAL_URL=https://gitxp-ci.example \
  -e API_DB_PASSWORD -e AUTH_DB_PASSWORD -e WORKER_DB_PASSWORD -e GITXP_TOKEN_KEY \
  -e GITHUB_APP_SLUG=test -e GITHUB_CLIENT_ID=test -e GITHUB_CLIENT_SECRET \
  -e PORT=10000 gitxp-local:foundation node scripts/free.mjs)
for _ in {1..25}; do
  if docker exec "$app" node --input-type=module -e '
    for (const path of ["/", "/health/ready", "/health/worker"]) {
      const res = await fetch("http://127.0.0.1:10000" + path);
      if (!res.ok || (path !== "/" && (await res.json()).revision !== process.env.RENDER_GIT_COMMIT))
        process.exit(1);
      if (res.headers.has("access-control-allow-credentials") ||
          res.headers.get("access-control-allow-origin") !== (path === "/health/ready" ? "*" : null))
        process.exit(1);
    }
    const session = await fetch("http://127.0.0.1:10000/api/v1/session", {
      headers: { Origin: "https://example.org" }
    });
    if (session.status !== 401 || session.headers.has("access-control-allow-origin")) process.exit(1);
    ' 2>/dev/null; then
    echo 'Free service and both database-backed health checks passed over verified TLS.'
    exit 0
  fi
  sleep 1
done
docker logs --tail 30 "$app"
exit 1
