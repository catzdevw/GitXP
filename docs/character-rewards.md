# Phase 14 · Character progression and rewards

## Try it locally

Use the same database volume, OAuth redirect, origin, ports, and token key as [contribution synchronization](contribution-sync.md). The API and worker use one image. Apply migration 009 before starting the updated services.

```sh
docker compose build api
docker compose up --no-build --wait --wait-timeout 150
docker compose ps --all
```

The migration service should exit with code 0. A healthy API, worker and database are expected. For a checkout already running the previous build, sync once after midnight in the scoring zone. An open tab can be refreshed to load the new bundle.

1. Check **Today · provisional**. Repeated syncs of the same work must leave totals unchanged.
2. After the scoring day closes, click **Sync GitHub**. Check the settled-through date, then open **View rewards**. The first recap covers already settled work as well as newly settled work. A fresh account with one 20 XP ship day split evenly between two skills reaches player level 2. Both characters remain at level 1 with 10 XP each.
3. Choose a character in the recap to see its XP, level and unlocked forms. Use **Pause** or **Replay**. Reduced motion shows the final pose. **Activity** groups verified sources, XP and permanent badges by scoring date.
4. Open **Inventory**, select an unlocked form, equip it and reload. The dashboard, tour and profile use the saved appearance. Locked forms can be previewed. A newly unlocked form leaves the equipped look in place.

## Progression rules

The player balance sums seven skills and general XP. Each character uses its own skill balance. Entering level L costs `2 × (L − 1) × (L + 8)` cumulative XP. Eligibility, daily caps, streaks, corrections and permanent grants come from the [existing settlement rules](contribution-sync.md#processing-contract). Badges and cosmetic changes award no XP.

| Form | Skill level | Cumulative skill XP |
| --- | ---: | ---: |
| Initiate | 1 | 0 |
| Adept | 10 | 324 |
| Ascendant | 25 | 1,584 |
| Mythic | 50 | 5,684 |

The recap compares the current settled balances to the last acknowledged version. It includes unviewed grants across syncs, even if a later correction lowered XP. A correction can also shift points between skills with no net change to player XP. The recap can be replayed while its snapshot is current. Empty deltas produce no new prompt. Equipment and acknowledgement are per account across devices.

## Session API

Paths below are relative to `/api/v1`. Use the existing cookie, exact Origin and CSRF header on writes. Responses are private and uncached.

| Operation | Contract |
| --- | --- |
| GET `/me/overview` | Adds nullable `recap` with version, seen, player, party, general XP delta and badge IDs. Each XP change includes signed XP, previous level and new level. Party entries also identify the skill slot, class and newly granted tiers. |
| POST `/me/rewards/seen` | JSON `{"version":"8"}`. Returns 204 for the active version, including retries. A stale version returns 409 and cannot dismiss a newer recap. |
| GET `/me/characters/{class}` | Character plus four forms with thresholds, required levels, permanent ownership and earned dates. |
| PUT `/me/characters/{class}/equipment` | JSON `{"tier":"adept","expectedRevision":"1"}` and a UUID `Idempotency-Key`. Returns the current character. A matching retry within 24 hours leaves the revision unchanged. A key reused with another payload or a stale revision returns 409. Missing grants return 403. |
| GET `/me/badges` | All 15 catalog IDs with progress, target, unit and permanent earned date. An earned badge stays complete after corrections. |

The database resolves the owner from the session and locks the player for equipment edits. Clients cannot supply player IDs, XP, unlocks or award dates. Migration 009 adds two acknowledgement counters and reuses the request key table. Older snapshots, credentials and grants are preserved.

## Verification

Run `pnpm check` for the build, type checks and unit tests. The isolated Compose workflow exercises PostgreSQL publication, grants, signed-in API access, concurrent retries and cross-account rejection. With Python Playwright and Chromium installed, run `python tests/web_smoke.py` after building the web app. Its simulated HTTP responses cover the recap, reduced motion, saving equipment and reloading at 1440 px and 390 px. Live GitHub settlement remains a separate check.
