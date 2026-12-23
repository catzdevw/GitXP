# GitXP security

Security fixes target the current `main` branch. The public pilot runs on one free Render web service and a dedicated Neon database.

## Report a concern

Use [Report a vulnerability](https://github.com/catzdevw/GitXP/security/advisories/new) when available. If GitHub does not offer private reporting, contact [the maintainer](https://github.com/catzdevw) privately or open an issue requesting a private channel without including any details.

Include the affected revision, observed behavior, expected behavior and impact. A request ID and UTC time help correlate incidents. Use synthetic examples. Remove names, repository contents, credentials, session cookies, callback URLs and raw logs. Never post sensitive findings in a public issue or PR. Use a local disposable environment for testing.

## Maintainer response

1. Acknowledge privately. Confirm the affected release and contain any ongoing exposure. If a credential may have leaked, revoke it at the provider immediately. Removing it from the current commit alone cannot invalidate it.
2. Follow the [operations guide](docs/security-operations.md) for rotation, backups and recovery. Keep production secrets out of Actions and issue trackers.
3. Add regression coverage, review the fix and verify the API and worker revisions. Coordinate disclosure after the fix reaches affected users.
