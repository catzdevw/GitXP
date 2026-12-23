# Phase 15 · Deploy GitXP to Render

One web service serves React, NestJS and GitHub callbacks on the same HTTPS origin. One background worker consumes the existing PostgreSQL queue. Each environment has its own PostgreSQL 17 instance, GitHub App, encryption key and credentials. Local Compose volumes, accounts and XP stay local. A hosted account starts with a fresh database.

These templates create **paid** resources in Singapore. Review the plans and backup options before approving creation. Start with staging only. Merging a PR runs CI. Only a manual **GitXP release** on `main` publishes an image or deploys.

| Environment | Database Blueprint | Service Blueprint | Database |
| --- | --- | --- | --- |
| staging | [db-staging.yaml](../ops/render/db-staging.yaml) | [render.yaml](../render.yaml) | `gitxp_staging` |
| production | [db-production.yaml](../ops/render/db-production.yaml) | [production.yaml](../ops/render/production.yaml) | `gitxp_production` |

## 1. Prepare a protected release path

1. Merge the prerequisite GitXP branches and this change into `main` after review. Protect the release branch and changes to workflow files. Enable GitHub Actions and allow the repository to publish its own private `ghcr.io/catzdevw/gitxp` package.
2. In GitHub Settings → Environments create `staging` and `production`. Restrict deployments to `main`. Configure a required reviewer for production and prevent self-review where supported. If approval protection is unavailable, restrict who can dispatch releases and keep production credentials unset until approval.
3. Use a dedicated ephemeral Linux x64 runner with fixed outbound IP, Docker, trusted system roots, Bash and Node 24 for promotion. Set the **repository variable** `GITXP_DEPLOY_RUNNER` to its runner label. Restrict that runner to the protected promotion workflow. Never share it with untrusted PR jobs. The default `ubuntu-latest` works only with approved network access. Ordinary hosted runners can change outbound IP. Do not open the database to the internet to compensate.
4. In Render connect this repository at `main` and create a Blueprint using the **database path** from the table. Keep Blueprint auto-sync off to control changes separately. Confirm the region, database name, disk and recovery settings before applying. Keep a single GitXP environment per database instance because roles are cluster-wide.

## 2. Bootstrap the fresh database once

Database Blueprints start with `ipAllowList: []`. In Render's database access controls allow only the migration runner's fixed outgoing address and temporarily your operator address, using single-host CIDRs. Recheck these rules after any Blueprint sync. Save the external fully qualified hostname for migrations and the **short internal hostname** for the services.

Generate four distinct random passwords with at least 32 characters in a password manager. In a private terminal inject `API_DB_PASSWORD`, `AUTH_DB_PASSWORD`, `WORKER_DB_PASSWORD` and `MIGRATION_DB_PASSWORD` from the manager into the process environment. Use PostgreSQL 17's `psql` with system root certificates or a trusted CA bundle. In PowerShell, replace the two bracketed values and enter the Render owner password when prompted.

```powershell
$env:PGHOST = "<external database hostname>"
$env:PGUSER = "<Render database owner>"
$env:PGDATABASE = "gitxp_staging"
$env:PGPORT = "5432"
$env:PGSSLMODE = "verify-full"
$env:PGSSLROOTCERT = "system"
psql -X -W -v ON_ERROR_STOP=1 -f ops/render/bootstrap.sql
```

The [bootstrap](../ops/render/bootstrap.sql) needs a database owner with `CREATEROLE`. It aborts on existing role names and runs in a transaction. Stop on failure and inspect the target before retrying. Never use local `ops/prepare.sh` against a managed database. Remove operator network access and close the shell after bootstrap. Keep the owner password in the vault. The dedicated `gitxp_migrate` login can assume the schema owner role during migrations. The three runtime logins inherit separate, limited roles.

## 3. Publish the first tested image

Set the following **GitHub environment** values separately for each environment. Use secrets for all credentials. Do not put these in repository variables, build arguments, `VITE_*`, PRs or chat.

| Name | Kind | Value |
| --- | --- | --- |
| `MIGRATION_DB_HOST` | Secret | Render external database hostname without a scheme or port |
| `MIGRATION_DB_PASSWORD` | Secret | Corresponding migration login password |
| `GITXP_BOOTSTRAP` | Variable | `true` for initial migration and tag creation only |
| `RENDER_API_KEY` | Secret | API key for an operator authorized to deploy this environment, needed for normal releases |
| `RENDER_WEB_ID`, `RENDER_WORKER_ID` | Variables | Service IDs from Render, both starting with `srv-` |
| `GITXP_ORIGIN` | Variable | Exact HTTPS browser origin without a path or trailing slash |

For the first run only the migration secrets and bootstrap flag are needed. In Actions → **GitXP release** select `main` and target `staging`. The workflow builds the image, runs the CI suite, pushes to GHCR, checks the embedded revision, runs [migrations](../db/migrate.sh) over certificate-verified TLS, and tags the tested image `staging`. Bootstrap mode skips service deployment and cannot qualify staging for production. A green bootstrap run still requires a separate service health check.

## 4. Create the services and connect GitHub

1. Create a Render registry credential named `gitxp-ghcr` with read-only package access to the private image. Use a dedicated GitHub account authorized for the package. Keep registry credentials separate from player OAuth.
2. Choose the canonical HTTPS origin. For a custom domain add it to the Render web service once created, set the exact DNS records shown by Render in Cloudflare with **DNS only**, and wait for certificate issuance. If using the assigned Render URL, confirm the exact hostname after creation. Update both GitHub settings and the service if the assigned hostname differs. Always open the canonical origin for login.
3. Register a separate [GitHub App](github-auth.md) with read-only Metadata, Contents, Pull requests and Issues, expiring user tokens, webhooks disabled and no installation setup URL. The callback is `<origin>/api/v1/auth/github/callback`. Retain the working localhost registration for development.
4. Create a second Blueprint using the **service path** above. Keep auto-sync off. Leave names as defined so the deploy script can verify targets. Enter the following values in Render when prompted.

| Service | Inputs |
| --- | --- |
| Web | `DB_HOST` (short `dpg-…` hostname), `API_DB_PASSWORD`, `AUTH_DB_PASSWORD`, `GITXP_ORIGIN`, `GITHUB_APP_SLUG`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| Web, shared by reference with worker | `GITXP_TOKEN_KEY`, a new stable 32-byte key encoded as 64 hexadecimal characters |
| Worker only | `WORKER_DB_PASSWORD`. The Blueprint references the web service's internal DB host and token key. |

Both services must share a private network with their own database. The private TLS setting encrypts traffic but accepts Render's self-signed certificate on the internal hostname. Only use it on that trusted network. External migration connections require full certificate and hostname verification. Keep the token key backed up securely and stable for existing encrypted tokens. Never supply a database owner URI or migration password to a runtime service.

Fill in the remaining deployment secrets and variables in GitHub. **Delete `GITXP_BOOTSTRAP`** and rerun the staging workflow. Confirm the release summary and health checks before moving on.

## 5. Verify, monitor and promote

- `GET /health/live` checks the API process. Render uses `GET /health/ready` to verify the API and authentication database roles. A worker outage should leave the website available.
- `GET /health/worker` requires a matching worker heartbeat within 45 seconds and no selected sync over five minutes overdue or expired. Configure Better Stack HTTPS monitors for both readiness routes, requiring HTTP 200, and alert the operator after consecutive failures. Check the revision against the release SHA. Allow for a brief worker mismatch while rolling out.
- Optionally set `SENTRY_DSN` separately on both Render services using hosted Sentry ingestion URLs. Reports contain a fixed incident name, release, environment and event metadata, rate limited per process and incident. No request payloads, provider errors or player identifiers are included. Test notifications in staging.
- Sign in with a staging test account, select a disposable repository, sync twice, and confirm a single provisional award. After midnight in the scoring time zone, verify settled XP, the character split and a single First Blood unlock for eligible work. Verify logout and reconnect. Never copy live tokens or production data into staging.
- Prepare production separately using the same steps with `gitxp_production` and the production paths. Confirm backup retention and rehearse a restore into an isolated database before public launch. A production-targeted run always verifies staging first. For production bootstrap set the flag **only in production**, create its services from the resulting `production` tag, then remove that flag.
- For normal releases choose target `production`. Each dispatch builds once. The production job uses the same immutable digest verified in staging **in that run**. Review the staging results and image digest before approving the production environment. Web deploys first, followed by the worker. Both must confirm the expected revision. Keep the previous good digest and SHA in the release record.

## Recovery

Migration failure stops rollout. The migrator uses an advisory lock, transaction and checksum ledger. Correct a pending migration before retrying and never edit an applied migration. Use additive schema changes compatible with both versions during rollout.

If staging fails, production remains untouched. If a production service fails, stop further releases, inspect Render deployment status and compare both health revisions. A failed check can leave mixed versions. Redeploy the previous known-good image digest to **both** services via Render, verify both health routes and sign-in, and reconcile the environment tag before syncing Blueprints. A source revert through the protected workflow can restore the tag. Application rollback leaves database migrations in place. If data recovery is necessary, pause writes and syncs, restore into an isolated instance, verify roles and reward totals, and approve the cutover separately.

## References

[Render Blueprints](https://render.com/docs/blueprint-spec) · [private images](https://render.com/docs/deploying-an-image) · [deploy API](https://api-docs.render.com/reference/create-deploy) · [database connections](https://render.com/docs/postgresql-creating-connecting) · [GitHub environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).
