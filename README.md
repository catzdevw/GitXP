# GitXP

GitXP turns verified GitHub contributions into RPG progress. Phase 13 connects the Meet the Party dashboard to [contribution sync and XP settlement](docs/contribution-sync.md).

**Connect GitHub** with the [GitHub App setup guide](docs/github-auth.md). Home → Sign up and Sign in use the same real authorization flow. The backend recognizes returning players by numeric GitHub ID.

**Explore without credentials** by selecting **Explore with sample data** on either account screen. [Demo mode](docs/frontend-ui.md) is isolated from connected accounts. In a connected account, save your repository selection and use **Sync GitHub** to start the import. Public publishing remains unavailable.

**Publish a free pilot** with [one Render Free web service and Neon Free PostgreSQL](docs/free-hosting.md). Use the custom Blueprint path `ops/render/free.yaml`. The root Blueprint is for [paid staging and production](docs/render-deployment.md).

## Start with Docker Compose

Use Node.js 24 to generate local credentials and Docker Compose v2 with support for service health checks and the wait flag. Run from the repository root.

```sh
node scripts/setup.mjs
docker compose build api
docker compose up --no-build --wait --wait-timeout 150
```

Open [GitXP](http://localhost:3000) or [check readiness](http://localhost:3000/health/ready). The API serves the production React bundle. The private worker shares its image. The migrate service should exit successfully. PostgreSQL stores data in a named volume and listens on host loopback only.

The setup script adds missing local keys to .env and preserves existing values. Keep it out of version control. The optional PORT and DB_PORT settings override host ports 3000 and 5432. Preserve the original administrator password when reusing the volume. A changed .env alone does not rotate a PostgreSQL administrator password.

```sh
docker compose ps --all
docker compose logs --tail=60 migrate api worker
docker compose down
```

Normal shutdown preserves the database. Use a separate Compose project name and unique ports for disposable tests. Never point the local provisioning scripts at a shared or production cluster.

## Develop with hot reload

With Node 24 and pnpm 10.34.10 installed, run the database in Docker and the applications on the host. Stop any existing Compose application stack first.

```sh
node scripts/setup.mjs
docker compose up -d --wait db
docker compose run --rm --no-deps migrate
pnpm install --frozen-lockfile
pnpm dev
```

Open [Vite](http://localhost:5173) after the API is ready. Vite forwards /api to NestJS. The API and worker watch their entry points. Restart pnpm dev after editing a shared package to rebuild its output. On Windows, Docker Desktop and WSL2 provide the Linux environment used by the SQL scripts.

## Workspace

| Location | Purpose |
| --- | --- |
| [apps/web](apps/web) | React, Vite, Tailwind CSS and local fonts. Imports reviewed SVGs by class and tier. |
| [apps/api](apps/api) | NestJS HTTP service and static host. Liveness, readiness and private character reads. |
| [apps/worker](apps/worker) | Independent process with its own database role and readiness heartbeat. Claims contribution jobs and publishes verified daily rewards. |
| [packages/domain](packages/domain) | Shared character types, leveling, daily caps, replay and reward rules. |
| [packages/github](packages/github) | Shared server-side GitHub client and credential helpers. |
| [packages/database](packages/database) | Drizzle mappings for the catalog and roster read path, PostgreSQL pools and session-scoped transactions. |
| [db](db) | SQL migration authority, service groups and database contracts from Phase 9. |
| [tests](tests) | Level and asset checks, real database and HTTP session isolation tests. |

### Storage and API boundaries

The existing [migration runner](db/migrate.sh) owns schema changes. Keep Drizzle mappings aligned with reviewed SQL. Do not run a parallel schema push. On a fresh local volume, PostgreSQL runs [bootstrap.sql](db/bootstrap.sql) once. [prepare.sh](ops/prepare.sh) provisions separate local login roles, grants the existing groups and runs all pending migrations. The API and worker containers receive only their own credentials. Host development uses one local .env, so it is suitable only for a trusted workstation.

| Request | Expected result |
| --- | --- |
| GET /health/live | 200 while the API process is running. |
| GET /health/ready | 200 after the seven skill rows match their canonical IDs and order. 503 on an unavailable or incompatible catalog. |
| GET /api/v1/me/characters | 200 with seven characters for the active session. 401 for anonymous, expired or revoked sessions. 400 on unexpected query parameters. 503 if the roster cannot be read. |

The __Host-gitxp cookie is resolved by gitxp.session_player() in a read-only repeatable-read transaction. The parameterized session value is transaction-local. Row policies limit access to the current player. Do not accept player IDs from requests or log raw database exceptions. A signed-out guide handles a 401 by showing the public art and form thresholds. Only saved data supplies a player's XP. An equipment preview never writes to the database.

The worker updates a heartbeat after a successful catalog read. A heartbeat older than 30 seconds fails its container health check. Use the dashboard sync status to check progress and provider access separately.

## Verification

```sh
pnpm check
```

This runs Biome, strict TypeScript checks, the production build and Node tests. The tests verify 1,000 level boundaries and every class and tier against the SVG manifest. The Docker build also runs this gate before reinstalling production dependencies from the frozen lockfile.

For the following checks, use a **disposable** Compose stack started with the first recipe. Run from a Bash shell. The integration test creates two temporary accounts through the database administrator, issues short-lived synthetic sessions, checks isolation and revocation, and deletes the fixtures. It never prints session credentials.

```sh
docker compose run --rm --no-deps --entrypoint bash migrate -ec '
  bash db/migrate.sh
  psql -X -v ON_ERROR_STOP=1 -f db/tests/contract.sql
  bash db/tests/race.sh
'
GITXP_TEST_MODE=compose node tests/integration.mjs
```

If the host port was changed, export PORT for the integration test. For a dedicated native PostgreSQL 17 test cluster, provision the groups and login roles first. Set libpq PG variables for the test administrator, DB_NAME and DB_PORT for both applications, run pnpm db:test and use GITXP_TEST_MODE=local with the same integration command.

[GitHub Actions](.github/workflows/ci.yml) runs the image build, service health checks, repeat migration, PostgreSQL contracts, concurrent claim test and two-player API checks on pull requests and main pushes. It uses generated credentials and deletes only the runner's disposable volumes. There is no deployment step.

## Design references

The foundation builds on [Phase 9](https://github.com/catzdevw/GitXP/pull/9). Related review branches include [the XP pilot](https://github.com/catzdevw/GitXP/pull/6), [PRD](https://github.com/catzdevw/GitXP/pull/7), [architecture](https://github.com/catzdevw/GitXP/pull/8) and [REST contract](https://github.com/catzdevw/GitXP/pull/10). The independent API documentation toolkit remains outside the pnpm workspace. See also the [user flow](docs/user-flow.md) and [Pixel Flame identity](docs/brand-identity.md).
