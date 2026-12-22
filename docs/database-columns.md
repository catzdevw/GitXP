# GitXP — Column dictionary

PostgreSQL 17 catalog after migration 006. The [ERD](database-erd.md) groups the relationships. The [migrations](../db/migrations) define defaults, validation, generated values, policies and indexes. PK means primary key and FK means foreign key. The xp_vector domain holds eight nonnegative integers.

## adjustment

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| day | date | PK FK required |
| lane | text | PK FK required |
| version | bigint | PK FK required |
| bucket | smallint | PK required |
| delta | smallint | required |

- `FOREIGN KEY (player_id, day, lane, version) REFERENCES day_lane(player_id, day, lane, version) ON DELETE CASCADE`

## app_session

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| digest | bytea | PK required |
| player_id | uuid | FK required |
| authenticated_at | timestamp with time zone | required |
| expires_at | timestamp with time zone | required |
| revoked_at | timestamp with time zone | nullable |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`

## appeal

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| decision_id | uuid | FK nullable |
| appeal_id | uuid | PK required |
| reason_code | text | required |
| opened_at | timestamp with time zone | required |
| status | text | required |
| reviewer_id | uuid | nullable |
| resolved_at | timestamp with time zone | nullable |
| resolution_code | text | nullable |

- `FOREIGN KEY (player_id, decision_id) REFERENCES decision(player_id, decision_id) ON DELETE CASCADE`

## audit_event

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| event_id | uuid | PK required |
| player_id | uuid | FK nullable |
| actor_id | uuid | nullable |
| action | text | required |
| reason_code | text | required |
| result | text | required |
| recorded_at | timestamp with time zone | required |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`

## badge

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| badge_id | text | PK required |
| crest_skill | smallint | FK nullable |

- `FOREIGN KEY (crest_skill) REFERENCES skill(skill_id)`

## badge_grant

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| badge_id | text | PK FK required |
| version | bigint | FK required |
| earned_on | date | required |
| proof_id | uuid | FK nullable |

- `FOREIGN KEY (badge_id) REFERENCES badge(badge_id)`
- `FOREIGN KEY (player_id, version) REFERENCES snapshot(player_id, version) ON DELETE CASCADE`
- `FOREIGN KEY (player_id, proof_id) REFERENCES decision(player_id, decision_id) ON DELETE CASCADE`

## connection

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| access_epoch | bigint | required |
| key_id | text | required |
| sealed_tokens | bytea | required |
| token_generation | bigint | required |
| expires_at | timestamp with time zone | required |
| refresh_until | timestamp with time zone | required |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`

## coverage

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| repo_id | bigint | PK FK required |
| source | text | PK required |
| starts_on | date | PK required |
| ends_on | date | required |
| state | text | required |
| cursor_value | text | nullable |
| last_success | timestamp with time zone | nullable |
| reason_code | text | nullable |
| checked_epoch | bigint | required |

- `FOREIGN KEY (player_id, repo_id) REFERENCES selection(player_id, repo_id) ON DELETE CASCADE`

## day_head

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| day | date | PK FK required |
| lane | text | PK FK required |
| version | bigint | FK required |

- `FOREIGN KEY (player_id, day, lane, version) REFERENCES day_lane(player_id, day, lane, version) ON DELETE CASCADE`

## day_lane

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| day | date | PK required |
| lane | text | PK required |
| version | bigint | PK FK required |
| reason_code | text | required |
| allocation | xp_vector | required |
| amount | bigint | stored nullable |

- `FOREIGN KEY (player_id, version) REFERENCES snapshot(player_id, version) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED`

## decision

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| decision_id | uuid | PK required |
| work_id | uuid | FK required |
| revision | integer | required |
| fix_key | text | required |
| reason_code | text | required |
| outcome | text | required |
| scored_at | timestamp with time zone | nullable |
| scoring_day | date | nullable |
| utc_offset_seconds | integer | nullable |
| actor_at | timestamp with time zone | nullable |
| independent | boolean | required |
| skill_mask | smallint | required |
| bug_fix | boolean | required |
| external_oss | boolean | required |
| classifier | text | required |
| decided_at | timestamp with time zone | required |

- `FOREIGN KEY (player_id, work_id) REFERENCES work(player_id, work_id) ON DELETE CASCADE`

## decision_head

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| work_id | uuid | PK FK required |
| decision_id | uuid | FK required |
| fix_key | text | FK required |
| outcome | text | FK required |

- `FOREIGN KEY (player_id, work_id, decision_id, fix_key, outcome) REFERENCES decision(player_id, work_id, decision_id, fix_key, outcome) ON DELETE CASCADE`

## equipment

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| skill_id | smallint | PK FK required |
| tier | text | FK required |
| revision | bigint | required |

- `FOREIGN KEY (player_id, skill_id, tier) REFERENCES form_grant(player_id, skill_id, tier) ON DELETE CASCADE`

## erasure

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| subject_tag | bytea | PK required |
| requested_at | timestamp with time zone | required |
| purged_at | timestamp with time zone | nullable |
| retain_until | timestamp with time zone | required |

## form

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| skill_id | smallint | PK FK required |
| tier | text | PK required |
| required_level | smallint | required |
| threshold | integer | required |

- `FOREIGN KEY (skill_id) REFERENCES skill(skill_id)`

## form_grant

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| skill_id | smallint | PK FK required |
| tier | text | PK FK required |
| version | bigint | FK nullable |
| earned_on | date | required |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (skill_id, tier) REFERENCES form(skill_id, tier)`
- `FOREIGN KEY (player_id, version) REFERENCES snapshot(player_id, version) ON DELETE CASCADE`

## installation

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| installation_id | bigint | PK required |
| account_id | bigint | required |
| status | text | required |
| checked_at | timestamp with time zone | required |

## installation_repo

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| installation_id | bigint | PK FK required |
| repo_id | bigint | PK FK required |
| allowed | boolean | required |

- `FOREIGN KEY (installation_id) REFERENCES installation(installation_id)`
- `FOREIGN KEY (repo_id) REFERENCES repository(repo_id)`

## job

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| job_id | uuid | PK required |
| player_id | uuid | FK nullable |
| repo_id | bigint | FK nullable |
| access_epoch | bigint | nullable |
| kind | text | required |
| dedupe_key | text | required |
| priority | smallint | required |
| state | text | required |
| due_at | timestamp with time zone | required |
| requested_at | timestamp with time zone | required |
| attempts | integer | required |
| fence | bigint | required |
| lease_owner | uuid | nullable |
| lease_until | timestamp with time zone | nullable |
| reason_code | text | nullable |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (player_id, repo_id) REFERENCES selection(player_id, repo_id) ON DELETE CASCADE`

## lane_source

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| day | date | PK FK required |
| lane | text | PK FK required |
| version | bigint | PK FK required |
| decision_id | uuid | PK FK required |

- `FOREIGN KEY (player_id, day, lane, version) REFERENCES day_lane(player_id, day, lane, version) ON DELETE CASCADE`
- `FOREIGN KEY (player_id, decision_id) REFERENCES decision(player_id, decision_id) ON DELETE CASCADE`

## oauth_attempt

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| state_digest | bytea | PK required |
| browser_digest | bytea | required |
| sealed_verifier | bytea | required |
| expires_at | timestamp with time zone | required |

## outbox

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| consumer | text | PK required |
| effect_key | text | PK required |
| version | bigint | FK nullable |
| created_at | timestamp with time zone | required |
| sent_at | timestamp with time zone | nullable |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (player_id, version) REFERENCES snapshot(player_id, version) ON DELETE CASCADE`

## player

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| github_id | bigint | required |
| handle | text | required |
| state | text | required |
| scoring_zone | text | nullable |
| history_floor | date | nullable |
| display_zone | text | required |
| access_epoch | bigint | required |
| input_revision | bigint | required |
| dirty_from | date | nullable |
| active_version | bigint | FK nullable |
| created_at | timestamp with time zone | required |

- `FOREIGN KEY (player_id, active_version) REFERENCES snapshot(player_id, version) DEFERRABLE INITIALLY DEFERRED`

## projection

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| policy_revision | bigint | required |
| version | bigint | FK required |
| access_epoch | bigint | required |
| input_revision | bigint | required |
| proof_at | timestamp with time zone | required |
| expires_at | timestamp with time zone | required |
| public_balances | xp_vector | required |
| streak | integer | required |

- `FOREIGN KEY (player_id) REFERENCES share_policy(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (player_id, version) REFERENCES snapshot(player_id, version) ON DELETE CASCADE`

## projection_badge

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| badge_id | text | PK FK required |

- `FOREIGN KEY (player_id) REFERENCES projection(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (badge_id) REFERENCES badge(badge_id)`

## projection_form

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| skill_id | smallint | PK FK required |
| tier | text | FK required |

- `FOREIGN KEY (player_id) REFERENCES projection(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (skill_id, tier) REFERENCES form(skill_id, tier)`

## projection_repo

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| repo_id | bigint | PK FK required |
| visibility_revision | bigint | required |

- `FOREIGN KEY (player_id) REFERENCES projection(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (player_id, repo_id) REFERENCES selection(player_id, repo_id) ON DELETE CASCADE`

## receipt

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| app_id | bigint | PK required |
| delivery_id | uuid | PK required |
| event_type | text | required |
| installation_id | bigint | nullable |
| repo_id | bigint | nullable |
| object_ref | text | nullable |
| received_at | timestamp with time zone | required |

## replay_checkpoint

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| version | bigint | PK FK required |
| day | date | PK required |
| balances | xp_vector | required |
| ship_days | integer | required |
| test_days | integer | required |
| active_window | bit(42) | required |
| last_active | date | nullable |
| last_run | integer | required |
| best_run | integer | required |

- `FOREIGN KEY (player_id, version) REFERENCES snapshot(player_id, version) ON DELETE CASCADE`

## repository

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| repo_id | bigint | PK required |
| visibility | text | required |
| visibility_revision | bigint | required |
| default_branch | text | nullable |
| checked_at | timestamp with time zone | required |

## request_key

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| action | text | PK required |
| request_id | uuid | PK required |
| request_digest | bytea | required |
| result_id | uuid | nullable |
| expires_at | timestamp with time zone | required |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`

## ruleset

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| version | text | PK required |
| classifier | text | required |
| timezone_release | text | required |
| published_at | timestamp with time zone | required |

## schema_migration

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| version | integer | PK required |
| file_name | text | required |
| checksum | text | required |
| applied_at | timestamp with time zone | required |

## selection

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| repo_id | bigint | PK FK required |
| installation_id | bigint | FK required |
| enabled | boolean | required |
| verified_epoch | bigint | required |
| verified_at | timestamp with time zone | required |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (installation_id, repo_id) REFERENCES installation_repo(installation_id, repo_id)`

## share_policy

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| public_id | uuid | required |
| revision | bigint | required |
| fields | text[] | required |
| confirmed_version | bigint | FK nullable |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (player_id, confirmed_version) REFERENCES snapshot(player_id, version) ON DELETE CASCADE`

## skill

Row-level security is off. Explicit role grants control access.

| Column | Type | Properties |
| --- | --- | --- |
| skill_id | smallint | PK required |
| code | text | required |
| class_id | text | required |

## snapshot

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| version | bigint | PK required |
| input_revision | bigint | required |
| access_epoch | bigint | required |
| job_id | uuid | required |
| rules | text | FK required |
| through_day | date | required |
| balances | xp_vector | required |
| player_xp | bigint | stored nullable |
| last_active | date | nullable |
| last_run | integer | required |
| best_run | integer | required |
| published_at | timestamp with time zone | required |

- `FOREIGN KEY (player_id) REFERENCES player(player_id) ON DELETE CASCADE`
- `FOREIGN KEY (rules) REFERENCES ruleset(version)`

## split_cursor

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| version | bigint | PK FK required |
| day | date | PK FK required |
| mask | smallint | PK required |
| next_index | smallint | required |

- `FOREIGN KEY (player_id, version, day) REFERENCES replay_checkpoint(player_id, version, day) ON DELETE CASCADE`

## work

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| work_id | uuid | PK required |
| repo_id | bigint | FK required |
| kind | text | required |
| object_ref | text | required |
| fingerprint | bytea | nullable |
| visibility_at_landing | text | required |
| default_branch_at_landing | text | nullable |

- `FOREIGN KEY (player_id, repo_id) REFERENCES selection(player_id, repo_id) ON DELETE CASCADE`

## work_alias

Row-level security is forced.

| Column | Type | Properties |
| --- | --- | --- |
| player_id | uuid | PK FK required |
| alias_key | text | PK required |
| work_id | uuid | FK required |

- `FOREIGN KEY (player_id, work_id) REFERENCES work(player_id, work_id) ON DELETE CASCADE`
