# Cuts a release: bumps every workspace package.json to the given version,
# commits, tags vX.Y.Z and (after confirmation) pushes both. The tag push
# triggers .github/workflows/docker-publish.yml, which builds the backend
# image, pushes it to GHCR and then creates the GitHub release.
#
# Usage: .\script\release.ps1 1.2.3   (works from any directory: it always
# runs against the repo root)

param(
    [Parameter(Mandatory = $true)]
    [string]$Version
)

$ErrorActionPreference = "Stop"

if ($Version -notmatch '^\d+\.\d+\.\d+$') {
    Write-Error "Usage: .\script\release.ps1 X.Y.Z"
    exit 1
}

# The script lives in script\, the package.json files one level up.
$repoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $repoRoot

$status = git status --porcelain
if ($status) {
    Write-Error "Working tree is not clean: commit or stash first."
    exit 1
}

$branch = git branch --show-current
if ($branch -ne "main") {
    Write-Error "Not on main (currently on '$branch'): switch to main first."
    exit 1
}

git fetch origin main --quiet
if ($LASTEXITCODE -ne 0) {
    Write-Error "git fetch origin main failed."
    exit 1
}
$head = git rev-parse HEAD
$originMain = git rev-parse origin/main
if ($head -ne $originMain) {
    Write-Error "main is not up to date with origin/main: pull first."
    exit 1
}

if (git tag --list "v$Version") {
    Write-Error "Tag v$Version already exists."
    exit 1
}

# Every workspace package shares one version (/health reports the server's).
$files = @(
    "package.json",
    "apps/web/package.json",
    "packages/server/package.json",
    "packages/shared/package.json",
    "packages/vision/package.json",
    "packages/widget/package.json",
    "tools/bypass-demo/package.json"
)

# Node instead of Set-Content: keeps UTF-8 without BOM and replaces only the
# first "version" field (the package's own).
$bump = @'
const fs = require("fs");
const [version, ...files] = process.argv.slice(2);
for (const file of files) {
  const content = fs.readFileSync(file, "utf8");
  const updated = content.replace(/"version": "[^"]*"/, `"version": "${version}"`);
  if (updated === content && !content.includes(`"version": "${version}"`)) {
    console.error(`No "version" field found in ${file}`);
    process.exit(1);
  }
  fs.writeFileSync(file, updated);
}
'@
$bumpFile = Join-Path ([System.IO.Path]::GetTempPath()) "grimix-release-bump.cjs"
[System.IO.File]::WriteAllText($bumpFile, $bump)
node $bumpFile $Version @files
$bumpExit = $LASTEXITCODE
Remove-Item $bumpFile
if ($bumpExit -ne 0) {
    Write-Error "Version bump failed."
    exit 1
}

git add $files
git commit -m "chore: bump version to $Version"
git tag -a "v$Version" -m "v$Version"

Write-Host ""
Write-Host "Committed and tagged v$Version locally. Pushing triggers the Docker publish workflow,"
Write-Host "which builds the image, pushes it to GHCR and then creates the GitHub release."
$confirm = Read-Host "Push origin main + v$Version now? [y/N]"
if ($confirm -ne "y" -and $confirm -ne "Y") {
    Write-Host "Not pushed. To undo: git reset --hard HEAD~1; git tag -d v$Version"
    exit 0
}

git push origin main
git push origin "v$Version"

Write-Host "Done: https://github.com/PsydoV2/Grimix/actions"
