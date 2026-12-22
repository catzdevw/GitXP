#!/usr/bin/env bash
# Local Compose and isolated CI only. db/bootstrap.sql runs once on volume creation.
set -euo pipefail
: "${PGDATABASE:?}" "${API_DB_PASSWORD:?}" "${WORKER_DB_PASSWORD:?}"
psql -X -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
\getenv api_password API_DB_PASSWORD
\getenv worker_password WORKER_DB_PASSWORD
SELECT format('GRANT CREATE, TEMPORARY ON DATABASE %I TO gxp_owner',current_database()) \gexec
SELECT 'CREATE ROLE gitxp_api LOGIN' WHERE NOT EXISTS (
 SELECT FROM pg_roles WHERE rolname='gitxp_api') \gexec
SELECT 'CREATE ROLE gitxp_worker LOGIN' WHERE NOT EXISTS (
 SELECT FROM pg_roles WHERE rolname='gitxp_worker') \gexec
ALTER ROLE gitxp_api PASSWORD :'api_password';
ALTER ROLE gitxp_worker PASSWORD :'worker_password';
GRANT gxp_api TO gitxp_api;
GRANT gxp_worker TO gitxp_worker;
COMMIT;
SQL
bash db/migrate.sh
