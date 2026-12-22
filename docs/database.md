# GitXP — Database design and ERD

**Phase 9 · PostgreSQL 17 · Review draft · 22 December 2026**

[Entity relationships](database-erd.md) · [Column dictionary](database-columns.md) · [SQL migrations](../db/migrations) · [Phase 8 design](https://github.com/catzdevw/GitXP/blob/e6dbf31715d7ddafe63eb1252a96c758765e04d2/docs/architecture.md) · [Pilot rules](https://github.com/catzdevw/GitXP/blob/960c4e6ba7c7123c66e9701fefd9ff44cd7b78d2/economy/v1/rules.json)

One account can earn at most 45 XP on a scoring date across all repositories. Every awarded point has a source and one destination. If late evidence changes the split, the player must be able to see what changed. This design keeps immutable decisions and signed changes alongside small pointers to the current results.

## 1. Schema boundaries

The **gitxp** schema has 39 application tables and one migration ledger. Its 246 columns, 47 foreign keys and 75 indexes include primary and unique indexes. The SQL is the migration authority. Map these tables in Drizzle when implementation begins. Do not run independent schema push or a second migration history against this database.

| Area | Tables and intent |
| --- | --- |
| Identity | player, connection, app_session and oauth_attempt separate durable identity, encrypted tokens, session digests and one-time state. request_key scopes idempotency to player and action. |
| Provider | installation, repository, installation_repo, selection and coverage record available grants and the narrower player selection. receipt holds minimal routing metadata. job holds durable work. |
| Evidence | work and work_alias collapse multiple observations. decision is append-only for services. decision_head resolves the current actor role. appeal retains the disputed revision. |
| Scoring | ruleset pins the classifier and time-zone release. day_lane, day_head, lane_source and adjustment preserve allocations, source membership and changes. snapshot, replay_checkpoint and split_cursor support replay. |
| RPG | skill, form and badge use stable asset IDs. form_grant, badge_grant and equipment separate what was earned from what is worn. |
| Public output | share_policy gates projection, projection_repo, projection_badge and projection_form. No profile is created by default. |
| Operations | outbox, audit_event and erasure support durable effects, investigations and privacy recovery. schema_migration belongs to the deployer. |

Use decimal strings for GitHub bigint IDs in JSON. Persist provider instants as timestamptz, scoring dates as date and the verified UTC offset alongside each eligible decision. Pin the IANA zone and initial inclusive history floor together. Keep a separate display zone. For the proposed 90-day import, the floor is the first local scoring date minus 89 days. No current-day estimate enters the settled ledger.

## 2. Data ownership and synchronization

1. **Authorize.** Consume a matching, unexpired OAuth attempt with DELETE RETURNING. Validate the browser binding and PKCE before linking by numeric GitHub ID. Envelope-encrypt tokens outside PostgreSQL and store the key identifier. Rotate under a row lock with a token generation check. Never put clear credentials in jobs or logs.
2. **Select.** Validate the requested installation and repository against the user grant. The worker writes selection and coverage after verification. On access changes lock the player first, increase access_epoch, invalidate affected selections, refresh surviving grants and requeue required scans. Reject stale credentials and responses. On disconnection the database also cancels old jobs, revokes sessions, drops tokens and withdraws sharing.
3. **Ingest.** Verify signed raw bodies before insert. Record receipt and route job in one transaction. A duplicate app and delivery ID makes no second job. Use a bounded dedupe key containing the receipt identity. Keep the receipt until the route is resolved. Never retain raw payloads, issue prose or diffs.
4. **Claim.** Use the claim pattern in [the race test](../db/tests/race.sh). Commit before network calls. Increment fence on each claim. Renew a 60-second lease every 20 seconds using owner, fence and expiry. A reaper clears expired leases and requeues or quarantines after eight transient failures. Budget throttling separately. Update requested_at when coalescing scans and check it again at completion.
5. **Verify.** In a transaction lock player, check epoch and job fence, then write canonical work and decisions. Use repo-scoped PR numbers, direct SHAs, reviewed PR numbers and issue numbers. The player supplies the actor dimension. Namespace aliases by provider, repository and object type. Use actor-scoped fingerprints for repeats. Replace obsolete eligible heads before promoting a winning role. Bump input_revision and lower dirty_from to the earliest changed date, including the former scoring date. Schedule replay in that transaction.

**Worker responsibility.** Verify human attribution, default branch, independence, landing instant, skill classification and eligibility upstream. Compare the trusted instant with the pinned zone and verify the default branch before recording proof. Hold uncertainty. Store each contributing decision ID even for additional work that cannot increase the daily amount. Reuse corrected decisions through new revisions. Do not accept evidence flags or grant requests from clients.

## 3. Atomic XP publication

The worker reads a consistent input snapshot and replays in date order, starting strictly before the earliest change. Use a compatible checkpoint or start at the history floor. Recompute through the last complete closed day, including all later dates affected by rotating remainders. Keep today's provisional display separate. An empty first import with complete coverage may publish an empty array. A failed import must never publish a synthetic zero.

| Lane | Award | Required input |
| --- | ---: | --- |
| ship | 20 | Eligible authored PR or direct landing |
| collaboration | 10 | Independently reviewed subset of that day's Ship sources |
| review | 10 | Independent qualifying review on a separate fix |
| report | 5 | Verified independent report, general only |

**Vector contract.** Positions 1–7 follow Frontend, Backend, Database, DevOps, Testing, Security and Documentation. Position 8 is general. Skill masks use bits 0–6 in the same order. Each changed lane writes an adjustment at bucket 0 for player XP and at buckets 1–8 for allocations. Never sum bucket 0 with the others. Each cursor is the zero-based next index among the enabled skills for one exact mask. Store the 42-day active window with bit 0 representing the checkpoint date.

**Worked correction.** A Backend shipment earns 20. A qualifying Documentation shipment arrives late. The replacement vector is [0,10,0,0,0,0,10,0]. The ledger records −10 Backend, +10 Documentation and 0 player XP. A later withdrawal of both uses an all-zero vector and no sources. Repeating the completed job returns its prior version.

Before the first settlement the deployer inserts a ruleset row with the reviewed version, exact classifier build and time-zone release. Version 006 supports v1-pilot.1 amounts and thresholds. A label alone cannot change scoring. Ship rule changes through a tested migration and shadow replay.

```sql
-- Bind all nine parameters in a worker transaction.
SELECT gitxp.publish(
  $1::uuid,   -- player
  $2::uuid,   -- job
  $3::bigint, -- fence
  $4::uuid,   -- lease owner
  $5::bigint, -- input revision
  $6::bigint, -- prior snapshot version, zero for the first
  $7::date,   -- inclusive closed date
  $8::text,   -- registered ruleset
  $9::jsonb   -- changed lanes
);
```

Each array entry has day, lane, allocation, sources and reason_code. Sources are decision UUIDs. Omitted lanes stay unchanged. Send a complete replacement for any changed source set. A zero row explicitly withdraws a lane. See [the executable contract](../db/tests/contract.sql) for bound examples.

The function locks player then job, rejects stale work, checks complete coverage for enabled repositories and validates current source membership, amounts, skill sets and integer splits. It computes balances and streaks, updates the active pointer, records an outbox effect and completes the lease atomically. Keep constraints deferred until the snapshot exists. A failed transaction rolls everything back. Retry SQLSTATE 40001 only after re-reading the job, lease and account revisions.

In the **same outer transaction**, the trusted worker inserts checkpoints, every newly earned form and badge, and idempotent celebration effects. Require an unchanged connection and fence for all writes outside publish. The worker owns source completeness, cursor order, grant dates, non-level milestone proof and rolling badge counters. SQL checks level thresholds for forms, crests and Architect. Use conflict-safe grants and never reset existing equipment after an ordinary correction.

## 4. Access and disclosure

Use separate credentials for each group. No login should inherit the owner group or BYPASSRLS. All 29 account-scoped tables force row-level security. Explicit grants limit each role further. The other tables use object grants. Keep the owner and role administration outside runtime services.

| Role | Allowed operations and boundary |
| --- | --- |
| gxp_owner | Non-login schema owner, migrations, catalog registration and narrowly scoped definer functions. Explicit service row policy. |
| gxp_auth | Trusted OAuth, sessions, encrypted connections and lifecycle changes. Isolate this administrative path from browser queries. |
| gxp_api | Session-scoped reads and selected actions including manual sync, appeals, equipment and consent. No raw work table, tokens or XP writes. |
| gxp_intake | Signed receipt ingestion, global job routing and installation restrictions. No player ledger access. |
| gxp_worker | Cross-account verification, leases, grants, publication and filtered projections. Cannot directly mutate snapshot, day_lane or adjustment. |
| gxp_visitor | Execute visitor(public_id) only. Map a null result to HTTP 404. Use the same result for the profile and card. |
| gxp_erase | Maintain opaque erasure records and delete only a player in deleting state. No read access to credentials or activity. |

```sql
BEGIN;
-- Bind the session secret as a parameter. Redact statement parameters and traces.
SELECT set_config('gitxp.session', $1, true);
SELECT s.* FROM gitxp.player p JOIN gitxp.snapshot s
  ON s.player_id=p.player_id AND s.version=p.active_version
 WHERE p.player_id=gitxp.session_player();
COMMIT;
```

Store only SHA-256 of a high-entropy random session token encoded as UTF-8. The database resolves the session inside the current transaction. No context yields no private rows. Never share a transaction across requests. Use a short transaction, parameterized queries and a connection pool per privilege boundary. The API must authenticate and authorize routes separately. Validate idempotency digests and use a conditional equipment revision update. Resolve source links through source_ref and recheck provider permissions before following links.

**Sharing.** Replay only independently authorized public evidence. Recompute caps, skill splits and badges. In one transaction replace the projection and all children with exact source dependencies, consent revision, evidence revision, access epoch and a maximum five-minute proof. Preview from that same allowlist. Confirm only the version the owner reviewed. This conservative design requires fresh confirmation for a new snapshot. Field changes or withdrawal rotate the public link. Visibility changes must advance visibility_revision. Never reuse old proofs. Serve no-store responses and recheck before sending rendered cards. Keep sharing disabled until privacy tests pass.

**Retention proposal.** Delete expired sessions, OAuth attempts and idempotency rows promptly. Purge resolved receipts after 14 days and restricted audit records after 90 days. Retain settled decisions and adjustments through account life. A confirmed deletion fences the account first, records a separately keyed opaque tag and then cascades the player delete within seven days. Expire backups within 30 days. Replicate deletion and revocation markers outside the restore timeline and apply them before reopening traffic. Never store raw evidence in global receipt keys or job labels.

## 5. Indexes and operations

| Access pattern | Design |
| --- | --- |
| Overview | Primary lookup by player and active version. No provider call or ledger scan. Use one read transaction for the related wardrobe and badges. |
| Activity | Keyset pagination on player, descending scoring day and decision UUID. Separate undated pending rows. Filter skill masks after bounding dates. |
| Inbox and queue | Partial unique active_job covers leased and ready jobs, including global null owners. Runnable priority, lease expiry and owner history indexes support separate scans. |
| Publication | Primary lane keys begin with player and day. The active pointer and source lookup indexes support chronological replay and corrections. |
| Growth | Run EXPLAIN (ANALYZE, BUFFERS) on synthetic imports and inspect lock waits, index usage, dead tuples, WAL and job age. Tune before partitioning. |

Publication currently scans one account's active lanes to validate balances, proof and streaks. That keeps the pilot auditable. Measure large histories under concurrent replay before choosing incremental aggregates. Archive sent effects and terminal jobs only after retry windows. Keep snapshot.job_id as a unique historical receipt so job cleanup never deletes progress. Run [audit.sql](../db/audit.sql) nightly. A returned row requires pausing settlement for that account, investigating the mismatch and issuing an audited correction.

## 6. Migration and verification runbook

Use an isolated database with PostgreSQL 17, psql, Bash and sha256sum. The following commands assume the test administrator can create roles and databases. Provision the seven NOLOGIN groups once per dedicated cluster. For managed environments pre-provision equivalents with the provider administrator. Grant the deployer SET ROLE access to gxp_owner and give that group CREATE and TEMPORARY on the database. Review PUBLIC database and public schema privileges separately. Use TLS and a secret manager for service credentials.

```bash
# Fresh disposable test cluster only. Use ordinary libpq environment settings.
psql -X -v ON_ERROR_STOP=1 -d postgres -f db/bootstrap.sql
createdb -O gxp_owner gitxp_test
export PGDATABASE=gitxp_test
bash db/migrate.sh
bash db/migrate.sh
psql -X -v ON_ERROR_STOP=1 -f db/tests/contract.sql
bash db/tests/race.sh
psql -X -v ON_ERROR_STOP=1 -f db/audit.sql
```

| Order | Migration |
| --- | --- |
| 001 | [Identity, access and coverage](../db/migrations/001_identity.sql) |
| 002 | [Jobs, evidence and decisions](../db/migrations/002_evidence.sql) |
| 003 | [Progression, grants and effects](../db/migrations/003_progress.sql) |
| 004 | [Atomic ledger publication](../db/migrations/004_publish.sql) |
| 005 | [Public projection and withdrawal](../db/migrations/005_sharing.sql) |
| 006 | [Service privileges and row policies](../db/migrations/006_access.sql) |

The [runner](../db/migrate.sh) serializes deployment with a transaction-scoped advisory lock. It refuses altered, missing, unknown or noncontiguous migrations and applies pending SQL and checksums together. Add the next three-digit version. Keep applied files immutable. Scripts must be transactional. Plan concurrent index builds separately for large live tables.

**Recovery.** Failed DDL rolls back automatically. Before production upgrades rehearse point-in-time restore and a forward repair. Expand compatible columns first, backfill in bounded batches, switch readers and remove obsolete fields later. Roll back application code only to a schema-compatible version. Never drop ledger history as a rollback strategy.

**Validation scope.** PostgreSQL 17.12 tests covered clean installation, repeat migration, checksum rejection, failed DDL rollback, duplicate ingestion, access restrictions, incomplete coverage, stale leases, skill redistribution, repeated withdrawal, grant limits, profile withdrawal, erasure and two competing job claimants. These tests use synthetic records. Live OAuth, GitHub verification, independent public replay, full achievement and cursor logic, load limits and restore drills remain integration work.

**PostgreSQL references.** [Row policies](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) · [Function security](https://www.postgresql.org/docs/17/sql-createfunction.html) · [Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html) · [Locking](https://www.postgresql.org/docs/17/explicit-locking.html)
