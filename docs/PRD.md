# GitXP — Product requirements document

**V1 • Phase 7 • Draft for product and engineering review • 22 December 2026**

GitXP turns eligible GitHub work into an explainable RPG profile. A developer can trace a reward to the work behind it, see which skills grew, choose an appearance and decide what to share.

**Reading guide.** Sections 1–3 cover scope and journeys. Sections 4–7 specify rewards and artwork. Sections 8–11 cover trust, measurement, launch tests and decisions. The document applies to a proposed product. It does not assert that a live service exists.

## 01. Product promise and release scope

**The problem.** A contribution count tells developers how often they were active. It leaves them to reconstruct what they practiced, whether reviews and documentation mattered, and how a month of work changed their skills.

**The V1 promise.** Keep coding on GitHub. Return to GitXP to see a trustworthy account of what changed. Every point should have an explanation, every cosmetic should have an unlock condition, and every public detail should be intentional.

### Who should benefit

| User | Need | Successful outcome |
| --- | --- | --- |
| Learner or solo builder | Recognize progress without a team | A solo fix earns credit. The learner sees the next achievable milestone. |
| Team contributor | Understand a mixed change | A feature spanning API, data and tests advances three classes without multiplying XP. |
| Reviewer or maintainer | Receive credit beyond authored code | A qualifying review earns XP and names the skill practiced. |
| Profile visitor | Understand a shared snapshot | See the owner's selected progress without access to source work. |

### Release boundary

**P0 • Required for V1.** GitHub identity, authorized sync, source-linked activity, seven skill balances, player and character levels, 15 achievements, streaks, wardrobe, private settings, optional public profile and share card. All P0 journeys must work with static assets.

**P1 • Enhancement.** Ambient character motion, spells, reward overlays and animated evolution can follow the functional journeys. Static art and text must convey the same outcome.

**Deferred.** V2 adds quests, campaigns and bosses. V3 adds friends, guilds and leaderboards. V4 may add opt-in AI insights. V1 excludes a shop, tradable rewards, paid boosts, extra classes and new art for levels 75 and 100.

**Product principle.** XP describes verified participation. It must never be presented as an assessment of code quality, job readiness or employee performance.

## 02. The experience from sign-in to sharing

**Happy path.** Discover GitXP → authorize GitHub → review access → sync → inspect progress → equip a cosmetic → optionally share → return after more work.

### Required surfaces

| ID and surface | What the user can do | Required feedback |
| --- | --- | --- |
| F01 • Landing | See a sample character, reward calculation and privacy summary. Continue with GitHub. | Declining authorization returns to a usable landing page. No account is created. |
| F02 • Onboarding | Confirm identity, permitted repositories, history coverage and scoring zone. Start the first sync. | Explain skipped data and private defaults before importing. |
| F03 • Overview | Inspect player level, total XP, today's four rewards, streak, seven characters and latest change. | Show last successful sync, coverage, pending work and a retry or reconnect action. |
| F04 • Activity | Filter by date, outcome or skill. Expand a reward and inspect all eligible sources. | Explain points, split, original date, rule version, adjustments and zero-credit outcomes. |
| F05 • Characters | Open a skill, inspect contributors, preview locked forms and equip unlocked ones. | Show current XP, points remaining, exact unlock level and equipped appearance. |
| F06 • Achievements | Browse all 15 badges and inspect progress. | Show criteria, earned date and evidence, or explain what remains. |
| F07 • Public profile | Choose fields, preview the visitor view, publish, share a card and unpublish. | Confirm the live audience and which information is hidden. |
| F08 • Settings | Check connection, refresh, review permissions, disconnect, sign out or request deletion. | Explain consequences before confirmation. Give a recovery path for expired access. |

### First-session example

A new developer imports three qualifying changes to frontend art and documentation made on the same day. The overview shows **20 player XP, level 2, one active date and First Blood** after settlement. Both characters have 10 XP and remain at level 1. Activity lists all three sources under one reward. The profile remains private.

## 03. Account, sync and evidence

**F01–F03 • Identity.** Validate the OAuth callback and establish a server-managed session. Link one player to the stable GitHub account ID. A rename or reconnection must recover the existing profile. Reject mismatched callbacks without linking accounts. Request only permissions needed for user-selected features.

### Sync states and recovery

| State | Required behavior |
| --- | --- |
| First import | Explain scope, start progress reporting and allow safe navigation away. Returning resumes the same operation. |
| Complete, no activity | Show level 1, zero XP and Initiate art. Distinguish no eligible work from missing access. Offer scoring examples. |
| Returning or manual refresh | Load the saved snapshot immediately. Schedule incremental updates and permit manual sync. Combine overlapping jobs. |
| Partial, delayed or rate-limited | Retain prior settled totals and show affected coverage, last success and next action. Keep incomplete dates provisional. |
| First import fails | Show a retryable error with no fabricated totals or badges. A second failure must preserve any verified work. |
| Revoked or disconnected | Stop collection, cancel pending access and hide inaccessible evidence. Offer reconnection without duplicating progress. |

### What becomes a reward

**F04 • Evidence.** Associate the player, repository and source work before scoring. Reconcile merge, squash, rebase, push and import evidence into one shipment. A PR's constituent commits and merge commit cannot pay again. Use a direct commit only when it is a distinct, verifiable landing.

**Dates.** Pin an IANA scoring zone on first sync. Use UTC if none is chosen. Score shipping and collaboration on the trusted default-branch landing date. Credit an eligible review on submission and a confirmed report on creation, only after the qualifying merge. Use the original dates during backfill. Changing the display zone cannot move XP.

**Feedback.** Distinguish pending, credited, already counted, excluded and under review. For example, “You already earned today's shipping reward. This change added Documentation to the split.” Provide a route to challenge a held or incorrect decision.

## 04. Daily XP and skill allocation

**F03–F04 • Pilot v1-pilot.1.** Four rewards apply once per account per local scoring day across all repositories. The maximum is **45 XP per day**. The amounts are proposed for testing.

| Reward | XP | Required evidence |
| --- | ---: | --- |
| Ship | 20 | An attributable, meaningful human-authored PR or direct change lands on the default branch. Solo work qualifies. |
| Collaborate | 10 | A qualifying shipment receives substantive independent review on the accepted revision or addresses an earlier requested change. Requires Ship. |
| Review | 10 | Review another author's eventually merged PR. A concrete inline observation receives a reply or corresponding change. Exclude dismissed reviews and bare approvals. |
| Report | 5 | A reproducible issue is explicitly closed by a different human's qualifying merged fix. |

Daily XP = 20 × Ship + 10 × Collaborate + 10 × Review + 5 × Report. Each indicator is zero or one. A person cannot claim multiple roles on one fix. Prefer Ship, then Review, then Report. Collaboration supplements Ship.

### One balance, seven allocations

1. Filter noise before classifying content. For each reward, count distinct supported skills once each. Ship uses all qualifying shipments, Collaborate uses the independently reviewed subset and Review uses files substantively reviewed.
2. Split each amount evenly using whole points. For leftovers, cycle through the class order in section 5, resuming where the previous allocation for that exact skill set stopped. Process dates and reward rows in the order above.
3. Report and eligible work with no supported skill go to general XP. **Player XP = general XP + the seven skill balances.** Never add the character balances a second time.
4. An additional change can redistribute provisional skill XP. Explain changes, settle after complete sync and preserve history when later evidence changes a result.

### Worked example

A reviewed shipment touches an API, SQL and tests. Ship and Collaborate together allocate **10 XP to each**. A separate UI review adds 10 Frontend XP. A confirmed report on a third fix adds 5 general. The result is **45 player XP = 40 skill XP + 5 general XP**. Replaying the same sources adds zero.

## 05. Characters, levels and wardrobe

**F05 • Independent progress.** One player and seven skill characters start at level 1 with zero XP. Each character uses its own balance. The player uses the total. A global level milestone cannot unlock a character form.

| Character | Skill evidence | Signature cue |
| --- | --- | --- |
| Frontend Mage | UI, components, CSS, original SVGs | Violet hat and crystal staff |
| Backend Knight | APIs, handlers, controllers, services | Blue visor and check shield |
| Database Golem | SQL, schemas, migrations | Jade core and stone fists |
| DevOps Ranger | CI, infrastructure, deployment | Orange hood and bow |
| Testing Alchemist | Tests, specs, end-to-end checks | Goggles and elixirs |
| Security Sentinel | Access control, policy, authentication | Crimson lock shield |
| Documentation Bard | Guides and technical documentation | Teal quill and book |

Classify a retained path once. Apply documentation, testing, DevOps, security, database, frontend, then backend precedence. An authentication test trains Testing. A guide about SQL trains Documentation. Reject token touches and use general XP when the evidence is ambiguous.

### Pilot curve

**Next level cost** = 20 + 4 × (L − 1). **Total for level L** = T(L) = 2 × (L − 1) × (L + 8). Use the largest L with T(L) ≤ XP. Display floor(100 × (XP − T(L)) / (T(L + 1) − T(L))) percent and the exact remaining points.

| Form | Skill level | Total skill XP | Solo days at 20 XP |
| --- | ---: | ---: | ---: |
| Initiate | 1 | 0 | 0 |
| Adept | 10 | 324 | 17 |
| Ascendant | 25 | 1,584 | 80 |
| Mythic | 50 | 5,684 | 285 |

Unlock every crossed form once, including during backfill. Preserve the equipped form across level changes, corrections and sessions. Block locked equipment on the server. Cosmetics grant no score advantage. Levels may rise beyond 50 while Mythic remains the highest V1 appearance.

## 06. Achievements and consistency

**F06 • Collection.** The pilot defines eight milestones and seven class crests. Show earned and locked states, exact criteria, progress, and an earned date with private source details where available. Each badge is permanent, unique per player and worth zero additional XP.

| Milestone | Award condition |
| --- | --- |
| First Blood | The first eligible authored change lands, directly or through a PR. |
| Code Warrior | Ship on 100 distinct scoring dates. Commit count is irrelevant. |
| Bug Slayer | Ship a verified fix linked to a pre-existing bug with independent reporter or maintainer confirmation. A label alone is insufficient. |
| Open Source Hero | Land an independently reviewed PR in a public, openly licensed project outside the contributor's control. Exclude mirrors and personal forks. |
| Night Owl | A verified action by the player occurs from 22:00 inclusive to 05:00 exclusive in the scoring zone. A maintainer's merge time is insufficient. |
| Consistency Master | Earn XP on 30 dates in a rolling window of 42 calendar days. |
| Quality Guardian | Ship test improvements on 50 distinct dates. Reviewing tests alone does not count as shipping. |
| Architect | Any one skill reaches level 50. Overall player level alone is insufficient. |

**Class crests.** Award the matching crest when Frontend Mage, Backend Knight, Database Golem, DevOps Ranger, Testing Alchemist, Security Sentinel or Documentation Bard independently reaches level 10. One qualifying character earns one crest.

### Live streak versus the consistency badge

A positive reward makes that local date active. The current streak counts consecutive active dates. Yesterday's run stays visible until today ends. A missed full day resets the current run. Preserve the best run, earned items and XP. A verified late import can restore a run.

A developer working Monday through Friday for six weeks earns Consistency Master with a best streak of five days. Never send a prompt asking someone to work late, impose a missed-day penalty or offer paid streak protection.

**Presentation.** Summarize bulk imports in one message. Let users inspect each unlock and replay its animation individually. Reopening the dashboard must not grant or announce the same item again.

## 07. Visual identity and motion

**Pixel Flame** is the product mark. Keep the two embers, orange body, gold face, dark eyes and custom GitXP lettering. Use the logo variants for their intended backgrounds. Reserve the seven character palettes for skill identity.

### Inventory and intended use

| Collection | Coverage | Product use |
| --- | --- | --- |
| Brand | 15 vector logo variants plus icons and tokens | Sign-in, navigation, profile and share card |
| Characters | 7 classes × 4 forms = 28 SVGs | Skill list, detail, wardrobe and equipped public appearance |
| Badges | 8 milestones + 7 crests = 15 SVGs | Collection, achievement detail and selected public highlights |
| Interface | 4 crystals, 4 frames, 4 flames, 4 progress layers, 7 skill icons, 6 inventory items and 4 effects = 33 | Feedback and progress. Inventory drawings do not introduce a store or consumable economy. |
| Motion | 28 forms × 4 actions + 21 adjacent transitions = 133 clips | Optional feedback, character previews and celebrations |

### Presentation rules

Use Midnight #101126 and Paper #FFFFFF for primary surfaces, Flame #FF701F for dark-theme accents, Ember #B63D08 on white, Core #FFCC46 for highlights and Portal #5944BD for secondary accents. Use Space Grotesk for headings, Inter for copy and monospace for statistics. Supply system fallbacks.

Keep character canvases square and preserve the ground line when changing forms. Use labels at small sizes and at least 128 px for wardrobe comparison. Put reward effects behind the subject. Clip progress fills to the percentage and pair them with a numeric value.

### Motion triggers

Idle loops for 4 seconds. A deliberate character preview plays 2 seconds of class magic. Confirmed XP plays a 2-second crystal effect. Level-up takes 2.5 seconds and evolution takes 3 seconds. Crystal count is illustrative. Combine coincident rewards into one summary and prioritize evolution over level-up over collection. Mythic has no next form.

Reduced motion must show a still and the same text result. Let users skip celebrations, pause loops and replay previews. Motion failure must never block navigation, ledger updates or equipping.

## 08. Trust, sharing and abuse controls

**F07 • Private by default.** The proposed sharing policy lets users explicitly publish a profile and choose which identity, totals, classes, equipped forms, streaks and badges appear. Show the exact visitor preview before publishing. Never include repository names, paths, issue text, raw events, timestamps or source links in public output.

Apply one visibility policy to profiles, generated cards and cached previews. Unpublishing must revoke live access and invalidate hosted copies. Explain that recipients may retain downloaded images. Private work contributes to the owner's progress on equal terms. Exclude private-derived data from public totals unless explicitly authorized and independently filterable.

**F08 • Owner controls.** Keep provider credentials server-side, request minimum permissions, restrict records to their owner and omit secrets and source content from analytics. Enforce owner checks on every private request. Signing out ends the session. Disconnecting stops ingestion. Confirm deletion separately and disclose what data will be removed. Require resolution of retention and identity recovery before a public pilot.

### Fairness and reliability requirements

| Failure or abuse | Required outcome |
| --- | --- |
| Duplicate or reordered data | Canonicalize work across retries, branches, imports and reconnects. Enforce one award per player, date and reward type. |
| Volume or copied work | Ignore volume, stars, comments, drafts, tags, releases, bot activity, generated churn, formatting-only edits, empty changes, copies and pure revert/reapply cycles. |
| Review trading | Require independent actors and substantive feedback. Hold disputed rewards for review. Do not penalize legitimate solo work merely because a pair is flagged. |
| Uncertain evidence | Explain what is missing. Provide an appeal path. Only a trusted verifier can mark evidence eligible. |
| Corrections | Keep original source references, zone, rule version, allocation and reason. Replay chronologically from the earliest affected date. Record signed differences, then publish one coherent snapshot. |
| Asset or network failure | Serve the last settled snapshot with a freshness label. Preserve explanations and usable controls when an image or effect fails. |

**Accessibility.** Support keyboard operation, visible focus, meaningful labels and status announcements. Do not rely on color or motion alone. Verify legibility, reflow and contrast in both themes.

## 09. Measuring a successful pilot

**Primary question.** Do developers return to inspect progress from new verified work, and can they explain the result? Counting raw commits or time spent in GitXP would reward the wrong behavior.

### Proposed measures

| Measure | Definition and decision |
| --- | --- |
| Weekly engaged contributors | Distinct players with eligible activity and a subsequent progress view that week. Separate automatic sync from deliberate visits. |
| Activation | Share of newly linked accounts reaching a settled dashboard in 24 hours. Split successful empty accounts from failures and accounts with XP. |
| Reward comprehension | In a task test, can the user identify why they earned a reward, where the points went and why another PR added zero? |
| Week-four return | Activated players revisiting progress after new settled work on days 22–28, divided by the full activated cohort with 28 days of observation. |
| Fairness | Compare days to Adept, cap frequency, general XP share, zero-credit decisions, holds and successful appeals across work patterns. |
| Safety | Track duplicate award incidents, access violations, share-card leaks, stale snapshots, failed syncs and missing unlocks. |

Use pseudonymous account IDs, coarse cohorts, event names, outcomes and timing. Record connection, sync completion, reward explanation viewed, wardrobe equip, badge viewed and visibility change. Do not capture code, raw diffs, repository or issue names, tokens or private URLs.

### Current evidence and limits

The pilot replay of GitXP PRs #1–3 uses actual merge dates and representative SVG and guide paths. Across 84 files on one date, assuming qualifying work and no independent review bonus, the result is 20 XP. This example tests daily consolidation. It cannot establish a fair curve for every contributor.

In synthetic 52-week histories with five active weekdays per week, solo shipping earns 5,200 XP and player level 47. An even two-skill split produces level 32 in each. Review-only activity earns 2,600 XP and level 32. Earning all four rewards produces 11,700 XP and level 73.

**Proposed pilot gates.** At least 8 of 10 participants should explain a capped reward unaided. In a test with an existing snapshot, target a usable overview within 2 seconds at p95 and a visible sync status within 1 second of a manual request. Measure provider wait separately. These are proposed targets, not measured results.

**Before committing to the curve**, replay at least 12 weeks of opt-in history from solo, team, reviewer and documentation-heavy contributors. Examine disputed cases and compare alternative scoring versions on the same records. Set adoption targets after establishing a baseline.

## 10. V1 acceptance and release gates

**Release rule.** Every P0 scenario below must pass against the integrated product. Existing artwork, offline tests and prototypes alone do not establish product readiness.

| Test | Given and when | Expected result |
| --- | --- | --- |
| A01 • F01–02 | Deny authorization, then submit a mismatched callback. Sign in correctly twice. | No account or session from failures. One account and one linked identity after success. |
| A02 • F02–03 | Import an empty repository, then simulate a failed first sync. | Distinct empty and error states. A failure never invents zero progress. |
| A03 • F03–04 | Deliver one merged PR, its push and a retry concurrently. Reconnect and replay. | One shipment. Without other evidence, 20 XP, one active date and First Blood once. |
| A04 • F03–04 | Run the section 4 mixed example, then add 500 qualifying shipments that day. | Initial split totals 45. Total remains 45. Explain any skill redistribution. |
| A05 • F04 | Submit repeated patches, held work, self-reviews, bot-only work and a bare approval. | Zero XP from those records. State the reason and provide a review path where appropriate. |
| A06 • F05 | A skill moves from 323 to 324 XP. A later import crosses 25 and 50. | Adept and crest once, then Ascendant, Mythic and Architect once. Existing equipment persists. |
| A07 • F05–06 | Reach global level 50 with every class below 50. Attempt to equip Mythic. | No Architect badge or Mythic grant. Reject the equip request. |
| A08 • F06 | Six five-day weeks, then a missed date, then a verified late import. | Consistency badge persists. Recompute current and best streaks on the scoring calendar. |
| A09 • F07 | Open a private profile, publish selected fields, then unpublish. Check a visitor and a cached card. | Only consented fields appear while published. No live access after withdrawal. |
| A10 • F08 | Disconnect during sync, revoke access and reconnect with the same identity. | Stop ingestion, protect old evidence and reconcile without duplicate awards. |
| A11 • All | Use keyboard only, reduced motion, missing images and narrow layouts. | Complete all core journeys and read scores, states and unlocks without effects. |
| A12 • F04–06 | Withdraw invalid evidence and repeat the correction twice. | Apply the difference once. Updated totals reconcile and ordinary corrections preserve granted cosmetics. |

## 11. Decisions for architecture

**Recommended next step.** Prototype one end-to-end journey from a real authorized PR to a settled reward, a visible character change and an explanation. Replay the same event and revoke access before expanding to the remaining sources.

### Decisions still required

| Owner role | Decision | Evidence needed |
| --- | --- | --- |
| Product and engineering | GitHub authorization model, repository selection, initial history window and refresh cadence | Demonstrate least-privilege access, coverage and recovery with public, private and restricted repositories. |
| Engineering | Verify direct pushes, squash associations, meaningful changes and independence | Compare supported evidence with ambiguous examples. Hold unsupported cases with a visible reason. |
| Product | Daily caps, eligibility, night-time badge, skill split, streak window and level cost | Replay diverse histories and interview users about surprising results. |
| Product and privacy | Public field defaults, private-derived aggregates, retention, deletion, reconnect and zone migration | Approve a data lifecycle and test the visitor view after each change. |
| Design and engineering | Motion delivery, performance budgets and accessibility | Measure static and animated paths on representative devices. Choose fallbacks before enabling effects. |
| Operations | Appeals, reviewer access and response targets | Assign accountable reviewers and document escalation, correction and rollback procedures. |

### Release sequence

1. **Evidence prototype.** Verify an authorized landing and its explanation. Confirm replay and permission failure behavior.
2. **Private pilot.** Include all seven skills and 15 badges. Validate settlement, appeals and the proposed metrics with opt-in users. Keep sharing disabled until privacy checks pass.
3. **V1 release.** Enable opt-in profiles and cards only after P0 acceptance, no unresolved duplicate grants or private disclosures, and a tested rollback to the last valid snapshot. Pause new awards on integrity failures. Never erase the ledger to recover.

### Source register • 22 December 2026

**Merged into main.** [User flow](user-flow.md), [progression](character-progression.md), [character assets](character-asset-guide.md), [Pixel Flame](brand-identity.md) and [badge catalog](achievement-badges.md).

**Under review.** [PR #4 • Interface artwork](https://github.com/catzdevw/GitXP/pull/4), [PR #5 • Motion](https://github.com/catzdevw/GitXP/pull/5) and [PR #6 • XP pilot](https://github.com/catzdevw/GitXP/pull/6). Reconcile any changes before implementation. This PRD defines product behavior and leaves stack, service topology and database schema to later phases.

## Visual appendices

### A. Character evolution

![Seven classes across the Initiate, Adept, Ascendant and Mythic forms](../assets/characters/roster-preview.svg)

### B. Achievement collection

![Eight milestone medals and seven class crests](../assets/badges/roster-preview.svg)

### C. Interface assets

[Open the interface sheet at the reviewed revision of PR #4](https://github.com/catzdevw/GitXP/blob/bfb8c364242a3fa81b57e1fc2e27fd468c859453/assets/game-ui/asset-sheet.svg). The bar values are examples.

### D. Pixel Flame and class magic

![Pixel Flame applications, typography and colors](../assets/brand/previews/identity.png)

Use the primary mark on landing and sign-in screens. In compact spaces, use the Pixel Flame symbol. Keep at least half the capital G height clear around the wordmark.

| Character | Effect | Visual cue |
| --- | --- | --- |
| Frontend Mage | Astral Weave | Three intersecting star orbits |
| Backend Knight | Arc Blade | A cyan crescent over the visor |
| Database Golem | Jade Uprising | Rising crystal pillars |
| DevOps Ranger | Wind Volley | Three staggered arrows |
| Testing Alchemist | Catalyst Bloom | Bubbles above the flasks |
| Security Sentinel | Crimson Ward | Expanding shield outlines |
| Documentation Bard | Verse of Light | Notes rising over the book |

[Motion guide at the reviewed revision of PR #5](https://github.com/catzdevw/GitXP/blob/1c468b5cd8a16c3ea62230e9df447e4ee4c7ef43/docs/character-motion.md) · [Detailed pilot rules at the reviewed revision of PR #6](https://github.com/catzdevw/GitXP/blob/960c4e6ba7c7123c66e9701fefd9ff44cd7b78d2/docs/xp-economy.md)
