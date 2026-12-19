#!/usr/bin/env bash
# Cuts a release: bumps every workspace package.json to the given version,
# commits, tags vX.Y.Z and (after confirmation) pushes both. The tag push
# triggers .github/workflows/docker-publish.yml, which builds the backend
# image, pushes it to GHCR and then creates the GitHub release.
#
# Usage: script/release.sh 1.2.3   (Git Bash on Windows, or any POSIX shell;
# works from any directory: it always runs against the repo root)

set -euo pipefail

version="${1:-}"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Usage: $0 X.Y.Z" >&2
  exit 1
fi

# The script lives in script/, the package.json files one level up.
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree is not clean: commit or stash first." >&2
  exit 1
fi

branch="$(git branch --show-current)"
if [[ "$branch" != "main" ]]; then
  echo "Not on main (currently on '$branch'): switch to main first." >&2
  exit 1
fi

git fetch origin main --quiet
if [[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]]; then
  echo "main is not up to date with origin/main: pull first." >&2
  exit 1
fi

if [[ -n "$(git tag --list "v$version")" ]]; then
  echo "Tag v$version already exists." >&2
  exit 1
fi

# Every workspace package shares one version (/health reports the server's).
files=(
  package.json
  apps/web/package.json
  packages/server/package.json
  packages/shared/package.json
  packages/vision/package.json
  packages/widget/package.json
  tools/bypass-demo/package.json
)
# Replaces only the first "version" field (the package's own), keeps formatting.
node -e '
  const fs = require("fs");
  const [version, ...files] = process.argv.slice(1);
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    const updated = content.replace(/"version": "[^"]*"/, `"version": "${version}"`);
    if (updated === content && !content.includes(`"version": "${version}"`)) {
      console.error(`No "version" field found in ${file}`);
      process.exit(1);
    }
    fs.writeFileSync(file, updated);
  }
' "$version" "${files[@]}"

git add "${files[@]}"
git commit -m "chore: bump version to $version"
git tag -a "v$version" -m "v$version"

echo
echo "Committed and tagged v$version locally. Pushing triggers the Docker publish workflow,"
echo "which builds the image, pushes it to GHCR and then creates the GitHub release."
read -r -p "Push origin main + v$version now? [y/N] " confirm
if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
  echo "Not pushed. To undo: git reset --hard HEAD~1 && git tag -d v$version"
  exit 0
fi

git push origin main
git push origin "v$version"

echo "Done: https://github.com/PsydoV2/Grimix/actions"
