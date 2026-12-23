#!/usr/bin/env bash
# Run only from the project root in a disposable postgres:17-bookworm client.
set -euo pipefail
case "${1:-}" in init|migrate) ;; *) echo "Choose init or migrate" >&2; exit 2;; esac
export PGDATABASE=gitxp_free PGPORT=5432 PGCONNECT_TIMEOUT=20 PGSSLMODE=verify-full
export PGSSLROOTCERT="${PGSSLROOTCERT:-system}"
read -rp 'Direct Neon hostname (ep-…neon.tech): ' PGHOST
if [[ ! $PGHOST =~ ^ep-[a-z0-9-]+(\.[a-z0-9-]+)+\.neon\.tech$ || ${PGHOST%%.*} == *-pooler ]]; then
  echo 'Expected a direct Neon hostname without a port or credentials.' >&2
  exit 2
fi
export PGHOST
secret() {
  read -rsp "$1: " "$1"
  echo
  [[ -n ${!1} ]] || exit 2
  export "$1"
}
if [[ $1 == init ]]; then
  read -rp 'Neon database owner role: ' PGUSER
  export PGUSER
  secret PGPASSWORD
  for key in API_DB_PASSWORD AUTH_DB_PASSWORD WORKER_DB_PASSWORD MIGRATION_DB_PASSWORD; do
    secret "$key"
  done
  psql -X -w -v ON_ERROR_STOP=1 -f ops/render/bootstrap.sql
  unset API_DB_PASSWORD AUTH_DB_PASSWORD WORKER_DB_PASSWORD
else
  secret MIGRATION_DB_PASSWORD
fi
export PGUSER=gitxp_migrate PGPASSWORD="$MIGRATION_DB_PASSWORD"
unset MIGRATION_DB_PASSWORD
bash db/migrate.sh
echo 'GitXP free database migrations complete.'
