#!/usr/bin/env bash
# Two independent claimants contend for one synthetic global repair job.
# Only in a disposable, freshly migrated test database with an administrator.
set -euo pipefail
: "${PGDATABASE:?Set PGDATABASE to a test database}"
q() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
key=$(q -c 'SELECT gen_random_uuid()')
dir=$(mktemp -d)
cleanup() {
  q -c "DELETE FROM gitxp.job WHERE dedupe_key='$key' AND kind='repair' AND player_id IS NULL;"
  rm -rf "$dir"
}
trap cleanup EXIT
q -c "INSERT INTO gitxp.job(kind,dedupe_key) VALUES('repair','$key')"
claim() {
  q <<SQL
BEGIN;
SET LOCAL ROLE gxp_worker;
WITH candidate AS (
 SELECT job_id FROM gitxp.job WHERE state='ready' AND due_at<=now() AND dedupe_key='$key'
 ORDER BY priority,due_at,job_id LIMIT 1 FOR UPDATE SKIP LOCKED
)
UPDATE gitxp.job SET state='leased',lease_owner=gen_random_uuid(),
 lease_until=now()+interval '60 seconds',fence=fence+1
FROM candidate WHERE job.job_id=candidate.job_id RETURNING job.fence;
SELECT pg_sleep(0.2);
COMMIT;
SQL
}
claim > "$dir/a" & a=$!
claim > "$dir/b" & b=$!
wait "$a"
wait "$b"
[[ $(cat "$dir/a" "$dir/b" | tr -d '[:space:]') == 1 ]]
echo 'One lease across two connections'
