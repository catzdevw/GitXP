# Phase 12 · GitHub App authorization

The web app uses GitHub App user authorization. The GitHub connector used to work on this repository is independent from the GitXP app your players authorize.

## Local setup

1. Run `node scripts/setup.mjs` in the repository root. This adds missing database passwords and a random 32-byte hex `GITXP_TOKEN_KEY` to the ignored `.env`. Existing keys are preserved. Provide values for any existing blank entries.
2. [Register a GitHub App](https://github.com/settings/apps/new) under your account or organization. Use a separate registration for development. Pick one row below and register the callback exactly. Keep user token expiration enabled. Disable webhooks for this phase and leave the installation setup URL empty. For Phase 13, keep Metadata and grant read-only Contents, Pull requests and Issues. See [sync setup](contribution-sync.md) for existing installations. Leave other permissions disabled.
3. Generate a client secret and store it privately in the server environment. Use the **client ID**, and the slug from the app's public URL. No private key or personal access token is needed for user authorization.
4. Add the four settings shown below to `.env`, replacing the placeholders. Restart the API after changing settings. Follow the [workspace startup instructions](../README.md). On an existing database run the migration service before launching the new API.
5. Use the same browser origin throughout. Choose **Sign up with GitHub**, authorize, then select a scoring time zone. To start without a repository, choose **Skip for now → Finish setup**. This locks the scoring time zone and opens your Level 1 dashboard. Reload to verify setup stays complete. You can choose **Add repositories** on the dashboard later.
6. To track contributions, install the app on one test repository. Return to GitXP and choose **Check again**. An organization owner may need to approve installation. Review the repositories and choose **Save selection**. Verify that reloading retains your GitHub handle and selected scope.

| Mode | GITXP_ORIGIN | GitHub user authorization callback |
| --- | --- | --- |
| Compose | `http://localhost:3000` | `http://localhost:3000/api/v1/auth/github/callback` |
| Vite proxy | `http://localhost:5173` | `http://localhost:5173/api/v1/auth/github/callback` |
| Hosted example | `https://gitxp.example` | `https://gitxp.example/api/v1/auth/github/callback` |

```dotenv
GITXP_ORIGIN=http://localhost:3000
GITHUB_APP_SLUG=your-app-slug
GITHUB_CLIENT_ID=your-client-id
GITHUB_CLIENT_SECRET=your-client-secret
```

Use a secret manager in deployment. Never add these values to a client bundle, a VITE variable, source control, a screenshot or a support ticket. Keep the token key stable across restarts and replicas. This release uses one key version. To replace a compromised key, revoke affected GitHub grants, invalidate stored connections, attempts and sessions, and require fresh sign-in. Only browser loopback development may use HTTP. Enforce HTTPS, an exact public host, and callback query redaction at the edge. Do not log request cookies, authorization headers, bodies or redirect parameters.

With all three GitHub settings absent, the public app still loads. Sign-in reports missing configuration. Partial configuration fails startup. For the isolated design preview, open `/?demo=1#sign-in`. Sample accounts cannot authorize an API operation.

## API behavior

All paths below use the same origin under `/api/v1`. Responses use `Cache-Control: no-store`.

| Route | Behavior |
| --- | --- |
| GET /auth/github/start | Browser navigation. Default intent is `sign_in`. Use `?intent=reauthenticate` with the current session to verify the same account. |
| GET /auth/github/callback | Consumes a browser-bound, one-use attempt. Exchanges the code on the server and verifies the numeric GitHub ID. Issues a fresh session and redirects to a fixed hash route. |
| GET /session | Returns handle, timestamps, onboarding flag and a session-bound CSRF token. Keep the token in memory. |
| GET /me | Returns GitHub ID as decimal text, handle, time zones and connection state. |
| GET /sources | Lists user-accessible GitHub App installations and their accessible repositories. Supports `limit` from 1 to 100 and an opaque `cursor`. |
| GET /me/sources | Returns selected repository IDs, locked scoring zone, history floor and revision. |
| PUT /me/sources | Rechecks GitHub grants and replaces the selection. Supply a UUID `Idempotency-Key`, JSON `repoIds`, `expectedRevision` and optional `scoringZone`. An empty list completes initial setup without an installation or disables all previously selected sources. Sync requires at least one selected repository. |
| GET /me/overview | Reads the active published snapshot under the session's row policies. No snapshot yields a null settled value. |
| GET /me/characters | Reads all seven characters, skill XP, equipment and permanent unlocks. |
| POST /session/logout | Revokes the current session and clears the cookie. |
| POST /me/disconnect | Requires authentication within five minutes and JSON `{"confirm":"DISCONNECT"}`. Removes GitXP’s stored provider credentials, withdraws projections, fences old jobs and revokes all sessions. |

Send the exact browser Origin and `X-CSRF-Token` on writes. Use a new idempotency key per selection change and reuse that key for an identical retry within 24 hours. Reload stale revisions on 409. Sign in again on 401. Use **Settings → GitHub connection → Verify with GitHub** to recover expired authorization. A rename keeps the player ID and progress. Disconnecting is local to GitXP. To uninstall the GitHub App or revoke GitHub-side consent, use GitHub settings.

## Boundaries and verification

- State and browser binding expire after ten minutes. PKCE uses S256. Only digests of session IDs and OAuth state are persisted. The verifier and token pair use authenticated encryption with separate context labels. Sessions are host-only, Secure, HttpOnly, SameSite=Lax and expire after seven days.
- The authentication connection uses `gitxp_auth`. Migration 007 adds session-scoped selection functions. The API login cannot read token envelopes. Phase 13 gives the private worker the token key to use the existing encrypted connection. Only the authentication service refreshes tokens.
- Token refresh holds a PostgreSQL row lock and checks the token generation. Uncertain refresh requires a new authorization. Provider calls have fixed hosts, a timeout and a limit of 40 upstream pages per catalog traversal. Large installations may need a narrower grant. Authorization throttling is per API process. Apply shared throttling at the deployment edge.
- Saving repositories locks the calendar and records the scope. Use **Sync GitHub** to start [contribution ingestion and settlement](contribution-sync.md). Webhook intake, erasure, live wardrobe edits and publishing remain separate. Design preview rewards never populate a real balance.
- Run `pnpm check` and `python tests/web_smoke.py` after installing Playwright and Chromium. The GitHub integration test uses an injected provider double in a second loopback Nest process. It exercises real PostgreSQL transactions. It requires a disposable stack and leaves synthetic identities there.

```sh
docker compose stop worker
export WORKER_DB_PASSWORD="$(sed -n 's/^WORKER_DB_PASSWORD=//p' .env)"
docker compose exec -T -e WORKER_DB_PASSWORD -e GITXP_TEST_MODE=compose api node --input-type=module < tests/auth.integration.mjs
unset WORKER_DB_PASSWORD
docker compose start worker
```

Before enabling live access, run a consent and denial test with your registered GitHub App, verify a private repository disappears when permission is removed, then disconnect. Check that returning users cannot access another account's sources.

GitHub references include [user access tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app), [refreshing user tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens) and [installation endpoints](https://docs.github.com/en/rest/apps/installations).
