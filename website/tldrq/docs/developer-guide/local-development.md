---
icon: lucide/terminal
---

# Local Development

## Prerequisites

- **Node 26** and npm. That's the version CI builds with (`.github/workflows/ci.yml`).
- **Postgres**. The commands below run it in [Docker](https://www.docker.com).
- A **GitHub or Google OAuth app** that returns to `http://localhost:3000`, to sign in. Use one made for development,
  not production's.
- **[uv](https://docs.astral.sh/uv/)**, if you want to build this documentation site.

## Set up the database and sign-in

Start a database:

```bash
docker run -d --name tldrq-db -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tldrq postgres:18-alpine
```

Register `http://localhost:3000/api/auth/callback/github` or `http://localhost:3000/api/auth/callback/google` as the
callback URL of your OAuth app. [Deployment](deployment.md#1-oauth-apps) says where.

## Environment

Create `.env.local` in the repository root (it's gitignored, like every `.env*` file):

```bash
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/tldrq
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET=   # openssl rand -base64 32
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# Optional: Slack incoming webhook for sign-in notices
SLACK_WEBHOOK_URL=
```

[Configuration](configuration.md#environment-variables) describes each variable.

## Run the app

```bash
npm install
npm run db:migrate
npm run dev
```

Open <http://localhost:3000>; you're sent to the sign-in page. CI installs with `npm ci`, which uses
`package-lock.json` exactly.

## Scripts

| Command | Runs | Does |
|---|---|---|
| `npm run dev` | `next dev` | Development server with hot reload |
| `npm run build` | `next build` | Production build, including the TypeScript type-check |
| `npm start` | `next start` | Serves the production build |
| `npm run lint` | `eslint` | Lints the project |
| `npm test` | `node --test`, with `tsx` | Runs the [tests](#tests) |
| `npm run db:generate` | `drizzle-kit generate` | Writes a migration for changes to the schema |
| `npm run db:migrate` | `scripts/migrate.mjs` | Applies new migrations to `DATABASE_URL` |

`npm run build` opens no database connection. Without `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` it prints errors
from Better Auth but still succeeds; CI sets placeholders.

## Tests

`tests/` uses Node's built-in test runner. The tests cover what keeps users' data apart, sign-in, redirects, private
addresses, and copying data from Supabase. They need a Postgres server where they can create databases, and each test
file makes its own and drops it:

```bash
docker run --rm -d -p 127.0.0.1:54329:5432 -e POSTGRES_PASSWORD=postgres postgres:18-alpine
npm test
```

To use another server, set `TEST_DATABASE_URL`.

## Linting

`eslint.config.mjs` combines `eslint-config-next`'s core-web-vitals and TypeScript configurations, then:

- turns off `@next/next/no-img-element`, because bookmark thumbnails come from arbitrary domains that
  `next/image` would need a wildcard to allow;
- allows `require` in `electron/**/*.js`, since the Electron main process is CommonJS;
- ignores `website/**`, so the docs site's uv environment and build output aren't linted.

So `npm run lint` covers `electron/main.js` too.

## The desktop app

```bash
cd electron
npm install
npm start
```

The app loads production, `https://tldrq.com` (`SITE_URL` in `electron/main.js`), not your dev server. To try it
against local code, change `SITE_URL` temporarily. See [Desktop App Internals](desktop.md).

## The docs site

This site lives in `website/tldrq/`: `zensical.toml` and the pages in `docs/`. `website/pyproject.toml` requires
Zensical 0.0.70 or later, `website/uv.lock` pins the exact version, and uv installs the Python version in
`website/.python-version` by itself.

The `Makefile` at the repository root wraps the commands; `make help` lists its targets:

| Target | Runs | Does |
|---|---|---|
| `make docs-serve` | `uv run zensical serve` in `website/tldrq` | Removes old output, then serves a live preview at <http://localhost:8000> |
| `make docs-build` | `uv run --locked python ../check_nav.py`, then `uv run --locked zensical build --clean --strict`, in `website/tldrq` | What CI runs: checks that the nav and the pages under `docs/` match, then builds into `website/tldrq/site/` (gitignored) |
| `make docs-clean` | `rm -rf` | Removes `website/tldrq/site/` and `website/tldrq/.cache/` |
| `make upgrade-site` | `uv lock --upgrade` in `website` | Moves `website/uv.lock` to the newest Zensical and dependencies; review and commit the lock file |

To run the commands by hand, run them from `website/tldrq`: files that pages include are found relative to it.

Pages include repository files, such as `src/lib/db/schema.ts`, `package.json` and the workflows, instead of copying
them, so the docs can't drift from them. Any build fails if an included file is missing. Each included
file must also be listed in the path filters of `.github/workflows/docs.yml`, so that changing it rebuilds the
site; see [CI, Dependencies & Releases](ci-releases.md#documentation-workflow).
