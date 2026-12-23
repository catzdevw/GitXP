# Phase 13 · GitHub contributions and XP

For the reward recap, permanent unlocks and wardrobe controls, see [character progression and rewards](character-rewards.md).

## Run the first import

1. Open [GitHub Apps](https://github.com/settings/apps), edit the development app, and open **Permissions & events**. Under repository permissions, keep Metadata and set **Contents**, **Pull requests** and **Issues** to **Read-only**. Save. Webhooks can stay disabled.
2. Have the installation owner [approve the updated permissions](https://docs.github.com/en/apps/using-github-apps/approving-updated-permissions-for-a-github-app). Keep the installation limited to the repositories intended for the pilot. The worker reads diffs and discussion text in memory for the selected repositories.
3. Keep the existing ignored `.env`, volume, OAuth callback and token key. From the repository root, run the commands below. Migration 008 adds sync state and owner-scoped functions without resetting accounts. The worker uses the same key as the API to open stored tokens. It receives neither the GitHub client secret nor the auth database password.

```sh
docker compose build api
docker compose up --no-build --wait --wait-timeout 150
docker compose ps --all
```

4. Open the configured origin. For a host using port 3001, use [localhost:3001](http://localhost:3001) and keep the callback at `http://localhost:3001/api/v1/auth/github/callback`. Confirm the selected repositories. Choose **Sync GitHub**. Leaving the page is safe. The next visit resumes status polling.
5. Open **Activity** and expand the verified sources. Check that repeated imports do not increase XP. Compare one merged PR with the default branch, its landing date in the scoring zone and its changed files. Work from today appears separately until a successful sync after local midnight.

## Processing contract

The first selection pins the IANA zone and history floor at 89 dates before selection. A manual sync covers all selected repositories. After the first successful import, returning on a later scoring date schedules a refresh. Subsequent runs overlap the last three settled dates, include newly updated PRs and issues, and retain older decisions. The first sync after a week or a scope change rechecks the full window. This is pull-based. There is no always-on webhook listener or clock-triggered import while the user is away.

The worker claims one job with a renewable 90-second lease. It checks the linked numeric user, installation, repository IDs, branch and access epoch, follows GitHub pagination and repeats discovery before publication. Tokens stay server-side. Repository names, files, patches, issue bodies, review text and provider URLs are excluded from the persisted evidence. The store keeps IDs, normalized patch digests, skill masks, timestamps and reasons. Access changes fence stale work. Previously settled sources outside the selection stay frozen. The API checks live access before returning a source link.

| Reward | Daily cap | Qualifying evidence |
| --- | ---: | --- |
| Ship | 20 | Authored default-branch merge or verified direct landing with a substantive text change |
| Collaborate | 10 | Independent inline review on an accepted revision or supported evidence of an addressed request |
| Review | 10 | Inline observation on another author's merged change followed by an author reply before merge |
| Report | 5 | Reproducible issue closed by a distinct human's verified PR merge, credited to the original report day |

GitHub [repository activity](https://docs.github.com/en/rest/repos/repos#list-repository-activities) supplies direct landing times. Comparisons, linked authors and [commit associations](https://docs.github.com/en/rest/commits/commits#list-pull-requests-associated-with-a-commit) suppress merge artifacts. The importer also checks [PR files](https://docs.github.com/en/rest/pulls/pulls#list-pull-requests-files), reviews, comments and [issue timelines](https://docs.github.com/en/rest/issues/timeline). GitXP identifies a merged PR by repository and PR number. For report credit, the issue’s closing commit must point to one merged PR and match the merged event on its timeline. GitXP never substitutes the PR head for that commit. Review dates use submission time. The worker evaluates one role per fix in ship, review, report order. A shipment can also qualify for collaboration.

Daily caps span all repositories. An unordered patch and its exact reversal share a digest. The replay allocates each reward once across the distinct verified skills in roster order, rotating integer remainders for each skill set. Reports and unclassified changes go to general XP. The player total is the sum of all eight buckets. Only closed days publish. Corrections append decisions and changed lanes, including zero withdrawals. The publisher recalculates streaks and balances and grants missing badges and forms in one transaction. Corrections preserve cosmetics and never auto-equip a form.

## Private API

Use the session cookie and existing write protections in [GitHub authorization](github-auth.md). No browser request can submit XP, skill labels, author IDs or scoring dates.

| Operation under `/api/v1` | Result |
| --- | --- |
| `POST /syncs` | Empty body, exact Origin, CSRF token and UUID Idempotency-Key. Returns 202 with a sync document and Location. Reuse the key for an identical retry within 24 hours. Five new requests per minute per player. Concurrent requests coalesce. |
| `GET /syncs/{id}` | Owner-only phase, coverage, blocker, last success and polling interval. Stop when `pollAfterSeconds` is null. |
| `GET /me/overview` | Last sync, today's provisional allocations, settled balances, streaks, badge dates and progress counters. An absent snapshot means no successful settlement. |
| `GET /me/activity` | Latest 30 scoring dates grouped by day and reward. Pass `nextCursor` as `cursor` for older dates. Withdrawals show zero. |
| `GET /me/activity/{decisionId}/source` | Checks current GitHub grants and returns a source URL or an unavailable response. |

## Recovery and pilot limits

- Missing access or an expired grant leaves published totals in place. Check installation permissions, reconnect the same GitHub identity if prompted, then retry.
- For an incomplete history message, check `docker compose logs --since 30m --tail 40 worker` for `Sync paused`. Only `github_rate_limited` confirms a quota delay. `github_unavailable` can indicate a failed request or unexpected response. Wait for automatic retries to finish before using **Sync GitHub** again.
- Rate limits and transient provider failures receive bounded retries. Failed scans discard staged evidence. The UI shows the blocking source and interval when known. A scan is limited to 600 requests and each catalog traversal to 40 pages. A truncated comparison, multi-page commit detail or PR at the 3,000-file boundary stops publication. Try a smaller selection. A single very large repository can exceed these limits.
- The verifier uses conservative heuristics. Generated paths, whitespace-only edits and empty patches cannot earn XP. Binary-only changes and ambiguous direct commits can be held. GitHub may lack older push evidence. Commit dates are never substituted. Branch history uses the currently reported default branch. Reports need a matching closing commit. A bare approval, fuzzy similarity or unrelated issue closure cannot prove a qualifying review, duplicate or fix. Human adjudication and fuzzy abuse detection are still outside this pilot.
- Run `pnpm check` and `python tests/web_smoke.py` with Chromium. CI uses disposable PostgreSQL, a real Nest server and an injected GitHub provider. Use the live checklist above separately before rollout.
