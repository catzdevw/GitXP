# Meet the Party web UI

Connected players use [GitHub App authorization](github-auth.md) and [live contribution sync](contribution-sync.md). The dashboard shows settled balances, provisional rewards and sync status. Activity groups source links by scoring day and reward. The sample journeys below require **Explore with sample data** or the explicit `?demo=1` query before the hash. The demo never sends player API requests.

Start the app with the [workspace instructions](../README.md). To review just the frontend, run the following after installing dependencies with the pinned pnpm version and Node 24.

```sh
pnpm --filter @gitxp/domain build
pnpm --filter @gitxp/web dev
```

Use [the local demo](http://localhost:5173/?demo=1). Hash routes support browser history and reloads on the existing static server. The public character tour can show a retry action when running without the API.

## Review the eight flows

| Flow | Entry | Try it |
| --- | --- | --- |
| Home | `#home` | Open How it works or choose a character in the lineup. |
| Account entry | `#sign-up`, `#sign-in` | Continue with the sample new or returning account. Try an expired request, declined access or failed connection. |
| Onboarding | `#setup` | Pick a scoring zone and repositories. Try pending organization approval, review the import, reload mid-sync or retry a partial import. |
| Character introduction | `#character-0` through `#character-6` | Use the arrow keys or portraits. Preview all four forms, cast spells and pause motion. |
| Dashboard and activity | `#dashboard`, `#activity` | Inspect XP, rewards, streak, companions and date history. Filter the journal and open a contribution. |
| Achievements and inventory | `#achievements`, `#inventory`, `#items` | Search 15 badges, replay an unlock, compare forms and equip an unlocked look. Inspect six display items. |
| Developer profile | `#profile` | Change the featured companion. Review skill progress, badge showcase and 30-day history. |
| Settings and preferences | `#settings`, `#sharing`, `#connection`, `#account` | Switch player themes, reduce motion, choose display time, review or withdraw a card, manage access and try account actions. |

On a player page, **Demo options** in the footer changes sample activity and connection states. The returning fixture has 1,935 settled XP, 30 pending XP, five badges, and eight unlocked forms. The Frontend Mage can wear either Initiate or Adept. To start a fresh setup, sign out under Account, then sign up. Changing repository scope explicitly resets the fixture to the first-import scenario.

## Data and privacy

- The public tour calls `GET /api/v1/me/characters` with same-origin credentials. It validates the seven classes, orders them by the domain catalog and derives progress from the returned XP. A 401 leaves a browsable gallery. Invalid responses and service failures expose a retry. No sample balance fills in for a missing server response.
- Sample authorization, imports, refreshes, account actions and progression run in the browser. They do not create GitHub grants, award real XP or modify the database. Browser demo sign-out ends the sample session only. The server session, if any, is independent.
- `sessionStorage` holds sample onboarding, equipped forms, sharing choices and activity mode for the tab. `localStorage` holds the theme, reduced motion, featured character and display zone. The system reduced-motion preference takes precedence. Storage failures fall back to memory.
- The sample calendar ends on 22 December 2026. Contribution dates are fixed fixtures. Display time and scoring zone are separate. The client aggregates sample activity for the UI. Future awards, unlocks and authorization belong on the server.
- The visitor card recalculates totals from selected public projects and includes only chosen fields. The returning sample has 1,035 public XP. Disconnecting withdraws the preview. Public previews stay in the tab. Downloaded SVGs include their own artwork and cannot be revoked.

## Implementation and verification

Route selection and player navigation live in [main.tsx](../apps/web/src/main.tsx). [game.tsx](../apps/web/src/game.tsx) owns session state and native dialogs. [model.ts](../apps/web/src/model.ts) contains the sample read model and public projection. The [style modules](../apps/web/src/styles) share theme tokens. [Motion.tsx](../apps/web/src/Motion.tsx) loads the bundled SVG renderer on demand and only binds local artwork.

```sh
pnpm check
```

The normal checks cover formatting, TypeScript, production builds, XP boundaries, roster validation, the public projection and motion samples for all 28 character forms. For optional end-to-end checks, use a Python environment with Playwright and Chromium installed. Run after the build.

```sh
python tests/web_smoke.py
```

Set `CHROMIUM` to an existing Chromium executable if needed. The script serves the built app on a temporary loopback port, stubs roster responses and drives desktop and mobile journeys. It uses no GitHub account or live database.
