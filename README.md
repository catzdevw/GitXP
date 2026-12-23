# GitXP

GitXP turns verified GitHub contributions into RPG progress. Phase 11.5 implements the web-first **Meet the Party** experience in React and TypeScript.

**Try the UI** by opening Home. Choose **Sign up with GitHub** and continue the demo for a first sync, or **Sign in** for a returning player. The authorization dialog is a simulator. It requests no credentials and creates no server session.

**Current boundary.** Outside the demo, Characters uses the Phase 11 read-only roster endpoint when a valid session exists. Account changes, sync, rewards, equipment and sharing use browser-local sample data pending backend integration. The frontend exposes no server write endpoints.

See the [frontend guide](docs/frontend-ui.md) for all eight flows, state boundaries and browser tests.

## Start with Docker Compose

Use Node.js 24 to generate local credentials and Docker Compose v2 with support for service health checks and the wait flag. Run from the repository root.

```sh
node scripts/setup.mjs
docker compose build api
docker compose up --no-build --wait --wait-timeout 150
```

Open [GitXP](http://localhost:3000) or [check readiness](http://localhost:3000/health/ready). The API serves the production React bundle. The private worker shares its image. The migrate service should exit successfully. PostgreSQL stores data in a named volume and listens on host loopback only.

The setup script creates a private local .env once. Keep it out of version control. The optional PORT and DB_PORT settings override host ports 3000 and 5432. Preserve the original administrator password when reusing the volume. A changed .env alone does not rotate a PostgreSQL administrator password.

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

Open [Vite](http://127.0.0.1:5173) after the API is ready. Vite forwards /api to NestJS. The API and worker watch their entry points. Restart pnpm dev after editing a shared package to rebuild its output. On Windows, Docker Desktop and WSL2 provide the Linux environment used by the SQL scripts.

## Workspace

| Location | Purpose |
| --- | --- |
| [apps/web](apps/web) | React, Vite, Tailwind CSS and local fonts. Imports reviewed SVGs by class and tier. |
| [apps/api](apps/api) | NestJS HTTP service and static host. Liveness, readiness and private character reads. |
| [apps/worker](apps/worker) | Independent process with its own database role and readiness heartbeat. Leaves jobs untouched until the verifier exists. |
| [packages/domain](packages/domain) | Shared character types, roster order and integer level calculations. |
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

The worker updates a heartbeat after a successful catalog read. A heartbeat older than 30 seconds fails its container health check. This indicates connectivity only. No contribution or reward processing is active.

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
