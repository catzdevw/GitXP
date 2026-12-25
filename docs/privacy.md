# GitXP privacy and repository access

## How XP works

Sign in with GitHub and skip repository setup to explore at Level 1. To earn XP, install GitXP on individual **public** repositories and choose which ones to sync in GitXP. The same daily limits, settlement, seven skills and evolution thresholds apply. Private and internal projects earn no new XP. Keep sensitive projects private.

GitXP uses GitHub App user tokens. [GitHub allows public reads](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app) even without optional permissions. The app needs only Metadata (read). It cannot read private source files with that permission. GitHub can still send repository metadata including names, IDs and branch names for private installations. Limit the installation itself to public projects. Selecting fewer projects in GitXP only changes scoring.

During sync GitXP processes public patches, paths and discussion text in memory. It stores identity and session data, encrypted GitHub credentials, repository and installation identifiers, branch and visibility information, contribution references, scoring evidence and progress. Changing scope is not an erasure request. Prior metadata and score records can remain. Previously public information may already have been seen before a project became private.

## Operator rollout

1. Before rollout, edit each live and development registration under [GitHub Apps](https://github.com/settings/apps) → Permissions & events. Set Contents, Pull requests, Issues and every optional repository, organization and account permission to No access. Leave Metadata read-only, disable webhooks and save. Keep token expiration on. Retire any old registration with broader access. [Permission removals take effect immediately](https://docs.github.com/en/apps/maintaining-github-apps/modifying-a-github-app-registration).
2. Verify the saved registration and installation permissions. Do not add PATs or installation keys. The application checks reported installation grants but cannot enforce the owner's registration settings. No additional services or database migration are needed.
3. Deploy the API and worker together and refresh the static site. An installation with missing or extra grants blocks discovery and sync. Fix the registration before retrying. Never restore broad permissions as a workaround.
4. Ask returning users to review [installed apps](https://github.com/settings/installations), then use GitXP Settings → GitHub connection → Manage repositories. Save the public selection again or remove all. An old private selection blocks the batch until removed. Review the confirmation before saving as scope changes can affect progress.
5. Verify with a test account and synthetic projects. Confirm a public change earns XP once after settlement. Make the test project private and verify sync stops, the picker omits it and no new XP appears. Verify that setup without projects still works. To stop access, disconnect in GitXP and revoke the app under [GitHub applications](https://github.com/settings/applications).
