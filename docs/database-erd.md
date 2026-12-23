# GitXP — PostgreSQL relationships

These six views cover all 47 foreign keys. Read each link from referenced table to referencing table. Optional links include global jobs, starter grants and the active snapshot pointer. The four independent tables are oauth_attempt, receipt, erasure and schema_migration. The [database guide](database.md) explains transaction boundaries. See the [column dictionary](database-columns.md) for key order, types and constraints.

### 1. Identity and account access

The player UUID anchors private records. The GitHub subject survives renames. OAuth attempts expire before an account exists. Erasure tags intentionally survive account deletion without a player foreign key.

```mermaid
erDiagram
    player ||--o| connection : "has"
    player ||--o{ app_session : "has"
    player ||--o{ request_key : "has"
    player |o--o{ audit_event : "has"
```

### 2. Repository permissions and jobs

A selection requires an installation grant. An enabled selection still needs a live installation, current access epoch and matching permissions. Global routing and repair jobs can have no player. Receipts use their own delivery key.

```mermaid
erDiagram
    installation ||--o{ installation_repo : "has"
    repository ||--o{ installation_repo : "has"
    player ||--o{ selection : "has"
    installation_repo ||--o{ selection : "has"
    selection ||--o{ coverage : "has"
    player |o--o{ job : "has"
    selection |o--o{ job : "has"
```

### 3. Work and evidence

A work item has many decisions over time. Its head selects one revision. Only one eligible head per player and underlying fix can be active. Appeals retain the exact challenged decision.

```mermaid
erDiagram
    selection ||--o{ work : "has"
    work ||--o{ work_alias : "has"
    work ||--o{ decision : "has"
    decision ||--o| decision_head : "has"
    decision ||--o{ appeal : "has"
```

### 4. Settlement and replay

One snapshot can publish many changed lanes. A day head chooses one version per date and lane. Each changed lane carries nine adjustment rows. The optional player pointer selects only a snapshot belonging to that player.

```mermaid
erDiagram
    player ||--o{ snapshot : "has"
    ruleset ||--o{ snapshot : "has"
    snapshot |o--o| player : "is current for"
    snapshot ||--o{ day_lane : "has"
    day_lane ||--o| day_head : "has"
    day_lane ||--o{ lane_source : "has"
    decision ||--o{ lane_source : "has"
    day_lane ||--o{ adjustment : "has"
    snapshot ||--o{ replay_checkpoint : "has"
    replay_checkpoint ||--o{ split_cursor : "has"
    player ||--o{ outbox : "has"
    snapshot |o--o{ outbox : "has"
```

### 5. Characters and achievements

Form grants are unique by player, skill and tier. Equipment references that full key. Seven starter forms exist before the first snapshot. Badge grants can point to a proof or rely on aggregate progress.

```mermaid
erDiagram
    badge ||--o{ badge_grant : "has"
    snapshot ||--o{ badge_grant : "has"
    skill ||--o{ form : "has"
    skill |o--o| badge : "has"
    player ||--o{ form_grant : "has"
    form ||--o{ form_grant : "has"
    snapshot |o--o{ form_grant : "has"
    decision |o--o{ badge_grant : "has"
    form_grant ||--o| equipment : "has"
```

### 6. Consent and public output

The projection is a separately computed public replay. A player can have one policy and one active projection. A projected badge or form must exist in the catalog. A projected repository must also belong to the player’s selection.

```mermaid
erDiagram
    player ||--o| share_policy : "has"
    snapshot |o--o| share_policy : "has"
    share_policy ||--o| projection : "has"
    snapshot ||--o| projection : "has"
    projection ||--o{ projection_repo : "has"
    selection ||--o{ projection_repo : "has"
    projection ||--o{ projection_badge : "has"
    badge ||--o{ projection_badge : "has"
    projection ||--o{ projection_form : "has"
    form ||--o{ projection_form : "has"
```
