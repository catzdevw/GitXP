# GitXP — System design and architecture

**Phase 8 · V1 review draft · 22 December 2026**

GitXP turns verified GitHub work into private RPG progression. A player should be able to open the dashboard during a GitHub outage, see when progress last changed and understand every point, including a correction.

The [Phase 7 PRD](https://github.com/catzdevw/GitXP/blob/b5083d7ceda9775fb7f3999dc65c9858d292cc04/docs/PRD.md) defines the product. [Phase 6](https://github.com/catzdevw/GitXP/blob/960c4e6ba7c7123c66e9701fefd9ff44cd7b78d2/docs/xp-economy.md) defines the pilot economy. Both are review snapshots. Platform choices, operating targets and retention periods below are proposals. This document describes a future implementation.

## 01. Architecture decisions

**Start with a modular monolith.** Ship one TypeScript codebase as two processes. The web process handles interactive requests and accepts deliveries. The worker verifies GitHub activity and publishes progress. PostgreSQL holds both the durable work queue and the reward history. Deploy and scale the two processes independently.

| Layer | V1 choice | Why it fits GitXP |
| --- | --- | --- |
| Browser | React, TypeScript, Vite, Tailwind CSS | Build a static client with accessible HTML controls. Serve it and the API on one origin to simplify session handling. |
| Server | Node.js LTS, NestJS, REST, OpenAPI | Separate controllers, domain logic and adapters. Generate typed client contracts and validate inputs at runtime. |
| Provider | GitHub App, user OAuth, webhooks, REST and targeted GraphQL | Players authorize access and choose installed repositories. Fetch verified facts asynchronously. |
| Persistence | Managed PostgreSQL, Drizzle, reviewed SQL migrations | Use constraints, explicit transactions, row locks and a durable job table. Keep ledger writes and publication atomic. |
| Delivery | pnpm workspace, Docker, GitHub Actions, Render | Build one immutable image. Run web, private worker and managed database in one region. Choose a plan with tested point-in-time recovery. |
| Diagnostics | OpenTelemetry, structured logs and metrics | Follow a refresh through verification and settlement without recording repository content. |

### Scope and tradeoffs

Keep the economy a pure package with no HTTP or database dependencies. Run scoring in the worker only. Use polling for active syncs. A single regional database limits write capacity and availability, but keeps account-wide daily caps enforceable in one transaction.

Defer Redis, BullMQ, WebSockets, independent services, separate frontend hosting and multi-region writes until measurements justify their operating cost. Leave shops, quests, competitive rankings and paid boosts outside V1.

## 02. Runtime and trust boundaries

The browser can request a refresh or choose an unlocked form. Only the worker can turn evidence into XP. The private dashboard reads a committed version without waiting for GitHub.

```mermaid
flowchart TD
  U["Player browser"] -->|HTTPS| A["Web and API"]
  V["Visitor"] -->|Public link| P["Profile and card handler"]
  G["GitHub App"] -->|Signed webhook| A
  A -->|Accept delivery| Q[("Inbox and jobs")]
  Q -->|Lease| W["Private worker"]
  W -->|User scoped reads| G
  W -->|Verify and settle| L[("Evidence and ledger")]
  L -->|Atomic publication| S[("Owner snapshot")]
  A -->|Owner read| S
  W -->|Filtered replay| R[("Public projection")]
  P -->|Check consent and version| R
```

### Deployment boundaries

**Public edge.** Terminate TLS, limit request size and route only the web service. Serve content-hashed Pixel Flame assets with immutable caching. Reserve the webhook path for raw signed bodies. The public handler is a separate NestJS module with a restricted database role.

**Private network.** The worker has no public listener. It polls due jobs, runs periodic reconciliation and calls fixed GitHub endpoints. A scheduler lease elects one tick producer. Unique schedule keys make a missed or repeated tick recoverable. The API and worker use separate connection pools and credentials. API readiness requires storage. Worker health is the age of its last heartbeat.

**One database.** The inbox, ledger and projections are logical tables in one database. The worker writes facts, reward history and projections. The API may enqueue work, manage account settings and equip granted items. It cannot mint rewards. The public role can read only a gated view of approved fields.

**Degraded operation.** When the worker stops, accepted jobs accumulate and the interface shows the last successful sync. When storage is unavailable, reject writes, decline delivery acknowledgement and fail closed on private and public data. Static assets may remain available.

## 03. Identity and repository access

### F01–F02 • Sign-in and onboarding

1. Start GitHub App user authorization with an expiring, one-use state bound to the browser and PKCE S256. Keep the verifier server-side. Fix the callback URL and allow only local return paths.
2. Reject denial, expired state, mismatch or replay before linking. Exchange the code on the server and fetch the authenticated GitHub user. Upsert by unique numeric GitHub ID. A login rename changes display data only. Rotate the session ID.
3. Confirm the identity. List accessible installations and repositories using the user's token. If installation or organization approval is missing, show setup instructions and limited coverage. Re-fetch grants after the redirect. Verify the installation through GitHub before accepting it.
4. Ask the player to select repositories, review privacy and confirm the scoring zone. Pin an IANA zone, default UTC, when the first sync begins. Store display zone separately. No self-service scoring-zone moves during the pilot.

| Capability | Permission and boundary |
| --- | --- |
| Identify account | Basic authenticated identity only. No email collection, password login or automatic linking by handle. |
| Discover and inspect landings | Repository Metadata and Contents read. Limit processing to selected repositories in the intersection of user and installation access. |
| Review and report evidence | Pull requests and Issues read for reviews, comments, linked issue closure and merge evidence. No repository writes or organization membership scope. |
| Delivery repair | App credentials for signed app authentication to inspect and redeliver failed deliveries. Do not use broader installation access to bypass user restrictions. |

### Authorization throughout a job

Use expiring user tokens. Use a separate GitHub App registration for each environment. Refresh under a per-connection lock and atomically rotate the encrypted pair with a generation check. On uncertain rotation, pause and request reconnection. Never return provider credentials to the browser.

Every job carries the account's access generation. Check it before each provider call and again under lock before persisting results. On removal, bump the generation, invalidate public access and cancel outdated work. A later connection must prove the same GitHub ID.

## 04. Capture, sync and recovery

### Accept a delivery

Subscribe to push, pull request, review, review comment and issue events, plus installation, repository access, visibility and authorization changes. Treat delivery as a signal to verify. Never calculate XP from a payload.

1. Enforce a body limit, validate X-Hub-Signature-256 over the raw bytes with a constant-time comparison, then parse and validate the event and action. Reject invalid signatures. Validate IDs against installation and selection records. Headers alone confer no authority.
2. Insert a minimal inbox receipt keyed by app and delivery ID and enqueue its routing job in one transaction. Prioritize revocation signals and invalidate affected access immediately. An older event cannot restore a revoked grant. A duplicate receipt returns success without new work. A storage failure returns 503.
3. Return 202 after commit. Target under two seconds within GitHub's ten-second window. Discard raw bodies. Route changes only to authorized, opted-in accounts. Index subscriptions by repository ID and resolve authors, reviewers and reporters against linked subjects. Re-fetch current provider state to handle reordered notifications. Do not store unselected repository content.

| Trigger | Proposed behavior |
| --- | --- |
| First import | Cover today and the prior 89 local dates. Save a fixed enrollment floor. Backfill closed and open candidates with pagination. Clearly mark older activity outside scope. Keep this lower bound fixed thereafter. Apply it to original scoring dates, including late reviews and reports. |
| Incremental or manual | Coalesce requests by player, repository and access generation. Re-scan from the last completed watermark with a 48-hour overlap. Revisit unresolved PRs and linked issues even when originally older. |
| Scheduled repair | Poll failed app deliveries every 15 minutes. Request bounded redelivery and reconcile selected sources every six hours with jitter. Run a weekly 90-day sweep. For older gaps, enqueue targeted repair and show the missing range. |
| Partial or blocked | Persist page checkpoints and retry times. Mark affected intervals incomplete. Preserve the previous settled version. Report empty only after successful coverage. Unsupported sources remain visible as gaps. |

### Coverage is part of the result

Track repository, source type, interval, cursor and completion separately. Use REST for repository, commit and PR details and bounded GraphQL queries for explicit issue links. Re-check changed candidates after paging. A truncated push or PR file list requires an independent complete comparison or a hold. GitHub does not automatically redeliver failed webhooks. A periodic scan is essential.

## 05. Evidence and abuse prevention

**The verifier owns eligibility.** Derive versioned decisions from provider state. The Phase 6 reference calculator expects this work to be complete. It cannot identify authors, detect copies or judge reviews on its own.

| Canonical identity within repository ID | Required facts and scoring instant |
| --- | --- |
| PR number | Verify linked human author, accepted change, default branch at landing and merged_at. Associate constituent commits, squash, merge and rebase aliases. The merger receives no automatic credit. |
| Direct commit SHA | Confirm linked author, first arrival on the default branch and no PR association. Require a trusted landing instant. Hold ambiguous times, historical branch changes and force-push gaps. |
| PR number + reviewer ID | Select the first qualifying non-dismissed submission with substantive inline feedback and an author reply or matching change. Capture reviewed skills only. Credit submitted_at after merge. |
| Issue number | Validate a reproducible report explicitly closed by another human's qualifying merged fix. Credit created_at after verification. Allow one report per reporter per fix. |

### Verification pipeline

1. Normalize provider IDs and timestamps. A commit's author date, a delivery receipt or an import time cannot establish its landing. Hold unproven direct pushes. Do not infer authorship from an email, message or signature line.
2. Inspect authorized changes transiently. Exclude bot activity, empty, generated, vendored, rename-only and formatting-only changes. Keep meaningful whitespace. Credit original assets, docs and tests. File count has no value.
3. Compare actor-scoped, keyed fingerprints across repositories and forks. Collapse exact copies to the earliest eligible landing. Exclude pure reverts and reapplications. Hold fuzzy matches, conflicting sources and unverifiable shared authorship.
4. Resolve one role per actor and underlying fix across dates. Prefer Ship, then Review, then Report. Collaborate may supplement Ship. Require an independent human on the accepted revision or an addressed change request. Exclude self-review, bare approvals and confirmed related parties.

**Uncertainty.** Mark unmerged work pending. Route disputed judgments to human review with a reason code. Suspected review trading holds the disputed reward only. Verified solo shipping remains eligible. Never run repository code. If evidence is insufficient for automation, require a reviewer decision before credit.

## 06. The XP processing engine

### Pilot rules • v1-pilot.1

Normalize the trusted instant to the pinned local calendar. Store the instant, zone, offset, local date and rule version. Compare calendar dates across daylight-saving changes. For each player and date across all repositories, process the following rows in order.

| Lane | XP once | Eligible skill set |
| --- | ---: | --- |
| Ship | 20 | Union of supported skills on meaningful qualifying landings. |
| Collaborate | 10 | Only independently reviewed qualifying shipments. Requires Ship. |
| Review | 10 | Union of files substantively reviewed on other merged work. |
| Report | 5 | General XP only. |
| Maximum | 45 | Each lane is a Boolean. No carryover, cosmetic multipliers or volume bonuses. |

### Deterministic allocation

After filtering noise, apply the first matching [Phase 6 path rule](https://github.com/catzdevw/GitXP/blob/960c4e6ba7c7123c66e9701fefd9ff44cd7b78d2/economy/v1/rules.json). Deduplicate skills per lane. If none match, allocate the whole amount to general. For k supported skills give each floor(amount / k), then distribute remaining single points in roster order starting at the saved cursor.

Key the cursor by player and exact ordered skill set across lanes and dates. Start at zero and advance by the lane amount modulo k. Save the cursor in replay checkpoints. **Player XP equals general XP plus the seven skill balances.** Validate this equality per lane, date and lifetime before publishing.

### One day, three independent fixes

A reviewed API, SQL and test change splits Ship as 7, 7, 6 across Backend, Database and Testing. Collaborate resumes at Testing, so its split in that same order is 3, 3, 4. Each skill now holds 10. Reviewing another UI change adds 10 Frontend. A confirmed report adds 5 general. Total player gain is 45.

Adding 500 more shipments cannot raise 45. If an additional solo documentation change expands Ship, the four skills now receive 5 each from Ship. Collaborate uses its original three skills and a recomputed cursor. The new balances are Frontend 10, Backend 9, Database 8, Testing 8, Documentation 5 and general 5. Explain the changed split even though the player gained zero additional XP.

## 07. Settlement and correction

**One account is the consistency boundary.** A repository lock cannot enforce an account-wide cap. Treat delivery and job execution as repeatable. Enforce unique ledger entries and unique grants in PostgreSQL.

### From evidence to a visible version

1. Upsert immutable evidence revisions, link aliases and record the earliest affected date, including the old date when a role or instant changes. Increase the account input revision and schedule one replay in the same transaction.
2. Read a consistent input revision and the last valid checkpoint strictly before that date. Rebuild forward through the local as-of date in calendar and lane order. A checkpoint carries balances, all remainder cursors, badge counters, recent active dates, last active date, streak and best run. Fall back to full replay if versions differ.
3. Stage the candidate outside the publication lock. Require complete selected-source coverage through each settled day. Keep today and incomplete windows provisional, labeled separately. A held item contributes zero with a visible reason. Complete coverage means all required pages were checked, even if some individual items remain held. Never grant permanent rewards from a partial preview.
4. Lock the player row briefly. Compare access generation, input revision, prior snapshot, scoring version and worker lease. Discard stale candidates and requeue. Compare lane amounts, allocations and source sets against current rows. Record signed differences and reasoned source-only changes.
5. In one transaction publish daily revisions, grants, checkpoint, owner snapshot, outbox and job completion. Invalidate affected public projections. A crash before commit exposes nothing. After commit a retry sees the same revision and produces no additional reward.

### An adjustment with no level change

Monday initially has one Backend shipment worth 20. A verified late Documentation shipment changes Monday to 10 and 10. Append Backend −10, Documentation +10 and player 0. Recalculate later dates because remainder cursors can change. Withdrawing both shipments later reverses the remaining 20 once. Repeated withdrawal is a no-op.

**Time and version changes.** Schedule local-midnight checks even without new activity. Compute current streak at read time from the last settled run and today's date. Pin the rules, classifier and time-zone data to each replay. Reclassification that requires unavailable paths must wait for renewed evidence. Compare proposed changes in shadow runs. Migrate only via a reviewed versioned replay with an audit reason.

## 08. Progression and presentation

### F05–F06 • One balance per character

Use integer XP. The threshold T(L) = 2 × (L − 1) × (L + 8). Select the largest level with T(L) ≤ XP. The next step costs 20 + 4 × (L − 1). Return the exact remaining points and floor the percentage of that step completed. Calculate independently for the player and each skill.

| Form | Skill level | Skill XP | Permanent grant |
| --- | ---: | ---: | --- |
| Initiate | 1 | 0 | Default for all seven classes |
| Adept | 10 | 324 | Form and matching class crest |
| Ascendant | 25 | 1,584 | Form for that class |
| Mythic | 50 | 5,684 | Form and first eligible Architect grant |

Roster order is Frontend Mage, Backend Knight, Database Golem, DevOps Ranger, Testing Alchemist, Security Sentinel and Documentation Bard. Classifier precedence differs. Apply Documentation, Testing, DevOps, Security, Database, Frontend, then Backend. A SQL guide trains the Bard.

### Achievement evaluators

Evaluate all crossed milestones on replay. Keep first-earned date, proof reference and durable grant separate from recalculated balances. Preserve existing equipment and earned cosmetics during ordinary corrections. Reject locked equipment server-side. Global level 50 cannot grant Mythic or Architect.

**Counters.** First Blood requires one shipment. Code Warrior requires 100 shipping dates. Quality Guardian requires 50 dates shipping tests. Consistency Master requires 30 positive dates in a rolling 42. Count adjacent calendar dates for streaks, keep yesterday's run through today and retain the best run after a missed day.

**Proof.** Bug Slayer requires an independently confirmed pre-existing bug fix. Open Source Hero requires an independently reviewed contribution to an external public licensed project outside the author's control. Night Owl requires the player's own verified action from 22:00 inclusive to 05:00 exclusive.

### Static first, optional motion

Resolve class, form and badge IDs through reviewed manifests. Ship 28 static forms and 15 badges. Load the 33 interface assets and 133 motion clips on demand once approved. Deduplicate celebrations by grant ID, batch imports and prioritize evolution over level-up over collection. Always preserve keyboard controls, readable values, still images, skip and reduced-motion behavior.

## 09. Logical data model

Use internal player IDs and foreign keys throughout. Keep provider IDs lossless across the JSON boundary as decimal strings or opaque node IDs. Store UTC instants separately from scoring dates. All owner-facing queries include the authenticated player key.

| Module and records | Integrity rule and access path |
| --- | --- |
| Identity • player, connection, session | One GitHub subject per player. Store session digests, expiry, pinned zone, account state and monotonic access generation. Isolate encrypted credentials. |
| Sources • installation, repository, selection, coverage | Unique player + repository selection with installation grant and visibility revision. Index incomplete coverage by player, source and interval. Store historical visibility and branch evidence. |
| Ingestion • receipt, job, checkpoint | Unique app + delivery. Partial unique index on active dedupe key. Index runnable jobs on priority, due time and ID. Track lease owner, fencing number, expiration and attempt count. |
| Verification • work, alias, decision, appeal | Stable work key and one resolved actor role per fix. Link many provider observations to one work item. Preserve immutable decision revisions, reason, proof flags, classifier version and skill set. |
| Economy • day_lane, allocation, adjustment | Unique current player + date + lane across every repository and rule version. Store source links separately. Unique adjustment per player, replay revision, date, lane and balance bucket. |
| Progress • snapshot, cursor, grant, equipment | One active version pointer per player. Unique player + reward ID for grants. One equipped form per class referencing a valid grant. Index activity by player, date and stable tie-break ID. |
| Sharing • policy, public_projection | Random public ID, field mask, consent revision, evidence revision and expiry. One active publication. No direct public join to evidence or owner totals. |
| Operations • outbox, audit, erasure | Unique effect key per consumer and business event. Record actor, reason, time and result. Isolate the minimum erasure register required for safe restore. |

### Phase 9 handoff

Define physical keys, check constraints, role grants, index plans and deletion cascades in the ERD and migrations. Enforce nonnegative current balances and valid lane amounts in SQL. Signed adjustments may be negative. Run cross-row conservation checks at publication and in a separate nightly audit. Ledger entries are append-only during account life, subject to confirmed erasure.

## 10. HTTP and client contracts

Serve JSON under /api/v1. Derive identity from the server session. Validate every parameter, reject unknown fields and enforce ownership before returning a resource. No client operation may set a balance, evidence flag, grant or scoring timestamp.

| Surface | Route and behavior |
| --- | --- |
| F01–02 | GET /auth/github/start and /auth/github/callback. GET /sources returns authorized choices and gaps. PUT /me/sources accepts selected IDs and the initial zone with a version guard. |
| F02–03 | POST /syncs returns 202 with sync ID, phase and next poll time. Reuse an active run. GET /syncs/{id} reports progress, coverage, last success, blocker and next action. |
| F03 | GET /me/overview returns snapshot version, as-of date, settled and provisional totals, daily lanes, streak, seven skills, latest change and sync state. |
| F04 | GET /me/activity accepts date, outcome, skill and cursor. GET /me/activity/{id} returns reasons, split, accessible sources and corrections. POST /me/appeals references one decision. |
| F05–06 | GET /me/characters and /me/badges return progress, proof status and earned dates. PUT /me/characters/{class}/equipment validates the grant and wardrobe version. |
| F07 | POST /me/share/preview returns the projected visitor view and revision. PUT /me/share confirms that revision. DELETE /me/share withdraws it. GET /p/{id} and /p/{id}/card use one public policy. |
| F08 | POST /session/logout ends the session. POST /me/disconnect revokes collection. DELETE /me requires fresh authentication and explicit confirmation. Return 202 for tracked erasure. |

### Responses and retries

Pin pagination to snapshot version with an opaque cursor. On a stale version return 409 and refresh. Scope idempotency keys to account and action. Repeating a key with different input is a conflict. Return 401 for expired sessions, 403 for unavailable actions, 404 for inaccessible objects, 422 for invalid data and 429 with retry guidance for throttling. Include a safe code and request ID.

Load the last successful snapshot first. Poll active runs at two seconds, backing off to 30 seconds with jitter. Pause hidden tabs and resume on focus. Use distinct pending, credited, already counted, excluded and under-review outcomes. A failed initial sync has no balance. A completed empty first sync has zero XP. Neither state triggers a celebration.

## 11. Sharing without private leakage

**Keep publication disabled by default.** Private repositories contribute equally to the owner's XP. For the V1 public pilot, allow only independently verified public-source results. Never expose repository names, paths, issue text, event timestamps, source links or raw activity through a profile, card, metadata or error.

### Why public totals need their own replay

On Monday a player ships a private API change and a public guide. The owner sees 20 XP split 10 and 10. A visitor allowed to see totals and skills should see 20 Documentation XP. Simply hiding Backend would leave 10 visible and expose the effect of private work. Daily caps, cursors, streaks and unlocks all require recomputation.

1. Select evidence proven public at contribution and at publication, with current authorization. Exclude unknown history and private dependencies. Re-run qualification, role resolution, deduplication, daily caps, splits and milestones on the allowed subset with independent cursors. Suppress fields without independent proof.
2. Apply an explicit allowlist for identity, totals, classes, equipped forms, streaks and badges. A private-only grant cannot supply a public appearance. Use the permitted default or omit the class. Label these as public-only statistics. Render the exact profile and card preview from the same data object.
3. Bind confirmation to the preview's policy, access and evidence revisions. Reject stale confirmations. For each visitor request check publication, revision and freshness against current state. Deny access while uncertain, rebuilding or expired. Propose a five-minute proof lifetime and refresh only active shares. Explain that provider visibility changes can take time to detect.
4. On withdrawal, disconnect, access change or visibility signal, invalidate the active version in the same database transaction. Return 404 for old URLs. Cancel queued renders, prevent stale workers from publishing and use a new public ID on republish.

### Hosted cards

Render cards on demand from trusted templates with escaped text, bundled art and bounded dimensions. For profiles, metadata and image responses use Cache-Control: no-store and bypass shared caches. Purge any previously hosted derivatives. Recheck the version before sending rendered bytes. Tell players that screenshots, downloads and third-party copies may survive withdrawal. Keep sharing off until these cases pass.

## 12. Security and account lifecycle

### Threats and controls

| Risk | Required defense |
| --- | --- |
| Session theft or forged actions | Use opaque server sessions in Secure, HttpOnly, SameSite=Lax, host-only cookies. Rotate on login. Require CSRF token and trusted Origin on unsafe browser requests. Verify webhook signatures separately. |
| Cross-account reads | Derive tenant from session. Scope SQL by owner and use PostgreSQL row policies with transaction-local context and non-bypass roles as defense in depth. Test guessed IDs and pooled connection reuse. |
| Credential exposure | TLS to provider and database. Encrypt refresh and access tokens with envelope encryption and managed keys outside PostgreSQL. Separate environment secrets. Rotate keys, app secrets and webhook secrets under audit. |
| Untrusted content | Parameterize SQL, enforce a restrictive Content Security Policy, escape names and never render raw diffs or issue HTML. Restrict outbound destinations and redirects. Allow only reviewed static SVGs. |
| Abuse or insider access | Apply IP, account and installation limits, request bounds and appeal quotas. Require staff MFA, case-scoped time-limited access and audit trails. Reviewers record a reasoned decision. Only replay changes XP. |

### F08 • Lifecycle policy proposed for review

**Sign out** revokes the session. **Disconnect** immediately fences jobs, unpublishes, blocks provider reads and removes usable credentials. Attempt provider revocation and give the owner a GitHub revocation path if it fails. Hide inaccessible proof, retain settled progress and preserve the recovery link to the numeric subject. Repository removal applies the same boundary to that source. Replays retain frozen prior decisions for disconnected sources without exposing proof. A reconnect requires fresh authorization and selection. No handle-based recovery.

**Appeals** reference a decision revision. Show pending, accepted or declined with a reason. Reopen with new proof, assign disputed outcomes to a second reviewer and trigger replay on a changed decision. Show reviewers only authorized, redacted evidence. Never disclose player tokens.

**Delete** requires fresh confirmation. Immediately disable sessions, collection and sharing. Purge account data, decisions, grants, projections and pending jobs within seven days. Expire backups within 30 days under the proposed policy. Maintain a restricted deletion marker separately until the restore window closes. A restored database must reapply erasures before serving traffic.

**Minimize collection.** Process diffs and paths in memory. Retain normalized proof IDs, skill labels, keyed fingerprints, versions and decisions for the account lifetime. Never log tokens, OAuth codes, raw payloads or private URLs. Propose 14 days for receipts and application logs, 90 days for restricted audit records. Confirm retention, provider configuration and deletion exceptions before pilot.

## 13. Queue behavior and scaling

### Durable execution

Claim due jobs in short transactions with FOR UPDATE SKIP LOCKED, a 60-second lease and an incrementing fencing number. Heartbeat every 20 seconds. Commit the claim before network I/O. Reclaim expired work and reject writes from stale owners. Use separate priority budgets for revocations, manual refresh, incremental updates and backfill. Rotate players to limit starvation.

Coalesce an active scan by updating its requested watermark. On completion compare the observed watermark with the request under lock and schedule another pass if needed. Retry transient failures with exponential backoff and jitter. After eight failed attempts quarantine with a safe reason and alert. Requeue repaired jobs with the same business key. Outbox consumers also deduplicate by effect ID.

### GitHub budgets

Track REST and GraphQL allowance per credential and shared user budget. Prefer conditional requests, bounded pages and serial requests per principal. Respect Retry-After and exhausted reset windows. On secondary throttling without guidance wait at least a minute, then back off. Pause affected work without consuming the transient failure budget. Refresh once on 401. Distinguish permission failures from rate limits and never infer deletion from a single 404.

### Sizing exercise • hypothetical pilot

| Input | Calculation and implication |
| --- | --- |
| 1,000 players, 3 repositories each | Four sweeps per day imply 12,000 repository checks daily before pagination. At two requests per check the baseline is 24,000 calls per day. Measure backfill and fan-out separately. |
| 10,000 routed jobs in 10 minutes | Arrival rate is 16.7 jobs per second. At 0.4 seconds per job and 70% target utilization, ceil(16.7 × 0.4 / 0.7) = 10 concurrent slots, subject to provider limits. |
| 1,000 active players for 365 dates | At most 1.46 million current lane rows. Evidence, adjustments and indexes need separate measurement. Lane caps do not bound ingestion volume. |

Scale web replicas for latency and workers for runnable queue age. Reserve database connections for the API and operations. Tune indexes and batch inserts first. Consider a broker only if queue contention hurts reads. Preserve the transactional outbox. Partition work by player if replay CPU dominates. Never authorize a public read from a lagging replica.

## 14. Delivery, monitoring and recovery

### Build and deploy

Keep web, API and worker entry points under apps. Share domain rules, provider adapters, database access and generated contracts under packages. Keep approved artwork in assets. The browser may import public types and art only. Separate development, staging and production apps, credentials and databases.

On each pull request run type checks, unit and contract tests, ephemeral PostgreSQL races, migration rehearsal, asset checks, accessibility tests, dependency scanning and secret detection. Build a pinned container, promote the same digest through staging and production and run migrations once with a separate role. Expand the schema, deploy compatible readers and writers, backfill, then remove old columns in a later release.

### Proposed operating objectives

| Signal | Response |
| --- | --- |
| Existing overview p95 ≤ 2 s, manual status ≤ 1 s | Measure from browser action to usable view or visible acknowledgement. Trace API, SQL and asset timing separately from provider wait. |
| Ready job age over 5 min for 10 min | Alert on sustained backlog. Separate blocked, throttled and runnable work. Inspect GitHub budget and database saturation before adding replicas. |
| Duplicate grant, balance mismatch or exposure | Page the on-call engineer immediately. Freeze settlement or disable sharing as appropriate. Preserve evidence, identify affected revisions and verify repair before reopening. |
| Missing deliveries or stalled sync | Track receipt failures, coverage lag, lease expiry, held decisions, replay duration and quarantine depth. Route recurring failures to a named operator. |

### Recovery procedure

Target a maximum 15 minutes of data loss and four hours to restore service, pending a measured restore drill. Use encrypted point-in-time backups and test isolated restores quarterly. Keep recovery records for deletions, revocations and withdrawals outside the database restore timeline. If unavailable, disable sharing, invalidate sessions and require renewed provider consent before collection.

For a bad release, pause workers, roll back to a compatible image and serve the last validated owner snapshot with a warning. For corruption, restore in isolation, apply privacy changes first, reconcile provider gaps and replay versioned evidence. Compare ledger sums, grants and access tests before switching traffic. Preserve adjustments and never truncate live history to repair scoring.

## 15. Verification and rollout

### PRD acceptance coverage

| Scenario | Integrated test and release condition |
| --- | --- |
| A01–02 • Account | Deny, mismatch and replay OAuth callbacks, then reconnect. Exactly one identity survives. Test empty, failed and partial syncs with and without an existing snapshot. |
| A03–04 • Settlement | Race PR, push, redelivery and reconnect in independent database sessions. Expect one 20 XP shipment and First Blood once. Add 500 shipments to the mixed example. Expect 45 with an explained split. |
| A05 • Integrity | Try repeats, bots, self-review, bare approval and disputed evidence. Verify zero credit, reasons and appeal resolution. |
| A06–07 • Grants | Cross 323 to 324 skill XP and backfill past 25 and 50. Grant all crossed items once and preserve equipment. Global 50 alone cannot equip Mythic. |
| A08 • Calendar | Replay six five-day weeks, gaps, late evidence and both daylight-saving transitions. Verify best run, live streak and the 30-of-42 badge separately. |
| A09–10 • Access | Compare preview and card with mixed visibility. Withdraw mid-render. Remove access mid-job and attempt a stale write. Reconnect without duplication. |
| A11–12 • Failure | Complete core journeys by keyboard with reduced motion, missing assets and narrow screens. Repeat a withdrawal twice. Apply one signed adjustment and preserve ordinary grants. |

### Release gates

1. **Evidence prototype.** Use a consented repository and one real merged PR. Trace the landing to its explanation. Inject crashes before and after commit, revoke permission and replay out of order. Compare incremental and full results against the offline model.
2. **Private pilot.** Enable all classes and badges. Keep sharing off. Replay 12 weeks of opt-in solo, team, documentation and reviewer histories. Measure activation within 24 hours, weekly deliberate views after earning, days 22–28 return, holds and appeal outcomes. Use pseudonymous, coarse telemetry only.
3. **V1 release.** Require all P0 tests, measured performance targets, a restore rehearsal, no unresolved duplicates or leaks and at least 8 of 10 users explaining a cap unaided. Enable sharing separately after privacy review. Motion remains optional.

## 16. Decision register and references

### Decisions to close before production

| Owner | Proposed decision | Required evidence |
| --- | --- | --- |
| Engineering | GitHub App, selected repositories, 90-day initial coverage and six-hour repair | Demonstrate public, private, restricted and revoked access. Verify direct landing dates, default branch history and squash mapping. Show unsupported gaps. |
| Product and engineering | Freeze v1-pilot.1 during the pilot | Compare shadow runs and disputed cases. Ratify score weights, paths, thresholds, calendar, history floor and badge conditions. |
| Privacy and operations | Public-only projection, retention limits and recovery by GitHub subject | Approve deletion and backup handling. Test privacy transitions, preview parity and recovery. Assign appeal reviewers and agree on a response target. |
| Platform and design | Single-region Render deployment and static-first client | Verify regional availability, cost, key management, backup retention and recovery targets. Measure both themes and optional motion on representative devices. |

### Repository baseline

The [PRD review](https://github.com/catzdevw/GitXP/pull/7) and [XP review](https://github.com/catzdevw/GitXP/pull/6) are the behavioral inputs. Reconcile changes before implementation. Compare the [offline calculator](https://github.com/catzdevw/GitXP/blob/960c4e6ba7c7123c66e9701fefd9ff44cd7b78d2/economy/v1/model.mjs) against database replay. See the [user flow](https://github.com/catzdevw/GitXP/blob/d09151409800faa00f03e4b4cc1629ef9cb26c05/docs/user-flow.md), [brand](https://github.com/catzdevw/GitXP/blob/d09151409800faa00f03e4b4cc1629ef9cb26c05/docs/brand-identity.md), [interface review](https://github.com/catzdevw/GitXP/pull/4) and [motion review](https://github.com/catzdevw/GitXP/pull/5).

### Platform references

**GitHub access.** [User authorization and PKCE](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app), [token rotation](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens), [installation access](https://docs.github.com/en/rest/apps/installations) and [REST rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

**Delivery and verification.** [Webhook handling](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks), [signature validation](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries), [redelivery](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks), [event payload limits](https://docs.github.com/en/webhooks/webhook-events-and-payloads) and [pull request files](https://docs.github.com/en/rest/pulls/pulls).

**Operations.** [PostgreSQL queue locking](https://www.postgresql.org/docs/current/sql-select.html), [Render private networking](https://render.com/docs/private-network), [workers](https://render.com/docs/background-workers), [backups](https://render.com/docs/postgresql-backups), [OWASP sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [CSRF controls](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
