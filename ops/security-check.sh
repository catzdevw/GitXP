#!/usr/bin/env bash
# Run on a clean Linux x64 CI checkout, before generating test credentials.
set -euo pipefail
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
version=8.30.1
archive="$dir/gitleaks.tar.gz"
curl --proto '=https' --proto-redir '=https' --fail --silent --show-error --location --retry 3 \
  "https://github.com/gitleaks/gitleaks/releases/download/v$version/gitleaks_${version}_linux_x64.tar.gz" -o "$archive"
echo "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb  $archive" | sha256sum --check -
tar -xzf "$archive" -C "$dir" gitleaks
status=0
"$dir/gitleaks" git --redact=100 --no-banner --log-opts="--all" --report-path="$dir/results.json" . || status=$?
if (( status != 0 )); then
  # Print only the location and rule. Never upload reports or show matched content.
  jq -c '.[] | {Fingerprint}' "$dir/results.json"
fi
"$dir/gitleaks" dir --redact=100 --no-banner .
docker run --rm -v "$PWD:/src:ro" -w /src node:24-bookworm-slim sh -ec '
  npm install -g --ignore-scripts pnpm@10.34.10
  pnpm audit --audit-level high
  cd api
  npm audit --audit-level=high --ignore-scripts
'
exit "$status"
