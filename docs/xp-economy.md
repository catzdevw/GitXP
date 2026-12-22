# GitXP • XP economy and level progression

**Phase 6 · v1-pilot.1 · Proposed for playtesting**

A developer who ships one useful change on Monday earns 20 XP. Splitting that change into ten commits, three pull requests or several repositories still earns 20. If a teammate independently reviews the work and the developer reviews somebody else's work, Monday is worth 40. The XP history lists every qualifying source, including work that added no more points.

[Rules and skill patterns](../economy/v1/rules.json) · [Offline calculation](../economy/v1/model.mjs) · [Tests](../economy/v1/test.mjs) · [Character rules](character-progression.md) · [Badges](../assets/badges/manifest.json)

## 1. What earns XP

Each account has four daily rewards across all repositories. An eligible contribution activates its reward once. Further examples of that activity can supply skill evidence and badge progress. There is no carryover.

| Daily reward | XP | Evidence required before credit |
| --- | ---: | --- |
| Ship | 20 | A linked human authors a meaningful change that first lands on the default branch by merged PR or direct push. Solo work qualifies. |
| Collaborate | 10 | A qualifying shipment is a merged PR with an independent human's substantive review on the accepted revision, or an earlier requested change demonstrably addressed before merge. Once per shipping day. |
| Review | 10 | The player reviews another author's eventually merged PR. Require a submitted, non-dismissed review with a concrete inline observation followed by an author reply or corresponding change. A bare approval or generic comment earns nothing. |
| Report | 5 | A human-authored issue describing reproducible behavior is explicitly closed by a different human's qualifying merged fix. Credit the reporter once. Self-closing, labels and duplicate reports do not qualify. |

**Daily XP = 20S + 10C + 10R + 5I**, where each indicator is 0 or 1, C ≤ S. Maximum 45 per scoring day, 315 across any seven scoring dates. The bonus is part of shipping. No second shipping award for the same patch. Reviewing and reporting require distinct evidence. One person cannot collect two roles on the same underlying fix. Where roles overlap, prefer ship, then review, then report.

- Count changes to behavior, data, usable visual assets, deployment, security, test coverage or substantive documentation. A small fix can qualify. File count, additions, deletions, programming language and hours online have no point value.
- Exclude empty, formatting-only, rename-only and generated-only changes. Filter vendored code, build outputs, lockfiles and sync mirrors. A dependency change can qualify through a meaningful manifest or configuration change.
- New branches, draft or unmerged PRs, comments, stars, forks, issue creation alone, workflow runs, tags and release publication earn 0. Releases may link to already rewarded changes. Tests and docs earn through the same shipping rule, including standalone work.
- Private and public contributions have equal value when permission and evidence are sufficient. AI assistance alone neither disqualifies work nor earns a bonus. Exclude autonomous bot activity. Require human attribution and responsibility for an accepted change.
- V1 credits the verified PR author or linked direct-commit author. Merging another person's PR is insufficient. Do not infer ownership from free-text signatures. Shared authorship and ambiguous squash authors need review before additional credit.

**Tradeoff.** A busy day eventually stops increasing the total. This limits the value of splitting work and simplifies cross-repository accounting. A solo shipping day earns 20. The collaboration bonus makes teamwork faster, so compare solo and team outcomes in the pilot.

## 2. Evidence, deduplication and dates

1. Normalize webhooks and imports to the same work records. The provider delivery ID handles retries. The award identity must survive a manual sync, import, repository rename, token rotation and account reconnect.
2. Use stable provider IDs for the actor and repository. Canonical work keys are repository ID + PR number for merged work, repository ID + commit SHA for direct landings, repository ID + PR number + reviewer ID for reviews and repository ID + issue number for reports. Keep all associated source event IDs. Never put event time, branch name, rule version or delivery ID into an award identity.
3. Resolve the landing before scoring. Associate merge, rebase, squash and push evidence with the PR. Suppress constituent commits and merge artifacts. Hold unresolved commit associations. Collapse duplicate work to the earliest eligible landing, even across dates. Reserve the same fix for only one eligible report per reporter.
4. Apply evidence gates first. For each actor, compare normalized changes with prior accepted work across forks and mirrors. Compare actual changes excluding generated noise, retaining semantically significant whitespace. Exact repeats, pure reversals and revert/reapply cycles earn zero. Hold fuzzy matches for review. Different work that shares a template can qualify. Do not use a client-supplied timestamp, email or commit message as proof.
5. Pin an IANA scoring zone at first sync. Use UTC when no zone is chosen. The example uses Asia/Manila. Display-zone changes never move XP. A scoring-zone migration requires a controlled replay and a single assignment for each event. Use calendar dates, even on 23- or 25-hour days.
6. Credit shipping and collaboration on the provider-observed landing date. Credit qualifying reviews on submission and reports on creation, only after the corresponding merge verifies them. For direct pushes lacking trustworthy landing time, hold the event. Author-specified commit dates and the import date are unsuitable substitutes.
7. Process authorized backfill in original date order, with the same caps. Preserve the last good snapshot on partial sync. Never award a full day for an incomplete or unverifiable import. Explain any gaps in coverage.

### Normalized input contract

The offline model consumes a complete set of reconciled records for **one player**. It illustrates the arithmetic after evidence assessment. It does not connect to GitHub or establish that a change is meaningful. In a service the trusted verifier must produce these fields. Never accept them from a browser.

| Field | Meaning |
| --- | --- |
| key, kind, at | Stable work key, ship / review / report, and scoring instant with explicit offset |
| verified | True only after ownership, landing, nontriviality, role and relationship checks. Missing means no award. |
| paths | Filtered eligible changes for shipping, or specific files substantively reviewed. Reports require no files. |
| independent | Verified independent reviewer on the shipment, or independent counterpart on a review or report. Exclude self, bots and confirmed related accounts. |
| bot, held, repeated, withdrawn | Any true value suppresses the record. An upstream decision log must explain which check failed. |
| actorAt | Optional timestamp of the player's own qualifying action. A maintainer's merge time does not establish when the author worked. |
| bugFix, externalOpenSource | Verified achievement evidence as defined below. Missing values default to false. |

The reference replay takes a local asOf date inclusive. Supply evidence known by that cutoff. Conflicting snapshots of one key must be reconciled upstream. The model intentionally rejects them instead of selecting a winner by arrival order.

## 3. The player and seven characters

Give the player the full amount of each daily reward. Allocate that same amount once across its supported skills. **Player total = sum of all seven skill balances + general XP.** Character XP is a breakdown of the player's total. Never add the two ledgers together.

| Character | Examples of eligible evidence |
| --- | --- |
| Frontend Mage | UI components, CSS, web views and original SVG artwork |
| Backend Knight | API handlers, controllers, services and workers |
| Database Golem | SQL, schema changes and migrations |
| DevOps Ranger | CI workflows, infrastructure and deployment configuration |
| Testing Alchemist | Test and spec files, test suites and end-to-end checks |
| Security Sentinel | Authorization, permissions, policy and security modules |
| Documentation Bard | Guides, Markdown and documentation directories |

Path patterns are provisional hints. First exclude noise, then match each retained path once in this order: documentation, testing, DevOps, security, database, frontend, backend. For example, an auth test trains Testing. A guide about SQL trains Documentation. Confirm the touched content supports the label. Hold or remove questionable skill evidence. A generic helper outside known directories has no automatic class. Keep ambiguous work in general XP if no stronger skill evidence exists.

**Splitting a reward**

- Ship uses the union of distinct verified skills across qualifying shipments that day. Collaboration uses only independently reviewed shipments. Review uses only the reviewed files. Report always awards general XP.
- Give each represented skill the integer quotient of the reward divided by the skill count. Distribute the remaining points one at a time in the table's order. For each account and exact skill set, start with the first skill, then continue where the previous split stopped. Advance by the reward amount modulo the skill count. No skill evidence means the whole reward is general.
- Process dates in order, then ship, collaboration, review, report. Rebuild cursors from prior history on corrections. Repeated files in a class never increase its weight. Adding a token file must fail the content check before classification.
- Show a provisional breakdown during the day. A later eligible file can redistribute skill XP without increasing the global total. Show the revised breakdown and why it changed.

**Example.** A reviewed shipment touching API, SQL and tests gives 20 + 10 XP. Together the two splits yield 10 Backend, 10 Database and 10 Testing. A separate review of a UI file adds 10 Frontend. A confirmed report on a third fix adds 5 general. The player gets 45, the characters share 40, and 5 stays general.

## 4. Level curve

Apply the same curve independently to the player and each character. All eight balances start at level 1 with zero XP. With L the current integer level:

- Cost of the next level = 20 + 4 × (L − 1).
- Total required for L = T(L) = 20 × (L − 1) + 2 × (L − 1) × (L − 2).
- Current level = largest L with T(L) ≤ XP. Use integer search, as in the model.
- Progress = floor(100 × (XP − T(L)) / (T(L + 1) − T(L))). Show the actual points remaining alongside the bar.

| Level | Total XP | Focused solo ship days | Appearance |
| ---: | ---: | ---: | --- |
| 1 | 0 | 0 | Initiate |
| 2 | 20 | 1 | Initiate |
| 5 | 104 | 6 | Initiate |
| 10 | 324 | 17 | Adept |
| 25 | 1,584 | 80 | Ascendant |
| 50 | 5,684 | 285 | Mythic |

The day estimates assume 20 XP to a single skill each active day. At 10 XP per day for that skill, Adept needs 33 days and Mythic needs 569. These are participation milestones, not assessments of professional ability.

Crossing a skill threshold unlocks all missing lower appearances for that class exactly once. Keep the equipped skin until the user changes it. Levels continue past 50. Mythic is the highest illustrated form in this pilot. Do not grant additional art or bonus XP at higher levels. Show a single level summary for large imports. Reserve evolution playback for a new form or a manual preview.

## 5. Achievements and consistency

Use the existing badge IDs and require positive eligible evidence. **All achievements are cosmetic.** No unlock, streak, equipped item, animation or repeated sync awards additional XP.

| Badge ID | Earn once when |
| --- | --- |
| first-blood | First eligible authored change lands, directly or through a PR. |
| code-warrior | Ship on 100 distinct scoring dates. |
| bug-slayer | Ship a verified fix for a pre-existing bug report. Require a causal link and independent confirmation by a reporter or maintainer. A label alone is insufficient. |
| open-source-hero | An independently reviewed PR lands in a public, openly licensed project outside the contributor's ownership or control. Exclude personal forks and mirrors. |
| night-owl | An eligible action by the player occurred at or after 22:00 or before 05:00 local time. Use verified actorAt only. No prompts, bonuses or pressure to stay up. |
| consistency-master | Have 30 active dates in any rolling 42-calendar-day window, inclusive. A five-day workweek can qualify. |
| quality-guardian | Ship eligible test changes on 50 distinct dates. Test reviews train Testing but do not count as shipping. |
| architect | Any one skill reaches 50. Player level alone is insufficient. |
| Seven class IDs | Each skill reaching 10 earns the matching class crest, from frontend-mage through documentation-bard. |

An active date earns at least one XP reward. Count an unbroken run of active dates for the live streak. If today is empty, yesterday's run stays visible until today ends. A missed full date resets the current run. Best run, XP and permanent cosmetics remain. Backfill can restore a run. Consistency Master is a separate rolling measure. No streak multiplier, paid freeze, daily penalty or negative XP.

## 6. Integrity and corrections

| Risk | Decision |
| --- | --- |
| Many commits, PRs or repositories in one day | One global shipping reward. Retain all eligible work links. |
| Changing branches, replaying webhooks or importing a second time | Collapse canonical work before grouping. A push and its PR cannot create two awards. |
| Empty edits, generated churn, copied patches or revert loops | Exclude confirmed noise. Hold uncertain cases without accusing the user. |
| Review trading or throwaway accounts | Require concrete feedback, independent actors and a merged outcome. For a pilot review queue, flag reciprocal-only pairs on at least 3 dates in 7 with no independent third-party evidence. Hold disputed bonuses and reviews, preserving legitimate base shipping. Provide a human appeal. |
| Skill padding by path names | Check content per skill and discard cosmetic touches. One verified skill gets one share regardless of file count. |
| Delayed merges, timezone changes or fabricated dates | Use trusted timestamps, a pinned zone and original daily caps. Recalculate affected history on verified corrections. |
| Splitting genuine work across many days | Still possible. Monitor low-substance repeated patterns and sample accounts for review. The cap bounds reward per date and cannot prove quality. |

Use an append-only ledger. Protect canonical evidence keys per actor and reward slots per actor, date and lane with transactional uniqueness. Store original evidence references, date, zone, skill split, version, eligibility reasons and a calculation revision. Bind version to the historic award, not the uniqueness key. Avoid storing raw diffs in the reward ledger.

- Publish activity as pending, credited, already counted, excluded or under review. An example explanation is “Ship reward already earned today. This PR added Documentation to today's split.”
- Settle daily breakdowns after the local day closes and sync completes. Grant badges and cosmetics on settlement. A late, verified change can reopen the date. Rebuild from the earliest affected day through today, post only signed differences, and atomically publish a new snapshot. Serialize concurrent replay per player. A retry with the same inputs must produce no adjustments or duplicate notifications.
- The reference model returns a recalculated candidate ledger. Production unlock records are the union of previously granted and newly earned items. Keep permanent cosmetics through ordinary corrections. Escalate proven fraud separately. Keep invalidated progress explainable. Do not silently revoke legitimate unlocks.
- On disconnect stop future sync. Permission loss alone is not fraud. Hide private source details and respect deletion choices. Show public aggregates and equipped cosmetics only with consent. For rebalancing, compare a trial version against history before deciding on an explicit migration.

## 7. Balance evidence

Run `node economy/v1/test.mjs` from the repository root. The test uses only Node built-ins. The [sample](../economy/v1/sample.json) takes the actual merge times, changed-file totals and one SVG and guide path per PR from GitXP [#1](https://github.com/catzdevw/GitXP/pull/1), [#2](https://github.com/catzdevw/GitXP/pull/2) and [#3](https://github.com/catzdevw/GitXP/pull/3). These are representative paths, not complete diffs. Assume the retained artwork and guides qualify and do not assume independent review. All three landed on December 22, 2026 in Asia/Manila. The pilot replay yields **20 XP, 10 Frontend and 10 Documentation**, one active day and First Blood. This is a scenario, not a live grant.

Synthetic replay over 52 weeks, five active weekdays per week, no weekends:

| Scenario | Total XP | Player level | Character results |
| --- | ---: | ---: | --- |
| Solo, frontend only | 5,200 | 47 | Frontend 47 |
| Solo, frontend and docs | 5,200 | 47 | Both 32 |
| Testing review only | 2,600 | 32 | Testing 32 |
| Daily maximum, seven shipping skills, test reviews and reports | 11,700 | 73 | Testing 39, other six 20 |

Three same-day PRs are insufficient for final tuning. Before launch, replay at least 12 weeks of opt-in activity across solo, team, review-heavy and documentation-heavy contributors. Compare level-10 timing, rate of reaching caps, general XP share, held and overturned decisions, and achievement timing by group. Review a sample of zero-credit work. Tune the configuration in a new version and rerun the same histories before publishing thresholds.

## GitHub integration references

- [Webhook delivery handling](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks)
- [Pull request metadata and changed files](https://docs.github.com/en/rest/pulls/pulls)
- [Reviews](https://docs.github.com/en/rest/pulls/reviews)
- [Issue and PR linking](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)

These references describe evidence sources. Eligibility, independence, pricing and the leveling curve are GitXP design choices.
