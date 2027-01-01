# tldrq.com

[![Version](https://img.shields.io/github/package-json/v/pambrose/tldrq)](https://github.com/pambrose/tldrq/blob/master/package.json)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Deployed on Railway](https://img.shields.io/badge/Deployed-Railway-0B0D0E?logo=railway)](https://railway.com)

Save, organize, and track your reading with a clean, minimal web app.

## Documentation

The User Guide and Developer Guide are at **<https://docs.tldrq.com>**. The site is built with
[Zensical](https://zensical.org) from `website/tldrq/` and deployed to GitHub Pages by
`.github/workflows/docs.yml` whenever a push to `master` changes it.

To preview it locally at <http://localhost:8000> (needs [uv](https://docs.astral.sh/uv/)):

```bash
make docs-serve
```

`make docs-build` runs the same checks and strict build as CI, `make docs-clean` removes the output, and
`make upgrade-site` upgrades the site's dependencies in `website/uv.lock`.

## Features

- **Bookmark any URL** with auto-fetched title, description, and thumbnail (OG metadata)
- **Enhanced metadata** via oEmbed for: YouTube, Twitter/X, Vimeo, TikTok, Spotify, Reddit, SoundCloud, Flickr, SlideShare, and Instagram; via REST API for GitHub and GitLab repos (stars, forks, language)
- **Collections** — organize bookmarks into collections (Videos and Tweets created by default)
- **Auto-categorization** — YouTube, Vimeo, and TikTok URLs → Videos; Twitter/X URLs → Tweets; GitHub/GitLab URLs → Repos; all other URLs → Articles
- **Priority levels** — urgent, high, normal, low with color-coded borders and sorting
- **Read/unread tracking** — mark bookmarks as read with visual indicators
- **Collapsible filters** — filter by collection, read status, priority; sort by date or priority
- **Dark/light mode** — toggle with localStorage persistence, dark mode by default
- **Public sharing** — share collections via public URL or share filtered views with custom titles
- **Export** — download displayed URLs as a text file
- **OAuth login** — Google and GitHub authentication

## Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org) (App Router, Turbopack)
- **Database**: PostgreSQL with [Drizzle](https://orm.drizzle.team)
- **Sign-in**: [Better Auth](https://better-auth.com) (GitHub and Google)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com)
- **Metadata**: [htmlparser2](https://github.com/fb55/htmlparser2) for OG tag parsing
- **Desktop**: [Electron](https://www.electronjs.org) (macOS app)
- **Deployment**: [Railway](https://railway.com)

## Getting Started

You need Node.js 26, Docker (or your own PostgreSQL database), and a GitHub or Google OAuth app.
[Local Development](https://docs.tldrq.com/developer-guide/local-development/) has the full steps, including what goes
in `.env.local`. Then:

```bash
npm install
make dev
```

`make dev` runs the app with a local database in Docker. Open [http://localhost:3000](http://localhost:3000).
`make help` lists the other commands.

### Production Build

```bash
npm run build
npm start
```

## Deploying

The app and its database run in one [Railway](https://railway.com) project, described by `.railway/railway.ts`.
[Deployment](https://docs.tldrq.com/developer-guide/deployment/) covers the setup.

## Desktop App (macOS)

An Electron wrapper that loads tldrq.com with native macOS integration. OAuth opens in the system browser (for passkey support) and hands the session back to the app via a local HTTP server.

### Build the `.dmg`

```bash
make electron-build
```

The output is in `electron/dist/`. Open the `.dmg` and drag `tldrq.app` to Applications.

### Development

```bash
cd electron
npm install
npm start
```

## Project Structure

```
src/
  app/
    (main)/          # Authenticated layout + dashboard
    api/             # REST endpoints (bookmarks, collections, metadata)
    auth/            # Desktop sign-in hand-off
    login/           # Login page
    share/[slug]/    # Public shared collections and filtered views
  components/
    auth/            # Login buttons
    bookmarks/       # Card, list, filters, URL input, export, refresh
    collections/     # Tabs, menu
    layout/          # Header, sign-out, theme toggle
  lib/
    db/              # Schema, connection, and every query
    auth.ts          # Better Auth configuration
    utils/           # Metadata fetching, time formatting, priority config
  types/             # TypeScript interfaces
drizzle/             # Database migrations
scripts/             # Migration and data copy scripts
tests/               # Run by npm test
.railway/            # Railway project configuration
electron/
  main.js            # Electron main process
  package.json       # Electron dependencies and build config
  icon.icns          # macOS app icon
```
