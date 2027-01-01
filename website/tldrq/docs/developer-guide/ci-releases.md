---
icon: lucide/git-pull-request
---

# CI, Dependencies & Releases

## Branches

Pull requests go to `develop`, which holds everything merged for the next release. `master`, the default branch, is
what's live: Railway deploys it to tldrq.com, and this site is built from it. GitHub offers `master` as a new pull
request's base, so name `develop`:

```bash
git fetch origin
git switch --no-track -c my-change origin/develop
gh pr create --base develop
```

`.github/workflows/base-branch.yml` fails a pull request into `master` unless its branch is a `hotfix/` one. Move one
that was opened there with `gh pr edit <number> --base develop`.

## CI workflow

`.github/workflows/ci.yml` runs on every pull request and every push to `develop` or `master`. Its one job, `verify`, named
**Lint and build**, runs on `ubuntu-latest`: check out, set up Node 26 with the npm cache, `npm ci`,
lint, run the tests against a Postgres service container, check that the schema has no change without a migration, and
build. It needs no secrets.

```yaml title=".github/workflows/ci.yml"
--8<-- ".github/workflows/ci.yml"
```

## Documentation workflow

`.github/workflows/docs.yml` builds and publishes this site.

- **When it runs**: on pull requests and pushes to `master` that change `website/**` or a repository file a page
  includes (the schema, the Railway config, the two `package.json` files, the workflows and the Dependabot config), and on manual runs
  (`workflow_dispatch`).
- **The `docs` job** checks that the nav and the pages match (`check_nav.py`, since `--strict` doesn't catch a nav
  entry whose page is missing), then builds with `zensical build --clean --strict`, which fails on broken links,
  missing anchors and missing included files. On a push to `master` or a manual run it also uploads the site as the
  Pages artifact.
- **The `deploy` job** runs only for those deploying events and publishes the artifact to the `github-pages`
  environment, which accepts deployments from `master` only. The site is served at <https://docs.tldrq.com>.
- **Hardening**: actions are pinned by commit SHA, checkout doesn't keep the token in `.git/config`, nothing is
  cached, and each job gets only the permissions it needs.

It isn't a required check. When a page starts including another repository file, add that file to both path lists
in the workflow, so changing it rebuilds the site.

```yaml title=".github/workflows/docs.yml"
--8<-- ".github/workflows/docs.yml"
```

## Branch protection

Both branches take changes only through pull requests, and require the **GitGuardian Security Checks** and **Lint and
build** checks and a branch that's up to date with its base.

- **`develop`**: the rules apply to admins too.
- **`master`**: admins are exempt, which lets `make release` push to it. A repository ruleset, "master protection",
  also requires **Lint and build**, with the same exemption.

In practice: update a pull request's branch (`gh pr update-branch <number>`, or **Update branch** on GitHub) and
wait for the checks before merging. When several PRs are ready, merge them one at a time, updating each in turn.

## Dependabot

`.github/dependabot.yml` checks weekly, and every update waits 7 days after its release (`cooldown`) so a broken
or compromised version has time to be caught; security updates skip the wait. Version updates go to `develop`.
Security updates always open against `master`, so move each one with `gh pr edit <number> --base develop`.

- **npm, root**: minor and patch updates arrive together in one PR. Majors of `next` and `eslint-config-next` come
  together, as do majors of `react`, `react-dom`, `@types/react` and `@types/react-dom`. Majors are ignored for:
    - `@types/node`, which tracks the Node major the app runs on (26, as in CI);
    - `typescript`, because TypeScript 7 drops the JavaScript compiler API that the Next.js build's type-check and
      typescript-eslint use;
    - `eslint`, because the plugins bundled in `eslint-config-next` crash on ESLint 10.
- **npm, `electron/`**: one grouped PR. CI doesn't build the desktop app, so check these by hand with `npm start`
  (see [Desktop App Internals](desktop.md#testing-changes)).
- **GitHub Actions**: one grouped PR, which covers the SHA-pinned actions in `docs.yml` too.

`overrides` in `package.json` replaces an old `esbuild` that `drizzle-kit` brings in and that has a known vulnerability.
Remove it once `drizzle-kit` no longer depends on `@esbuild-kit`.

```yaml title=".github/dependabot.yml"
--8<-- ".github/dependabot.yml"
```

## Releases

A release puts everything on `develop` live. First, prepare it in a pull request into `develop`:

1. Bump `version` in `package.json` and `package-lock.json`. `npm version 0.2.15 --no-git-tag-version` does both.
2. Add a section for the version to `CHANGELOG.md`, which follows
   [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).
3. Add the release notes, exactly as they'll be published, to the top of `RELEASE_NOTES.md`.
4. Open a pull request titled "Bump version to 0.2.15", get the checks green, and merge it.

Once CI passes on `develop`, run this from an up-to-date `develop`, with `gh` signed in:

```bash
make release
```

It checks that the checkout matches `develop` on GitHub, that CI passed for that commit, and that the version is new
and has its changelog and release notes. Then it lists the commits and asks before going on. If you answer `y`, it tags
the commit with the version, without a `v` prefix (`0.2.15`), and fast-forwards `master` to it. Railway deploys it once
CI passes on `master`. `make release-check` runs the same checks and stops there.

Last, create the GitHub release, titled with a `v` prefix (`v0.2.15`), using the command it prints. The description
summarizes the changes and ends with a link to the full diff:

```text
**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.14...0.2.15
```

`master` moves only by that fast-forward, so never merge, squash or rebase `develop` into it: the two histories would
part, and the next release couldn't fast-forward.

The app shows the version from `package.json` in its header and on the sign-in page. The desktop wrapper's own version,
in `electron/package.json`, isn't part of this process.

### Hotfixes

A fix that can't wait for everything else on `develop` goes straight to `master`:

1. Branch from `master` with a `hotfix/` name and open the pull request against `master`. Bump the version and add its
   changelog and release notes there too. It goes live when it merges.

    ```bash
    git fetch origin
    git switch --no-track -c hotfix/my-fix origin/master
    gh pr create --base master
    ```

2. Create its GitHub release, which also tags `master`:

    ```bash
    gh release create 0.2.16 --target master --title v0.2.16 --notes-file notes.md
    ```

3. Merge `master` into `develop` through a pull request, with a merge commit and never a squash. Otherwise `develop`
   lacks a commit that `master` has, and `make release` refuses to run.

    ```bash
    git fetch origin
    git switch --no-track -c merge-master-into-develop origin/develop
    git merge --no-ff origin/master
    git push -u origin merge-master-into-develop
    gh pr create --base develop
    gh pr merge --merge
    ```
