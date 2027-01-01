---
icon: lucide/rocket
---

# Deployment

tldrq runs as one [Railway](https://railway.com) project with two services: **web**, the Next.js app, and
**Postgres**. They talk over Railway's private network, and the database has no public address. **GitHub Pages**
serves this documentation.

`.railway/railway.ts` describes the project:

```ts title=".railway/railway.ts"
--8<-- ".railway/railway.ts"
```

## 1. OAuth apps

The sign-in page offers GitHub and Google. Each needs an OAuth app that returns to tldrq:

=== "Google"

    1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an OAuth client ID
       for a web application.
    2. Add `https://tldrq.com/api/auth/callback/google` as an authorized redirect URI.

=== "GitHub"

    1. In [GitHub Developer Settings](https://github.com/settings/developers), create an OAuth App.
    2. Set its authorization callback URL to `https://tldrq.com/api/auth/callback/github`.

## 2. Railway project

With the [Railway CLI](https://docs.railway.com/cli), from the repository root:

```bash
railway init --name tldrq
railway config plan     # shows what would change
railway config apply
```

Then, in Railway's dashboard:

1. Set the web service's variables (see [Configuration](configuration.md#environment-variables)). `DATABASE_URL` is
   already set, as a reference to the Postgres service.
2. Connect your GitHub account, and give Railway's GitHub app access to the repository. Then turn on automatic
   deployments in the web service's settings. Without that access, Railway doesn't deploy new commits.
3. Set a backup schedule for Postgres.
4. Add `tldrq.com` as a custom domain of the web service, then create the DNS records that Railway shows: an `ALIAS`
   (or flattened `CNAME`) record for `tldrq.com`, and the `TXT` record that proves you own it. Without the `TXT`
   record the site returns 404.

From then on, Railway deploys each commit to `master`, which moves with each
[release](ci-releases.md#releases). Each deployment:

1. builds the app;
2. runs `npm run db:migrate`, which applies new [migrations](database.md#migrations). If it fails, the deployment
   stops;
3. starts the new version and waits for `/api/health` to answer 200, which means it can reach the database;
4. switches traffic to it.

Pull requests don't get a preview deployment.

To change the project's setup, edit `.railway/railway.ts` and run `railway config plan` and `railway config apply`
again. Variables marked `preserve()` keep the values set in the dashboard.

## 3. Verify

Work through this checklist after a new deployment, or after changing auth or environment settings:

- Visiting the site signed out redirects to `/login`.
- Signing in with GitHub works, and so does signing in with Google.
- The four default collections (Videos, Tweets, Articles, Repos) exist after the first sign-in.
- Saving a YouTube URL files it in Videos, with a thumbnail.
- Saving a GitHub repository files it in Repos, with stars and forks.
- A share link opens in a private browser window, without signing in.
- Desktop sign-in completes, if you use the desktop app.
- A sign-in message arrives in Slack, if `SLACK_WEBHOOK_URL` is set.

## The desktop app

The desktop app has nothing to deploy: it loads `https://tldrq.com`, so it picks up every web deploy. Users build
the DMG themselves ([Desktop App Internals](desktop.md)).

## The docs site

This site is built and published by `.github/workflows/docs.yml` to GitHub Pages at <https://docs.tldrq.com>; see
[CI, Dependencies & Releases](ci-releases.md#documentation-workflow).
