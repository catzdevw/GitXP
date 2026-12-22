#!/usr/bin/env bash
# CI rehearsal under a non-superuser database owner in a separate disposable cluster.
set -euo pipefail
export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
export API_DB_PASSWORD="$(openssl rand -hex 32)"
export AUTH_DB_PASSWORD="$(openssl rand -hex 32)"
export WORKER_DB_PASSWORD="$(openssl rand -hex 32)"
export MIGRATION_DB_PASSWORD="$(openssl rand -hex 32)"
cid=$(docker run -d --rm --network none -e POSTGRES_PASSWORD -e API_DB_PASSWORD \
  -e AUTH_DB_PASSWORD -e WORKER_DB_PASSWORD -e MIGRATION_DB_PASSWORD \
  -v "$PWD/db:/workspace/db:ro" -v "$PWD/ops/render:/workspace/ops:ro" \
  -w /workspace postgres:17-bookworm)
trap 'docker rm -f "$cid" >/dev/null' EXIT
for _ in {1..45}; do
  if docker exec "$cid" pg_isready -q -U postgres -h 127.0.0.1; then break; fi
  sleep 1
done
docker exec -i "$cid" bash -eu <<'REHEARSE'
psql -X -U postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE ROLE render_owner LOGIN CREATEROLE;
CREATE DATABASE gitxp_staging OWNER render_owner;
SQL
export PGDATABASE=gitxp_staging
psql -X -U render_owner -f ops/bootstrap.sql
export PGUSER=gitxp_migrate PGHOST=127.0.0.1 PGPASSWORD="$MIGRATION_DB_PASSWORD"
bash db/migrate.sh
bash db/migrate.sh
for role in api auth worker; do
  key="${role^^}_DB_PASSWORD"
  test "$(PGPASSWORD="${!key}" psql -XAt -U "gitxp_$role" -c "SELECT pg_has_role(current_user,'gxp_$role','MEMBER') AND NOT pg_has_role(current_user,'gxp_owner','MEMBER')")" = t
done
REHEARSE
