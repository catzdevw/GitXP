# GitXP — Full User Flow

> **Purpose:** Describe the end-to-end journey from a visitor's first GitHub sign-in to ongoing coding activity, RPG progression, and account management.
>
> **Status:** Product flow and implementation guide. See the [XP economy pilot](xp-economy.md) for daily rewards, skill allocation and corrections. Live account sync and scoring remain planned.

## End-to-end flow

```mermaid
flowchart TD
    A([Visitor opens GitXP]) --> B[Explore landing page]
    B --> C{Continue with GitHub?}
    C -->|No| B
    C -->|Yes| D[Redirect to GitHub OAuth]
    D --> E{Authorize requested access?}
    E -->|No| F[Return to GitXP without connecting]
    F --> B
    E -->|Yes| G[Validate OAuth callback and establish session]

    G --> H{Existing GitXP account?}
    H -->|No| I[Create account and link GitHub identity]
    H -->|Yes| J[Load existing account]
    I --> K[Explain synced data and privacy controls]
    J --> L[Open returning-user account]
    K --> M[Start initial GitHub sync]
    L --> M

    subgraph SYNC["GitHub connection and activity processing"]
        M[Start initial or incremental sync] --> N[Fetch data permitted by the GitHub connection]
        N --> O{Sync completed successfully?}
        O -->|No| P[Keep last successful snapshot and show sync status]
        P --> Q{Retry now?}
        Q -->|Yes| M
        Q -->|Later| R[Continue with last available data]

        O -->|Yes| S[Normalize supported GitHub activity events]
        S --> T{Event already processed?}
        T -->|Yes| X[Skip duplicate event]
        T -->|No| U{Does event qualify under XP rules?}
        U -->|No| Y[Skip unsupported or ineligible event]
        U -->|Yes| V[Record evidence and recompute daily rewards]
        V --> W[Recalculate XP, skills, level, streaks, and achievements]
        X --> Z[Save sync status and current progress]
        Y --> Z
        W --> Z
    end

    R --> DASH
    Z --> DASH[Open GitXP dashboard]

    subgraph DASHBOARD["Dashboard and user actions"]
        DASH --> NEXT{What would you like to do?}
        NEXT -->|Overview| A1[View level, total XP, daily progress, and skill summary]
        NEXT -->|Activity| A2[Review synced GitHub activity and XP history]
        NEXT -->|Skills| A3[Explore skill progression]
        NEXT -->|Achievements| A4[Review unlocked achievements and streaks]
        NEXT -->|Public profile| A5[Choose visibility and view or share profile card]
        NEXT -->|Account settings| A6[Manage account and GitHub connection]
        A1 --> NEXT
        A2 --> NEXT
        A3 --> NEXT
        A4 --> NEXT
        A5 --> NEXT
        A6 -->|Manual sync| M
        A6 -->|Back to dashboard| NEXT
        A6 -->|Disconnect GitHub| END([GitHub connection ends])
        NEXT -->|Continue coding| CODE[Work in connected GitHub repositories]
    end

    CODE --> ACT[Create meaningful work: commits, pull requests, issues, reviews, releases, tests, or documentation]
    ACT --> GH[GitHub records the activity]
    GH --> M

    NEXT -.->|Future V2| QUESTS[Quests, repository campaigns, and boss challenges]
    QUESTS -.->|Progress checked against eligible activity| M
    NEXT -.->|Future V3| SOCIAL[Friends, guilds, and leaderboards]
    NEXT -.->|Future V4 opt-in| AI[AI-assisted engineering insights]
```

## Journey stages

1. **Discover and authenticate** — The visitor explores GitXP and chooses GitHub sign-in. GitHub handles authorization; GitXP validates the callback and creates an authenticated session.
2. **Create or return to an account** — A first-time user gets a GitXP account linked to their GitHub identity. A returning user loads their existing account.
3. **Connect and sync** — GitXP retrieves only the GitHub data allowed by the granted connection. Initial sync imports available history; later syncs process new activity.
4. **Validate and award progress** — Activity is normalized, checked against the published XP rules, and deduplicated by its source event ID. Eligible events contribute to daily rewards. Store all qualifying sources and post only the change in each reward.
5. **Update the RPG profile** — The system updates total XP, skill XP, level, streaks, and achievements, then makes the latest progress available on the dashboard.
6. **Explore and share** — The user reviews their overview, activity history, skills, achievements, and public profile. Public visibility should be controlled by the user.
7. **Keep playing by doing real work** — The user continues working on GitHub. A scheduled or user-triggered sync processes new eligible activity and refreshes progression.
8. **Manage the connection** — The user can request a sync or disconnect GitHub from account settings.

## Feature scope

| Release | User-facing flow |
| --- | --- |
| **V1 — Core** | GitHub sign-in, account linking, activity sync, XP and skill progression, levels, achievements, streaks, dashboard, public profile, and shareable profile card. |
| **V2 — Quests** | Quests, repository campaigns, milestones, and boss challenges tied to verified activity. |
| **V3 — Social** | Friends, guilds, and leaderboards. |
| **V4 — Optional intelligence** | Opt-in AI-assisted engineering insights. |

## Product rules the implementation must preserve

- **Real coding is the game.** GitXP rewards eligible work recorded on GitHub; users should not need to generate activity inside a separate game.
- **No XP for duplicate events.** Store a stable source event identifier and make award processing idempotent.
- **Make scoring explainable.** Keep an auditable XP history so users can see which activity generated each award.
- **Do not reward raw volume alone.** Define transparent eligibility and scoring rules for supported activity types; avoid encouraging commit spam.
- **Respect GitHub permissions.** Request only the access needed for the features being built, protect OAuth credentials, and never expose tokens to the frontend.
- **Respect user visibility choices.** A public profile or share card should reveal only information the user has chosen to make public.
- **Handle sync failures safely.** Preserve the last successful snapshot, show the sync state, and allow a retry without duplicating XP.
- **Keep roadmap items separate.** Quests, social features, and AI insights are future extensions, not V1 requirements.
