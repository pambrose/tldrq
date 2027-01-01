#!/bin/sh
# Releases the version in package.json from develop: tags its latest commit and moves master to
# it, which Railway then deploys to tldrq.com. With --check, stops before changing anything.
set -eu

fail() {
  echo "ERROR: $1" >&2
  exit 1
}

version=$(node -p "require('./package.json').version")
commit=$(git rev-parse HEAD)

[ "$(git branch --show-current)" = develop ] || fail "Releases are made from develop"
[ -z "$(git status --porcelain)" ] || fail "There are uncommitted changes"
git fetch -q origin develop master
[ "$commit" = "$(git rev-parse origin/develop)" ] || fail "This isn't the latest develop on GitHub; pull or push first"
git merge-base --is-ancestor origin/master "$commit" ||
  fail "master has commits that develop doesn't; merge master into develop first"

[ "$(node -p "require('./package-lock.json').version")" = "$version" ] ||
  fail "package-lock.json doesn't say $version, as package.json does"
tag=$(git ls-remote origin "refs/tags/$version")
[ -z "$tag" ] || fail "$version has already been released; bump the version"
grep -qF "## [$version]" CHANGELOG.md || fail "CHANGELOG.md has no section for $version"
grep -qF "## v$version " RELEASE_NOTES.md || fail "RELEASE_NOTES.md has no section for v$version"

# CI ran lint, tests and build on this exact commit, so they aren't run again here
ci=$(gh api "repos/{owner}/{repo}/commits/$commit/check-runs?check_name=Lint%20and%20build" \
  --jq '[.check_runs[] | .conclusion // .status] | unique | join(", ")')
[ "$ci" = success ] || fail "CI hasn't passed for this commit (Lint and build: ${ci:-not run})"

echo "Ready to release $version from $(git rev-parse --short "$commit"):"
git log --oneline "origin/master..$commit"
[ "${1:-}" != --check ] || exit 0

printf '\nThis puts %s live on tldrq.com. Continue? [y/N] ' "$version"
read -r answer || true
[ "$answer" = y ] || fail "Nothing was released"

# Both move or neither does. It's never forced, so GitHub refuses it if master has moved on.
git push --quiet --atomic origin "$commit:refs/heads/master" "$commit:refs/tags/$version"
git fetch -q origin "refs/tags/$version:refs/tags/$version"

previous=$(git describe --tags --abbrev=0 "$commit^")
cat <<EOF

Tagged $version and moved master to it. Railway deploys it once CI passes on master.
Next, create the GitHub release, with notes that end with
  **Full Changelog**: https://github.com/pambrose/tldrq/compare/$previous...$version
  gh release create $version --verify-tag --title v$version --notes-file <notes>
EOF
