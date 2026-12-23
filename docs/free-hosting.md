# GitXP public pilot at $0

Use **[ops/render/free.yaml](../ops/render/free.yaml)** as the custom Render Blueprint path. The root `render.yaml`, the managed database templates and the **GitXP release** workflow belong to the paid configuration. Leave those unused. No GHCR package, custom domain, separate worker service or paid runner is required here.

The free pilot runs the React site, NestJS API and worker in one Render Docker web service. Neon stores the queue, sessions and XP in PostgreSQL 17. The API and worker have separate process environments and logins but share one container and its trust boundary. If either exits, the parent stops both so the platform can restart them together.

## Keep the bill at zero

- Use a **Free** Neon project and a **Hobby** Render workspace without a payment method. Choose only one **Free** web instance. If signup requires billing details, the plan changes, the Blueprint proposes additional resources, or the review screen shows any cost, stop before approving.
- Check usage in both dashboards. [Render Free](https://render.com/docs/free) has shared runtime, build and bandwidth allowances. Without a payment method, exhaustion can suspend the service or block new builds. [Neon Free](https://neon.com/pricing) limits compute, storage and transfer. Leave scale-to-zero enabled and use the smallest compute size available.
- Expect a cold start after 15 idle minutes. The worker polls while the web service is awake, which also consumes Neon compute. Do not run uptime pings to keep it awake. Pending jobs remain in PostgreSQL and can resume on wake after any existing lease expires. Sync after midnight in your scoring zone to settle a closed day.
- Treat this as a low-traffic pilot. Free quotas do not guarantee continuous availability. Local Compose data stays local. Back up the hosted database and guard the token key before relying on hosted accounts.

## 1. Prepare Neon

Use a checkout containing this change and start Docker Desktop. Create a fresh [Neon Free project](https://console.neon.tech/) with **PostgreSQL 17** in Singapore if available. Create a database named `gitxp_free` owned by the project's default owner. Use a dedicated project because the login roles apply across databases. In **Connect**, select this database and disable connection pooling. Save the direct `ep-…neon.tech` hostname, owner role name and raw owner password privately.

Generate **four distinct** random passwords of at least 32 characters in a password manager, one each for `API_DB_PASSWORD`, `AUTH_DB_PASSWORD`, `WORKER_DB_PASSWORD` and `MIGRATION_DB_PASSWORD`. Generate a separate random 32-byte `GITXP_TOKEN_KEY` encoded as exactly 64 hexadecimal characters. Keep these stable, separate from local credentials and out of Git, screenshots and chat.

From the repository root in PowerShell run the following once. The script asks for the direct host, owner role, owner password, then the four passwords above. Passwords are hidden while you type. Use the raw values, never the full connection string.

```powershell
docker run --rm -it -v "${PWD}/db:/src/db:ro" -v "${PWD}/ops/render:/src/ops/render:ro" -w /src postgres:17-bookworm bash ops/render/neon.sh init
```

Expect `GitXP free database migrations complete.` The client verifies the server certificate and hostname. Bootstrap aborts if roles already exist. If bootstrap committed and only the migration failed, fix the migration issue and use `migrate` below. Never provide the database owner or migration password to the app.

## 2. Connect GitHub and Render

1. Register a separate hosted [GitHub App](github-auth.md) and keep your localhost registration. Use read-only Contents, Pull requests and Issues plus Metadata. Keep expiring user tokens enabled, disable webhooks and leave the installation setup URL blank. You can choose your anticipated Render hostname for the initial callback, then correct it before authorizing. Keep the client ID, client secret and actual app slug ready.
2. After the change lands on `main`, go to [Render](https://dashboard.render.com/) → **New → Blueprint**. Connect `catzdevw/GitXP`, select `main` and set **Blueprint Path** to `ops/render/free.yaml`. Disable Blueprint auto-sync. Verify the preview shows one free web service and no other resources. Keep automatic deployments off.
3. Enter the following values in Render's secure environment form. Deployment uses the assigned `RENDER_EXTERNAL_URL` automatically. Leave `GITXP_ORIGIN` unset.

| Input | Source |
| --- | --- |
| `DB_HOST` | Direct Neon hostname only, no scheme, port or `-pooler` |
| `API_DB_PASSWORD`, `AUTH_DB_PASSWORD`, `WORKER_DB_PASSWORD` | The three corresponding runtime passwords from step 1 |
| `GITXP_TOKEN_KEY` | The new 64-character hexadecimal key |
| `GITHUB_APP_SLUG`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Hosted GitHub App settings |

4. Copy the assigned HTTPS URL from the deployed web service. In GitHub set **Homepage URL** to that exact origin and **Callback URL** to `https://<actual-host>.onrender.com/api/v1/auth/github/callback`. Verify the hostname before granting access. Do not use a callback on a hostname you do not control.

## 3. Verify and maintain

See [Security operations](security-operations.md) for repository protection, alert handling, credential rotation and recovery.

- Visit the assigned URL, then `/health/ready` and `/health/worker`. Both should report `ready` and the deployed commit. Allow time for startup.
- Sign in with a test account, install the hosted GitHub App on one test repository, and choose the scoring zone. Sync twice and check that XP is counted once. Verify a closed day after midnight, then sign out and back in. Recheck progress after the service sleeps.
- For future revisions, check out the exact tested commit and apply migrations before selecting **Manual Deploy** in Render. Use the following command with the direct host and migration password only.

```powershell
docker run --rm -it -v "${PWD}/db:/src/db:ro" -v "${PWD}/ops/render:/src/ops/render:ro" -w /src postgres:17-bookworm bash ops/render/neon.sh migrate
```

- For a failed rollout, return to the previous compatible application commit, check both readiness URLs and preserve the database. Do not recreate the project or rerun bootstrap to recover a sleeping service.
