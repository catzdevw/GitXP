# GitXP REST API · Phase 10

**Version 1.0.0-draft.1 · OpenAPI 3.1 · 22 December 2026**

[OpenAPI contract](../api/openapi.yaml) · [Automated checks](../api/check.mjs) · [Architecture](https://github.com/catzdevw/GitXP/blob/e6dbf31715d7ddafe63eb1252a96c758765e04d2/docs/architecture.md) · [Database](https://github.com/catzdevw/GitXP/blob/e66c3d7542bf91217033e695bfe51e3bc003a3f0/docs/database.md) · [PRD](https://github.com/catzdevw/GitXP/blob/b5083d7ceda9775fb7f3999dc65c9858d292cc04/docs/PRD.md)

GitXP presents verified GitHub work as private RPG progress. The API can request a scan, explain its results and manage cosmetics and visibility. The worker alone supplies verified contribution facts to the settlement function. No player endpoint accepts an XP award, proof flag, achievement grant or scoring timestamp.

## Review the contract

The YAML defines 34 operations on 28 paths and 59 component schemas. It is the source for generated clients and future NestJS contract tests. The server URL is relative to the application origin. There is no live API in this change.

```bash
cd api
npm ci --ignore-scripts
npm test
npm run docs
```

Use Node.js 24 and npm. Open [local Swagger UI](http://127.0.0.1:4010) after starting the documentation server. It binds to loopback, uses local assets, disables remote validation and disables request submission. Stop it with Ctrl+C. The server serves reference files only. All credentials and accounts in examples are synthetic.

## Client conventions

- Prefix every route below with **/api/v1**. Use HTTPS in deployment. Send JSON bodies only where specified. The public card returns PNG. OAuth navigations redirect the browser. A 204 has no body.
- Inspect the HTTP status before decoding. Keep X-Request-Id for support. Apply Cache-Control no-store to all API responses, redirects, errors and public images. Do not store private snapshots in shared HTTP or service-worker caches.
- Use decimal strings for GitHub identifiers and large revision counters. Do not coerce them through JavaScript Number. Use a lossless provider parser. Use UUIDs for resource links. A decision ID identifies one revision, even if later verification changes the outcome.
- Use offset-bearing RFC 3339 timestamps and YYYY-MM-DD scoring dates. The first selection pins the IANA scoring zone, default UTC. Display settings never move XP between dates. Never advance a streak using browser time.
- Reject extra client fields, unknown parameters and repeated scalar parameters. Provider webhook envelopes permit extensions. Validate the selected event and action before extracting a minimal set of IDs. Never expose raw SQL errors, secrets or inaccessible source data.
- Preserve operation IDs through compatible additions. New required input, removed fields or changed scoring semantics require an explicit version review. Generate strict request validators and tolerant readers for additive response metadata. Keep the public projection allowlist closed.

## From authorization to a settled reward

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as GitXP API
    participant G as GitHub
    participant W as Worker
    participant D as PostgreSQL
    B->>A: Start GitHub authorization
    A-->>B: Bind browser and redirect
    B->>G: Review authorization
    G-->>B: Return code and state
    B->>A: Send callback
    A->>G: Exchange code and verify subject
    A->>D: Link player and rotate session
    B->>A: Select sources and start sync
    A->>D: Commit sync job
    A-->>B: 202 and status URL
    W->>D: Claim job
    W->>G: Verify authorized work
    alt Eligible and complete
        W->>D: Publish version and grants
    else Incomplete or blocked
        W->>D: Record gaps and keep settled version
    end
    B->>A: Read status and overview
    A->>D: Resolve session and active version
    A-->>B: Return progress and coverage
```

### Browser authorization

1. Navigate to GET /auth/github/start. Generate a new one-use state, a Secure HttpOnly browser-binding cookie and PKCE S256 challenge. Store only the state and browser digests, sealed verifier and expiry. Use a fixed registered callback. Bind sign-in intent, local destination and optional subject to the attempt in authenticated server state. Never accept an arbitrary redirect URL.
2. GET /auth/github/callback accepts state and exactly one of code or error. Atomically consume the matching unexpired attempt. A missing binding is 401. Malformed or replayed state is 400. A valid denial returns 303 to the landing page without an account or session. Do not echo provider diagnostics. Redact callback query strings from logs.
3. Exchange codes only on the server. Verify the numeric GitHub subject before linking or recovering a player. Rotate the session on success. The session cookie is __Host-gitxp, Secure, HttpOnly, Path=/, SameSite=Lax with no Domain. Store only its digest. A refresh failure prompts reconnection.
4. Fetch GET /session after redirect. Hold the CSRF token in memory. Unsafe browser requests require the session, X-CSRF-Token and an exact trusted Origin. A browser sets Origin automatically. Use same-origin credentials. No wildcard credentialed CORS or personal access tokens. For reauthentication, set intent=reauthenticate, require an existing session, match the original subject and obtain a new CSRF token.
5. Separate sign-out, disconnect and erasure. Reauthenticate within five minutes before disconnect or erasure. Disconnect requires a JSON confirmation. Deletion requires X-Confirm-Erasure with value DELETE. A 202 sets a separate limited receipt cookie and revokes login sessions. The erasure status route never takes a player ID.

### First import

Use GET /sources for authorized choices and GET /me/sources for the full selection and its revision. A catalog page revision is independent from a selection revision. Send a complete replacement with PUT /me/sources. The source coordinator rechecks grants and locks the account before changes. An empty array explicitly disables all sources. A successful selection does not award XP.

```http
POST /api/v1/syncs HTTP/1.1
Host: gitxp.example
Origin: https://gitxp.example
Cookie: __Host-gitxp=EXAMPLE_ONLY
X-CSRF-Token: EXAMPLE_ONLY
Idempotency-Key: 45528270-3633-43f3-a9d6-7399b8a1ebdd
```

The response is 202 with a Sync document and a Location header. Poll that owner-only URL at the suggested interval. Start near two seconds, back off to 30 seconds with jitter and honor longer provider delays. Pause polling in hidden tabs. A null pollAfterSeconds ends polling. The initial history proposal is 90 local dates including today. Only complete, closed dates settle.

| State | Display |
| --- | --- |
| First import failed | settled and today can be null. Show the blocker and retry action. Never invent an empty balance. |
| Complete empty history | A real snapshot has zero XP, level 1 and seven Initiates. |
| Existing progress and partial import | Retain the last settled version and show coverage gaps. Do not grant permanent items from estimates. |
| Provider throttled | Keep the sync ID. Show the delay and wait. A successful status read can report a delayed job. |
| Settled | Re-read the overview and compare snapshot versions. Deduplicate celebrations by permanent grant ID. |

## Endpoint index

| Method | Path | Operation ID | Access |
| --- | --- | --- |
| GET | `/auth/github/start` | startGitHub | Public |
| GET | `/auth/github/callback` | finishGitHub | OAuthBinding |
| GET | `/session` | getSession | SessionCookie |
| POST | `/session/logout` | logout | SessionCookie + CsrfToken |
| GET | `/sources` | listSources | SessionCookie |
| GET | `/me/sources` | getSelection | SessionCookie |
| PUT | `/me/sources` | replaceSelection | SessionCookie + CsrfToken + key |
| POST | `/syncs` | startSync | SessionCookie + CsrfToken + key |
| GET | `/syncs/{id}` | getSync | SessionCookie |
| GET | `/me/overview` | getOverview | SessionCookie |
| GET | `/me/activity` | listActivity | SessionCookie |
| GET | `/me/activity/{id}` | getActivity | SessionCookie |
| GET | `/me/rewards/{day}/{lane}/sources` | listRewardSources | SessionCookie |
| GET | `/me/rewards/{day}/{lane}/history` | listRewardHistory | SessionCookie |
| POST | `/me/appeals` | openAppeal | SessionCookie + CsrfToken + key |
| GET | `/me/appeals` | listAppeals | SessionCookie |
| GET | `/me/appeals/{id}` | getAppeal | SessionCookie |
| GET | `/me/characters` | listCharacters | SessionCookie |
| GET | `/me/characters/{class}` | getCharacter | SessionCookie |
| PUT | `/me/characters/{class}/equipment` | equipForm | SessionCookie + CsrfToken + key |
| GET | `/me/badges` | listBadges | SessionCookie |
| GET | `/me/badges/{id}` | getBadge | SessionCookie |
| GET | `/me/share` | getShare | SessionCookie |
| PUT | `/me/share` | publishShare | SessionCookie + CsrfToken + key |
| DELETE | `/me/share` | withdrawShare | SessionCookie + CsrfToken + key |
| POST | `/me/share/preview` | previewShare | SessionCookie + CsrfToken |
| GET | `/p/{id}` | readPublicProfile | Public |
| GET | `/p/{id}/card` | readPublicCard | Public |
| GET | `/me` | getAccount | SessionCookie |
| PATCH | `/me` | updateDisplayZone | SessionCookie + CsrfToken |
| DELETE | `/me` | requestErasure | SessionCookie + CsrfToken |
| POST | `/me/disconnect` | disconnectGitHub | SessionCookie + CsrfToken |
| GET | `/erasures/status` | getErasure | ErasureCookie |
| POST | `/hooks/github` | acceptDelivery | DeliverySignature |

## Scores and provenance

One local scoring date across all repositories can pay Ship 20, Collaborate 10, Review 10 and Report 5. Collaborate requires Ship. Resolve one actor role per underlying fix. Exclude held and withdrawn evidence. Sum general and the seven allocations once. Each skill levels independently. Forms unlock at 0, 324, 1,584 and 5,684 skill XP. Global player level never unlocks equipment.

An additional guide changes the split of an earlier private frontend shipment. A decision can therefore be **already_counted** and still have a visible effect. The activity detail reports the entire lane amount, version and signed adjustment. Never sum the lane amount across individual sources.

| View | Player | Frontend | Documentation |
| --- | ---: | ---: | ---: |
| Original owner snapshot | 20 | 20 | 0 |
| Late contribution adjustment | 0 | −10 | +10 |
| Revised owner snapshot | 20 | 10 | 10 |
| Separate public replay of the guide | 20 | 0 | 20 |

Use the reward history route for all revisions. Page through the sources for one exact version. Suppress provider references after access loss. Map held to under_review. For an eligible source use credited when it activates a lane and already_counted when it only joins an existing one. Explain redistribution in both cases. Appeals reference the challenged decision ID and an enumerated reason. Only a new trusted decision and replay can change the balance.

## Retries, concurrency and failures

**Idempotency.** Supply a new Idempotency-Key UUID on each operation requiring it. Keep the same key and identical input when retrying. Partition by authenticated player and action, including the resource path. Store a canonical request digest and result reference for a proposed 24 hours. Lock and compare the key before testing a revision on retry. Different input returns 409. An exact retry returns the same resource identity or an already-completed result without another write. Reauthorize before returning any representation. Never restore an expired share, issue a stale link or reverse a later withdrawal. After logout, disconnect or erasure a revoked session remains invalid.

**Concurrency.** Send expectedRevision from the affected selection, wardrobe or policy. Compare under lock and require exactly one matching update. Return 409 revision_conflict on stale state and refresh before asking the owner to retry. Return 403 form_locked for a missing grant. Use 404 for resources belonging to another player. Visibility edits and withdrawals must invalidate old previews, including a preview generated while the policy was private.

**Pagination.** Default 25, maximum 100. Return null nextCursor on the last page. Bind an opaque, authenticated cursor to owner, endpoint, normalized filters, sort key and source revision. Use a stable unique tie-breaker. Reject tampering with 400. Expiry or a changed revision returns 409 and requires a restart. Do not include clear provider information in the cursor.

**Limits proposed for the pilot.** Per player, start at 120 reads per minute, 30 mutations per minute and five manual sync requests per minute. Per IP, start at 10 OAuth starts per minute and 60 public reads per minute. Isolate webhook capacity by app. Honor Retry-After in seconds on 429 and 503. Retry safe reads and keyed operations with bounded jitter only. Keep GitHub quota waits separate from API rate limits. Proposed body ceilings are 64 KiB for browser JSON and 25 MiB for signed delivery intake. Track rejected or missing deliveries for reconciliation.

| Status | Client action |
| --- | --- |
| 400, 413, 415, 422 | Correct syntax, size, media type or domain fields. Show safe field errors only. |
| 401, 403 | Renew authentication when required. Refresh CSRF after rotation. Respect denial or missing permissions. |
| 404 | Use one unavailable state for missing, withdrawn and unauthorized resources. |
| 409 | Refresh stale versions, resolve the duplicate appeal or discard the stale preview. Never blindly loop. |
| 429, 503 | Respect the delay and preserve the previous snapshot. |
| 500 | Keep the request ID. Reconcile ambiguous writes before retrying. |

All failures use application/problem+json. Map by stable code. The title and detail are display text. Examples of codes include invalid_request, authentication_required, csrf_failed, form_locked, revision_conflict, stale_cursor, key_reused, proof_unavailable and rate_limited.

```json
{
  "type": "/problems/revision_conflict",
  "title": "Wardrobe changed",
  "status": 409,
  "code": "revision_conflict",
  "detail": "Refresh this character before equipping another form.",
  "requestId": "19a6ef6c-aa64-4cda-860b-e38744e9952c"
}
```

## Sharing and privacy

Keep sharing disabled in the private pilot. A future enabled flow uses the same projection for the preview, profile and PNG. Private work counts equally for the owner. Recalculate the visitor subset independently before applying the selected fields. No source URLs, repository details, timestamps or private achievement evidence can appear.

1. Read GET /me/share. The initial policy is private at revision 0. Preview a nonempty field set with POST /me/share/preview. Use an authenticated, expiring token for the exact candidate. The preview makes no live changes.
2. Confirm with PUT /me/share using that token and the same expected revision. Compare player, access, inputs, selected fields, equipment, policy, snapshot and payload. Reject changes with 409. Generate a new random public ID on republish.
3. Confirm projection, dependencies and policy atomically. Refresh proof at most five minutes after verification. New snapshots require fresh confirmation. Revoked, uncertain, stale or unconfirmed projections return the same 404.
4. DELETE /me/share withdraws profile and card together. Bypass caches, purge hosted derivatives and recheck visibility before sending the image. Copies saved by recipients may remain.

## Provider delivery

POST /hooks/github is independent of session authentication. Require X-GitHub-Delivery, X-GitHub-Event and X-Hub-Signature-256. Verify the exact raw bytes with the app secret and a constant-time comparison before parsing. Event headers identify a route only. Reject an invalid signature with 401. Never trust payload counts or caller-supplied XP.

| Event family | Action after signature verification |
| --- | --- |
| push, pull_request | Reconcile default-branch landings, PR aliases, merge artifacts and direct pushes. Hold ambiguous dates. |
| pull_request_review, pull_request_review_comment, issues | Re-fetch current review, linked fix and independent actor evidence. |
| installation, installation_repositories, github_app_authorization, repository | Restrict access immediately on removal, suspension, revocation or loss of visibility. A later event alone cannot restore grants. |
| ping, unsupported event or irrelevant action | Return ignored without scheduling scoring. |

Commit the minimal receipt and routing job together before acknowledging. Deduplicate by app and delivery ID. Canonical work keys handle distinct deliveries for the same contribution. Return 503 on storage failure. Repair missing or failed deliveries with scheduled reconciliation. A 202 confirms receipt only.

## Implementation handoff

The Phase 9 SQL defines persistence and privileges. These routes describe server behavior. They do not grant new access to the browser-facing database role.

| Boundary | Required implementation |
| --- | --- |
| Session and account | Isolate gxp_auth for OAuth and lifecycle transitions. Bind the session inside each gxp_api transaction with a parameterized set_config call. The CSRF service and reauthentication state are application responsibilities. |
| Selection and refresh | Use a narrow trusted coordinator for provider discovery and selection writes. The API role can insert a manual sync job only. The worker owns access checks, provider reads and settlement. |
| Evidence and history | Read private decisions and snapshots through RLS. Resolve active references through source_ref. A stale grant must suppress provider details. Derive provisional progress and user-facing outcomes from verified facts. |
| Preview and publish | Use a constrained publication coordinator. The current API role cannot write projections and the worker cannot confirm policy. Implement a reviewed atomic command or restricted routine before enabling sharing. Bind previews to a revocation generation that survives policy deletion. |
| Erasure | Restrict gxp_erase to the purge service. The receipt cookie is a proposed sealed, expiring capability bound to the opaque erasure tag. Do not expose that tag or a reusable account identifier. Test marker retention across restores. |
| Webhook intake | gxp_intake records receipt and route job. Use a privileged lifecycle handler for account fencing and visibility invalidation that the intake role cannot perform directly. |

**Release gate.** Validate the eventual NestJS responses against the YAML. Exercise OAuth replay, missing CSRF, revoked sessions and database pool reuse. Race duplicate requests, stale equipment revisions and access revocation mid-sync. Test 500 same-day shipments, withdrawal, empty history, pagination under replay, permission loss during card rendering and deletion receipt expiry. The schema checks and reference examples do not establish live integration, performance or privacy readiness.

**References.** [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0.html) · [GitHub App authorization](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) · [Webhook validation](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries) · [CSRF controls](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) · [Problem details](https://www.rfc-editor.org/rfc/rfc9457.html)
