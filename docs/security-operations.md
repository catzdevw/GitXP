# Operating GitXP on the free plan

Use the [free hosting guide](free-hosting.md) for the service configuration. No additional server, external monitor, paid database or keep-alive ping is required.

## Protect the repository

A repository administrator can run the following once from a trusted checkout of the reviewed default branch with Node 24 and GitHub CLI signed in. The script checks the repository identity and adds a ruleset without removing existing rules. Run without `--apply` to verify. Keep admin tokens out of CI.

```sh
node ops/protect-github.mjs --apply
```

The ruleset requires a pull request, resolved review threads and a current passing GitHub Actions `verify` check. Zero required approvals lets a solo maintainer merge. It blocks force pushes and deletion of main. If an existing ruleset has the same name and different settings, review it manually. Check [rules](https://github.com/catzdevw/GitXP/settings/rules) and [security settings](https://github.com/catzdevw/GitXP/settings/security_analysis) for push protection, secret scanning, private reporting, Dependabot alerts and security updates.

GitXP CI scans fetched history and the checkout with checksum-pinned Gitleaks, then audits pnpm and the API contract's npm lockfile. High and critical dependency alerts block verification. The same workflow runs weekly. Review any failure privately. A scanner fingerprint identifies a revision, file, rule and line. Exclude only a confirmed harmless match. Never print the matched text to a public job. Review Dependabot PRs and check the application tests before merging.

## Release and monitor

- Confirm a successful `verify` on the intended main commit. Keep automatic deploys off. Use the existing free web service and compare `/health/ready` and `/health/worker` with that commit. Allow for a cold start. Check login, a dashboard refresh and sign-out with a test account.
- In Render app logs, filter for `GitXP incident`. Signals contain only a fixed event name and repeat at most once a minute per process and event. For `rate_limited`, compare aggregate request volume and status counts. For `request_failed`, `api_unavailable`, `queue_unavailable` or `worker_unavailable`, check both readiness routes, Neon compute and storage allowances, then the last deploy. Roll back the application if a new release is unhealthy. An existing optional Sentry DSN can receive the same signals with release metadata.
- The single instance keeps up to 10,000 client and route windows in memory. Each minute allows 60 GitHub sign-in requests, 60 writes, 60 source lookups, 240 other API reads and 120 health requests per client. Full capacity uses a separate shared overflow budget for each class. HTTP 429 includes a retry delay. Limits reset on restart. Database sync cooldowns still apply. Before adding instances, use shared counters.
- Only free mode uses the rightmost forwarded IP under the assumption that Render appends a trusted hop. The socket is the fallback. IPv6 clients share a /64 budget. Validate with two controlled clients when routing changes. Avoid logging addresses, URLs, callback codes, headers or tokens. Investigate unexpectedly shared limits before changing the policy.

## Rotate credentials

Use a password manager. Record the date and service, never the value. For suspected exposure, revoke access promptly even if sign-in or sync is interrupted. For planned rotations, retain a rollback path until the replacement is verified.

- **GitHub App.** Generate a replacement client secret in the hosted app, update only `GITHUB_CLIENT_SECRET` in Render, deploy and sign in with a test account. Delete the old secret. For exposed user tokens, revoke the affected authorization and require reconnection.
- **Postgres.** Rotate one role at a time in a maintenance window. Use a verified direct connection and the interactive psql password prompt. Store each new distinct random password of at least 32 characters in the vault. Update its matching Render variable and restart both processes. Check both readiness routes and a test sync. The migration and owner passwords stay outside Render. Terminate compromised sessions separately when needed.
- **Token encryption.** Keep a protected copy of `GITXP_TOKEN_KEY` separately from backups. Replacing it alone makes saved grants unreadable. For compromise, pause sync, revoke affected grants, invalidate affected sessions and require reauthorization with a fresh key. For routine changes, rehearse a versioned re-encryption migration in isolation before switching keys.

## Back up and recover

The free Neon history window is up to six hours or 1 GB of changes. A single manual snapshot can preserve a known-good version for longer. Before a risky change, confirm the project, branch, time and available snapshot slot. Never discard the only recovery point without a verified alternative. Keep an independent encrypted backup under operator control for longer retention. Avoid using GitHub artifacts or public CI for production data.

1. Use Neon instant restore or a snapshot to create an isolated recovery branch within available quota. Keep the original branch intact. Do not connect a worker or live GitHub App during verification.
2. Check the migration ledger, role grants and row policies, compare account and XP totals and review jobs after the restore point. Account for later revocations, deletions and grants before allowing sign-in. Revoke stale credentials as necessary.
3. Pause writes and the worker before a separately approved cutover. Preserve the previous endpoint and matching key in the vault. Deploy the compatible revision, confirm both readiness routes, sign in and sync a test account twice to check for duplicate XP.
4. CI rehearses a logical dump and restore in a disposable PostgreSQL cluster and compares migration checksums. This does not test production data recovery or replace a backup.

[Neon history](https://neon.com/docs/postgres/backup-restore/history-window) · [GitHub repository rules](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets) · [Render traffic protection](https://render.com/articles/how-render-handles-ddos-attacks)
