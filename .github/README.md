<p align="center">
  <a href="#run-the-app"><img src="../assets/readme/homepage.webp" width="100%" alt="GitXP — Level up as you code. The homepage shows all seven characters. Select the image for dashboard setup instructions."></a>
</p>

<p align="center">
  <a href="#guess-the-xp"><strong>Guess the XP</strong></a> &nbsp; · &nbsp;
  <a href="#meet-the-party"><strong>Meet the party</strong></a> &nbsp; · &nbsp;
  <a href="#play-offline"><strong>Play offline</strong></a> &nbsp; · &nbsp;
  <a href="#run-the-app"><strong>Run the app</strong></a>
</p>

GitXP turns verified GitHub contributions into RPG progress. An API change, a database migration and a regression test can train three characters in one pull request. Your party shares the XP. You can trace each point back to the work that earned it.

**Project status** · `main` includes the XP model, artwork and animation studio. The React dashboard, GitHub sign-in and contribution sync are available for review in [PR #14](https://github.com/catzdevw/GitXP/pull/14).

## Guess the XP

GitXP’s first three pull requests added [characters](https://github.com/catzdevw/GitXP/pull/1), [branding](https://github.com/catzdevw/GitXP/pull/2) and [badges](https://github.com/catzdevw/GitXP/pull/3). All three landed on the same day in Manila.

In the [pilot replay](../economy/v1/sample.json), one new player ships all three with no independent review. **How much XP does the player earn?** Open an answer to check your guess.

<details>
<summary><strong>10 XP</strong> · One skill’s share</summary>

That’s how much the Frontend Mage gets. The Documentation Bard also gets credit for the guides. Add their shares to find the player’s total.

</details>

<details>
<summary><strong>20 XP</strong> · One shipping day</summary>

![First Blood unlocked at player level 2. The 20 XP reward splits into 10 Frontend and 10 Documentation.](../assets/readme/reward.svg)

**Correct.** The first eligible change earns the daily shipping reward and unlocks First Blood. The SVGs and guides split the reward evenly. Replaying the same three PRs leaves the total at **20 XP**.

</details>

<details>
<summary><strong>60 XP</strong> · Three pull requests</summary>

That would pay once per PR. GitXP awards shipping XP once per day across all selected repositories. More work that day can change which characters share the reward.

</details>

### How a day adds up

| Reward | What qualifies in the pilot | Daily XP |
| --- | --- | ---: |
| Ship | Your substantive change lands on the default branch. | 20 |
| Collaborate | An independent reviewer gives substantive feedback on the accepted revision of your merged PR. | 10 |
| Review | You leave specific inline feedback on someone else’s merged PR and the author responds or acts on it. | 10 |
| Report | You report a reproducible bug that another contributor fixes in a linked, merged PR. | 5 |

Each reward counts once per scoring day, for a maximum of **45 XP**. Reports earn general XP. Your seven skill balances plus general XP equal your player total. See the [scoring rules and worked examples](../docs/xp-economy.md).

## Meet the party

Open a class to see its four forms from left to right. Each character unlocks appearances at its own skill level.

**Initiate** · 1 &nbsp; → &nbsp; **Adept** · 10 &nbsp; → &nbsp; **Ascendant** · 25 &nbsp; → &nbsp; **Mythic** · 50

<details>
<summary><img src="../assets/game-ui/skills/frontend-mage.svg" width="26" alt=""> <strong>Frontend Mage</strong> · Build a UI</summary>

Ship a keyboard-friendly navigation menu or draw an original SVG icon. In the [motion studio](#play-offline), **Astral weave** traces three star orbits around the staff.

<p align="center">
  <img src="../assets/characters/frontend-mage/initiate.svg" width="22%" alt="Frontend Mage, initiate at level 1">
  <img src="../assets/characters/frontend-mage/adept.svg" width="22%" alt="Frontend Mage, adept at level 10">
  <img src="../assets/characters/frontend-mage/ascendant.svg" width="22%" alt="Frontend Mage, ascendant at level 25">
  <img src="../assets/characters/frontend-mage/mythic.svg" width="22%" alt="Frontend Mage, mythic at level 50">
</p>

</details>

<details>
<summary><img src="../assets/game-ui/skills/backend-knight.svg" width="26" alt=""> <strong>Backend Knight</strong> · Build an API</summary>

Add a request handler or change how a background worker processes jobs. In the [motion studio](#play-offline), **Arc blade** sweeps a blue crescent across the visor.

<p align="center">
  <img src="../assets/characters/backend-knight/initiate.svg" width="22%" alt="Backend Knight, initiate at level 1">
  <img src="../assets/characters/backend-knight/adept.svg" width="22%" alt="Backend Knight, adept at level 10">
  <img src="../assets/characters/backend-knight/ascendant.svg" width="22%" alt="Backend Knight, ascendant at level 25">
  <img src="../assets/characters/backend-knight/mythic.svg" width="22%" alt="Backend Knight, mythic at level 50">
</p>

</details>

<details>
<summary><img src="../assets/game-ui/skills/database-golem.svg" width="26" alt=""> <strong>Database Golem</strong> · Change a schema</summary>

Write a migration that adds an index to a slow query. In the [motion studio](#play-offline), **Jade uprising** raises crystal pillars beside the gauntlets.

<p align="center">
  <img src="../assets/characters/database-golem/initiate.svg" width="22%" alt="Database Golem, initiate at level 1">
  <img src="../assets/characters/database-golem/adept.svg" width="22%" alt="Database Golem, adept at level 10">
  <img src="../assets/characters/database-golem/ascendant.svg" width="22%" alt="Database Golem, ascendant at level 25">
  <img src="../assets/characters/database-golem/mythic.svg" width="22%" alt="Database Golem, mythic at level 50">
</p>

</details>

<details>
<summary><img src="../assets/game-ui/skills/devops-ranger.svg" width="26" alt=""> <strong>DevOps Ranger</strong> · Automate a build</summary>

Add a CI workflow that runs the test suite on pull requests. In the [motion studio](#play-offline), **Wind volley** fires three arrows in quick succession.

<p align="center">
  <img src="../assets/characters/devops-ranger/initiate.svg" width="22%" alt="DevOps Ranger, initiate at level 1">
  <img src="../assets/characters/devops-ranger/adept.svg" width="22%" alt="DevOps Ranger, adept at level 10">
  <img src="../assets/characters/devops-ranger/ascendant.svg" width="22%" alt="DevOps Ranger, ascendant at level 25">
  <img src="../assets/characters/devops-ranger/mythic.svg" width="22%" alt="DevOps Ranger, mythic at level 50">
</p>

</details>

<details>
<summary><img src="../assets/game-ui/skills/testing-alchemist.svg" width="26" alt=""> <strong>Testing Alchemist</strong> · Catch a regression</summary>

Add a test that fails when a second sync counts the same work twice. In the [motion studio](#play-offline), **Catalyst bloom** sends bubbles rising from the flasks.

<p align="center">
  <img src="../assets/characters/testing-alchemist/initiate.svg" width="22%" alt="Testing Alchemist, initiate at level 1">
  <img src="../assets/characters/testing-alchemist/adept.svg" width="22%" alt="Testing Alchemist, adept at level 10">
  <img src="../assets/characters/testing-alchemist/ascendant.svg" width="22%" alt="Testing Alchemist, ascendant at level 25">
  <img src="../assets/characters/testing-alchemist/mythic.svg" width="22%" alt="Testing Alchemist, mythic at level 50">
</p>

</details>

<details>
<summary><img src="../assets/game-ui/skills/security-sentinel.svg" width="26" alt=""> <strong>Security Sentinel</strong> · Check permissions</summary>

Update an access policy so only the owner can read a private profile. In the [motion studio](#play-offline), **Crimson ward** projects a series of expanding shields.

<p align="center">
  <img src="../assets/characters/security-sentinel/initiate.svg" width="22%" alt="Security Sentinel, initiate at level 1">
  <img src="../assets/characters/security-sentinel/adept.svg" width="22%" alt="Security Sentinel, adept at level 10">
  <img src="../assets/characters/security-sentinel/ascendant.svg" width="22%" alt="Security Sentinel, ascendant at level 25">
  <img src="../assets/characters/security-sentinel/mythic.svg" width="22%" alt="Security Sentinel, mythic at level 50">
</p>

</details>

<details>
<summary><img src="../assets/game-ui/skills/documentation-bard.svg" width="26" alt=""> <strong>Documentation Bard</strong> · Write a guide</summary>

Turn a tricky installation into a walkthrough that another developer can follow. In the [motion studio](#play-offline), **Verse of light** sends notes floating above the book.

<p align="center">
  <img src="../assets/characters/documentation-bard/initiate.svg" width="22%" alt="Documentation Bard, initiate at level 1">
  <img src="../assets/characters/documentation-bard/adept.svg" width="22%" alt="Documentation Bard, adept at level 10">
  <img src="../assets/characters/documentation-bard/ascendant.svg" width="22%" alt="Documentation Bard, ascendant at level 25">
  <img src="../assets/characters/documentation-bard/mythic.svg" width="22%" alt="Documentation Bard, mythic at level 50">
</p>

</details>

<details>
<summary><img src="../assets/game-ui/inventory/chest.svg" width="26" alt=""> <strong>Open the achievement chest</strong> · 8 milestones and 7 class crests</summary>

<p align="center">
  <img src="../assets/badges/milestones/first-blood.svg" width="11%" alt="First Blood">
  <img src="../assets/badges/milestones/code-warrior.svg" width="11%" alt="Code Warrior">
  <img src="../assets/badges/milestones/bug-slayer.svg" width="11%" alt="Bug Slayer">
  <img src="../assets/badges/milestones/open-source-hero.svg" width="11%" alt="Open Source Hero">
  <img src="../assets/badges/milestones/night-owl.svg" width="11%" alt="Night Owl">
  <img src="../assets/badges/milestones/consistency-master.svg" width="11%" alt="Consistency Master">
  <img src="../assets/badges/milestones/quality-guardian.svg" width="11%" alt="Quality Guardian">
  <img src="../assets/badges/milestones/architect.svg" width="11%" alt="Architect">
</p>

Ship your first eligible change to earn **First Blood**. Ship tests on 50 distinct days to earn **Quality Guardian**.

<p align="center">
  <img src="../assets/badges/classes/frontend-mage.svg" width="11%" alt="Frontend Mage crest">
  <img src="../assets/badges/classes/backend-knight.svg" width="11%" alt="Backend Knight crest">
  <img src="../assets/badges/classes/database-golem.svg" width="11%" alt="Database Golem crest">
  <img src="../assets/badges/classes/devops-ranger.svg" width="11%" alt="DevOps Ranger crest">
  <img src="../assets/badges/classes/testing-alchemist.svg" width="11%" alt="Testing Alchemist crest">
  <img src="../assets/badges/classes/security-sentinel.svg" width="11%" alt="Security Sentinel crest">
  <img src="../assets/badges/classes/documentation-bard.svg" width="11%" alt="Documentation Bard crest">
</p>

Reach level 10 in a skill to earn its class crest. All [15 badges](../docs/achievement-badges.md) are cosmetic and add no XP.

</details>

## Play offline

Clone the repository and use Node.js 24. The commands below use built-in modules and need no GitHub credentials.

```sh
git clone https://github.com/catzdevw/GitXP.git
cd GitXP
node assets/motion/build.mjs GitXP-Studio.html
```

Open **GitXP-Studio.html** in your browser. Pick a character, select **Class magic** to see its signature spell, then try **Evolve** from any form below Mythic. Drag the timeline to inspect a pose. Use a fresh output filename for each [studio build](../docs/character-motion.md).

For a no-build preview, open [docs/game-ui-preview.html](../docs/game-ui-preview.html) from the local checkout. Switch backgrounds and drag the slider to compare the XP, skill and streak bars.

<details>
<summary><strong>Verify the sample replay and animations</strong></summary>

Run both checks from the repository root.

```sh
node economy/v1/test.mjs
node assets/motion/test.mjs
```

The [XP tests](../economy/v1/test.mjs) check the three-PR example, repeat imports, daily caps, skill splits and 1,000 level boundaries. The [motion tests](../assets/motion/test.mjs) cover 28 forms, 112 actions and 21 evolutions.

</details>

## Run the app

The [Phase 13 preview](https://github.com/catzdevw/GitXP/pull/14) includes the web app, API, worker and PostgreSQL setup. To try it in a separate checkout, use Node.js 24 and Docker Compose v2 with `--wait` support.

```sh
git clone https://github.com/catzdevw/GitXP.git GitXP-preview
cd GitXP-preview
git fetch origin refs/pull/14/head
git switch --detach FETCH_HEAD
node scripts/setup.mjs
docker compose build api
docker compose up --no-build --wait --wait-timeout 150
```

Open [localhost:3000](http://localhost:3000), choose **Sign in** or **Sign up with GitHub**, then **Explore with sample data**. To try a real import, follow the [GitHub App setup](https://github.com/catzdevw/GitXP/blob/95984e211b27fb650068aafacd1529e638c9476f/docs/github-auth.md), select repositories and choose **Sync GitHub**. Today’s XP stays provisional until a successful sync after the scoring day ends.

Run `docker compose down` to stop the preview and keep the local database. See the [development guide](https://github.com/catzdevw/GitXP/blob/95984e211b27fb650068aafacd1529e638c9476f/README.md) for hot reload, database setup and tests, or the [sync guide](https://github.com/catzdevw/GitXP/blob/95984e211b27fb650068aafacd1529e638c9476f/docs/contribution-sync.md) for permissions and troubleshooting.

## Explore the repository

| Start with | What you’ll find |
| --- | --- |
| [Product requirements](../docs/PRD.md) and [user flow](../docs/user-flow.md) | The player journey, privacy choices and V1 goals |
| [Architecture](../docs/architecture.md), [database PR](https://github.com/catzdevw/GitXP/pull/9) and [API proposal](https://github.com/catzdevw/GitXP/pull/10) | How GitHub activity becomes a private record of rewards |
| [XP model](../economy/v1/model.mjs) and [rules](../economy/v1/rules.json) | Replay logic, skill matching and level thresholds |
| [Character guide](../docs/character-asset-guide.md), [game UI](../docs/game-ui-assets.md) and [brand](../docs/brand-identity.md) | Source artwork, interface assets and the Pixel Flame identity |
