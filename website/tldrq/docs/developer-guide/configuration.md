---
icon: lucide/settings
---

# Configuration

## Environment variables

These are the only environment variables the code reads. All of them stay on the server:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | The Postgres connection string |
| `BETTER_AUTH_URL` | Yes | The site's own address, such as `https://tldrq.com`. Redirects and OAuth callbacks use it |
| `BETTER_AUTH_SECRET` | Yes | Signs session cookies and encrypts stored tokens. Make one with `openssl rand -base64 32`; changing it signs everyone out |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | For GitHub sign-in | The GitHub OAuth app |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | For Google sign-in | The Google OAuth client |
| `SLACK_WEBHOOK_URL` | No | A Slack incoming webhook for [sign-in notifications](#slack-sign-in-notifications) |
| `TEST_DATABASE_URL` | No | The Postgres server `npm test` uses (see [Local Development](local-development.md#tests)) |

## Slack sign-in notifications

When `SLACK_WEBHOOK_URL` is set, every successful sign-in, on the web or in the desktop app, posts
a message to it:

```json
{"text": "👋 Ada Lovelace just logged in via Github - Thu Oct 16 2026 11:42:07"}
```

- The name is the account's full name, else its email address, else "Unknown user".
- The provider is the provider's ID with a capital first letter: `Github` or `Google`.
- The date is the server's local time, without the time zone.

The request times out after 5 seconds. Failures are logged with `console.error` and never stop a sign-in, but
sign-in waits for the request, so a slow webhook can delay sign-in by up to 5 seconds. When the
variable isn't set, nothing is sent.

## Project configuration files

| File | Holds |
|---|---|
| `next.config.ts` | Nothing yet: tldrq runs on Next.js defaults |
| `tsconfig.json` | Compiler options and the path alias `@/*` → `./src/*` |
| `drizzle.config.ts` | Where the schema and migrations are (see [Database](database.md#migrations)) |
| `.railway/railway.ts` | The Railway project (see [Deployment](deployment.md)) |
| `eslint.config.mjs` | ESLint rules (see [Local Development](local-development.md#linting)) |
| `postcss.config.mjs` | The `@tailwindcss/postcss` plugin |
| `src/app/globals.css` | The Tailwind import and the class-based `dark` variant |
| `electron/package.json` | The desktop app's dependencies and electron-builder settings |

## Hard-coded values

A few values live in the code rather than in configuration:

- The desktop app's `SITE_URL`, `https://tldrq.com`, in `electron/main.js`.
- The header's GitHub link, in `src/components/layout/header.tsx`.
- The page title ("tldrq.com") and description ("The last tab you’ll ever need") in `src/app/layout.tsx`.
