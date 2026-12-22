#!/usr/bin/env bash
# Use libpq PG* settings. One transaction includes the version ledger and all pending DDL.
set -euo pipefail
cd "$(dirname "$0")"
export LC_ALL=C
: "${PGDATABASE:?Set PGDATABASE to the target database}"
files=(migrations/[0-9][0-9][0-9]_*.sql)
plan=$(mktemp)
trap 'rm -f "$plan"' EXIT
cat > "$plan" <<'SQL'
BEGIN;
SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(807309, 9);
SET LOCAL ROLE gxp_owner;
CREATE SCHEMA IF NOT EXISTS gitxp AUTHORIZATION gxp_owner;
SET LOCAL search_path = gitxp, pg_catalog, pg_temp;
REVOKE ALL ON SCHEMA gitxp FROM PUBLIC;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
CREATE TABLE IF NOT EXISTS schema_migration (
  version integer PRIMARY KEY, file_name text NOT NULL, checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TEMP TABLE wanted(version integer PRIMARY KEY, file_name text, checksum text) ON COMMIT DROP;
SQL
n=0
for f in "${files[@]}"; do
  ((n+=1))
  [[ $f =~ ^migrations/([0-9]{3})_[a-z_]+\.sql$ && ${BASH_REMATCH[1]} == "$(printf '%03d' "$n")" ]] || exit 2
  hash=$(sha256sum "$f" | cut -d' ' -f1)
  echo "INSERT INTO wanted VALUES ($n,'$f','$hash');" >> "$plan"
done
cat >> "$plan" <<'SQL'
DO $$
BEGIN
 IF EXISTS (SELECT version,file_name,checksum FROM schema_migration EXCEPT SELECT * FROM wanted)
    OR (SELECT count(*) <> coalesce(max(version),0) FROM schema_migration)
 THEN RAISE EXCEPTION 'unknown, missing or changed migration'; END IF;
END $$;
SQL
n=0
for f in "${files[@]}"; do
  ((n+=1))
  echo "SELECT NOT EXISTS (SELECT FROM schema_migration WHERE version=$n) AS pending \gset" >> "$plan"
  echo '\if :pending' >> "$plan"
  cat "$f" >> "$plan"
  echo "INSERT INTO schema_migration(version,file_name,checksum) SELECT * FROM wanted WHERE version=$n;" >> "$plan"
  echo '\endif' >> "$plan"
done
echo "COMMIT;" >> "$plan"
psql -X -v ON_ERROR_STOP=1 -f "$plan"
