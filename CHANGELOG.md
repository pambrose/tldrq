# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Dates are the commit date of each tag. Releases 0.1.0 through 0.2.8 were published
to GitHub retroactively on 2026-04-18, so their GitHub publish timestamps do not
reflect when the work landed.

Versions 0.1.2 and 0.1.4 were never released.

For the release notes exactly as published, see [RELEASE_NOTES.md](RELEASE_NOTES.md).

## [0.3.0] - 2027-01-01

Moves the app and its data to Railway. Everyone has to sign in again once.

### Changed

- The app and its PostgreSQL database run in one Railway project, replacing Vercel and Supabase
- Better Auth handles GitHub and Google sign-in. Sessions last 90 days from the last visit
- Updating a bookmark or collection that doesn't exist returns 404 instead of 500
- Search treats `%` and `_` as ordinary characters
- Pull requests go to a new `develop` branch. `make release` moves `master` to it, which puts it live

### Added

- Tests, run by `npm test` and in CI
- `/api/health`, which Railway checks before sending traffic to a new deployment
- `make dev`, `test` and `check`, and `make db-start`, `db-stop`, `db-shell` and `db-reset` for a local database
  in Docker
- `make electron-build`, which builds the desktop app

### Fixed

- Share links open for people signed in to a different tldrq account, who used to get "not found"
- Desktop app builds without an Apple certificate get a complete signature again

### Removed

- The `@supabase/ssr` and `@supabase/supabase-js` packages, and Supabase's SQL files

### Security

- Sign-in redirects accept only a valid port number and pages on this site
- Desktop sign-in uses a single-use token that expires in 3 minutes
- Stricter checks on share links, collections and bookmarked URLs

## [0.2.14] - 2026-12-30

Security release: a crafted page could crash the server when it was bookmarked. Also
includes Next.js security updates.

### Changed

- The server reads at most 5 MB of a bookmarked page, for up to 5 seconds, and uses
  whatever has arrived. Neither was limited before
- `src/lib/utils/page-tags.ts` scans a page's tags with the tokenizer from `htmlparser2`
  12.0.0, which replaces Cheerio
- When a page repeats a tag, the first one that isn't empty is used. Tags inside
  `<noscript>` count too
- Next.js and `eslint-config-next` 16.4.3 → 16.5.3
- `@supabase/supabase-js` 2.118.0 → 2.121.0
- Tailwind CSS and `@tailwindcss/postcss` 4.3.3 → 4.3.5
- `@types/node` 26.6.6 → 26.6.12, `@types/react` 19.3.0 → 19.3.4
- Desktop wrapper: Electron 45.1.0 → 45.8.2
- `astral-sh/setup-uv` 10.3.3 → 10.4.2 and `actions/upload-pages-artifact` 5.0.0 → 5.0.1
  in the documentation workflow

### Fixed

- A bookmark's title no longer includes the titles of the page's inline SVG icons

### Security

- Bookmarking a crafted page could use up the server's memory or CPU, because the whole
  page was loaded into a document tree. Only a signed-in user could trigger it. Pages are
  now scanned in one pass, without a tree
- Removing Cheerio also removes `css-what`, `parse5` and `domutils` 3, closing ten alerts
- Next.js 16.4.5 and 16.5.2 fix 15 advisories, five of them high severity
- Electron 45.8.2 updates Chromium to 156.0.8078.159
- Development tools: `cross-spawn` 7.0.6 → 7.1.2 (critical) and `js-yaml` 4.3.2 → 4.3.3
  (high) in both the web app and `electron/`; `zod` 4.4.3 → 4.6.7 (high), `semver`,
  `minimatch` and `typescript-eslint` 8.65.0 → 8.77.0 in the web app
- The web app has no open Dependabot alerts. In `electron/`, 31 remain for `tar` and
  `minimatch`: `electron-builder` 26.18.0 doesn't allow the fixed versions. Both are only
  in packaging tools, not in the desktop app itself

## [0.2.13] - 2026-11-08

Handles Supabase outages cleanly and speeds up the dashboard, with security and
dependency updates.

### Added

- A loading skeleton for the dashboard (`src/app/(main)/loading.tsx`)
- An error page with a **Try again** button (`src/app/error.tsx`)

### Changed

- Reads on the server no longer retry, so a Supabase failure shows straight away. Retries
  could hold a page open for about 30 seconds per read
- The dashboard's collections and bookmarks reads run in parallel
- The dashboard layout uses `getClaims()`, so with asymmetric signing keys the proxy's
  `getUser()` is the only Auth round trip for a page
- Next.js and `eslint-config-next` 16.4.1 → 16.4.3
- `@supabase/supabase-js` 2.117.3 → 2.118.0
- `@types/node` 26.6.5 → 26.6.6
- Desktop wrapper: Electron 44.7.2 → 45.1.0, `electron-builder` 26.15.3 → 26.18.0
- `astral-sh/setup-uv` 10.3.0 → 10.3.3 in the documentation workflow

### Fixed

- A Supabase Auth outage no longer looks like being signed out. The proxy returns a 503
  instead of redirecting to `/login`: a notice that reloads itself for pages, and
  `{ "error": "..." }` for `/api/*`
- A failed read now shows the error page, rather than an empty dashboard or a 404 for a
  share link that exists

### Security

- `undici` 7.30.0 → 7.30.1 in both the web app and `electron/`, fixing seven advisories
- The `minimatch` alerts (GHSA-g3hv-75wg-m249) are dismissed as tolerable risk: the fixed
  release is blocked by version ranges in ESLint 9's plugins, `typescript-estree` and
  `electron-builder`, and it is only in lint and packaging tools, not in either app. No
  Dependabot alerts remain open

## [0.2.12] - 2026-10-21

Security release, plus a documentation site. No app feature changes.

### Added

- Documentation site at https://docs.tldrq.com, built with Zensical from `website/tldrq/`:
  a User Guide (9 pages) and a Developer Guide (11 pages). The `Documentation` workflow
  builds it on pull requests and deploys it to GitHub Pages from `master`
- `make docs-serve`, `docs-build`, `docs-clean`, and `upgrade-site` targets

### Changed

- Next.js and `eslint-config-next` 16.4.0 → 16.4.1; React and React DOM 19.3.0 → 19.3.1
- `@types/node` 26.6.4 → 26.6.5
- Desktop wrapper: Electron 44.7.0 → 44.7.2
- `astral-sh/setup-uv` 10.2.0 → 10.3.0 in the documentation workflow

### Security

- Next.js 16.4.1 fixes two critical remote code execution advisories (`use cache` functions
  returning typed arrays, Image Optimization API with SVG files) and a high-severity denial
  of service in App Router Server Actions
- Electron 44.7.1 and 44.7.2 update Chromium to 152.0.7977.149 and backport ANGLE, Chromium,
  PDFium, and V8 fixes
- The `sprintf-js` alert in `electron/` is dismissed as tolerable risk: no fixed release
  exists, and it is only in the tooling that downloads Electron, not in either app. No
  Dependabot alerts remain open

## [0.2.11] - 2026-10-15

Bug-fix release.

### Fixed

- Signing out, and signing in through the desktop app, now end only the current browser's
  session. Both used Supabase's default global scope, which revoked the user's sessions on
  every device, so each desktop sign-in signed the user out everywhere
- Bookmark thumbnails whose `og:image` is a relative path (such as `/marketing/og-image.png`)
  are resolved against the bookmarked page instead of loading from tldrq.com. New bookmarks
  store the absolute URL, and existing bookmarks are resolved when displayed

### Changed

- `og:image` values that are not http(s) URLs, such as `data:` URIs, are no longer stored or
  displayed

## [0.2.10] - 2026-10-15

Security and maintenance release. No user-facing feature changes.

### Added

- Dependabot version updates: weekly checks for npm at the root and in `electron/`, plus
  GitHub Actions, each with a 7-day cooldown
- `CHANGELOG.md` and `RELEASE_NOTES.md`

### Changed

- Next.js and `eslint-config-next` 16.2.12 → 16.4.0; React and React DOM 19.2.8 → 19.3.0
- `@supabase/ssr` 0.12.3 → 0.12.7; `@supabase/supabase-js` 2.110.8 → 2.117.3
- `@types/node` 26.1.1 → 26.6.4; `@types/react` and `@types/react-dom` → 19.3.0
- Desktop wrapper: Electron 35.7.5 → 44.7.0; electron-builder 26.8.1 → 26.15.3
- Dependabot ignores TypeScript and ESLint major updates until the toolchain supports
  TypeScript 7 and ESLint 10

### Security

- Resolves 100 Dependabot alerts (4 critical, 57 high, 33 medium, 6 low): 38 in the web
  app and 62 in `electron/`
- Next.js 16.4.0 fixes three critical remote code execution advisories (Image Optimization
  API with AVIF files, `next/og` `ImageResponse`, Windows-hosted servers), SSRF in Image
  Optimization, and SSG/ISR cache poisoning
- sharp 0.34.5 → 0.35.5, picking up libvips, librsvg, and libheif fixes
- undici 7.29.0 → 7.30.0, including a TLS certificate validation bypass fix
- Lockfile updates for source-map-js, brace-expansion, js-yaml, and nanoid
- Electron 44 fixes sandbox and context-isolation bypasses; the electron-builder update
  brings fixed tar, xmldom, and extract-zip

## [0.2.9] - 2026-08-01

Maintenance release. No user-facing feature changes.

### Added

- GitHub Actions CI workflow running lint and build on pull requests and pushes to `master`
- `Lint and build` as a required status check on `master`, with admin bypass retained

### Changed

- Next.js 16.1.6 → 16.2.12; React and React DOM 19.2.5 → 19.2.8
- `@supabase/ssr` 0.10.2 → 0.12.3 — 47 commits upstream, concentrated in cookie handling
- `@supabase/supabase-js` 2.103.0 → 2.110.8
- TypeScript 5.9.3 → 6.0.3
- `@types/node` 25 → 26, matching the Node 26 runtime
- Tailwind CSS 4.2.1 → 4.3.3; ESLint 9.39.3 → 9.39.5

### Fixed

- `fade-collapse.ts`: the two deliberate forced reflows are now written as
  `void element.offsetHeight`, preserving the layout flush while making the intent
  legible to the linter
- Cleared all outstanding lint problems; `npm run lint` now exits clean

### Removed

- `@types/cheerio`, a stub package — cheerio 1.x ships its own type definitions

### Known limitations

- TypeScript 7 and ESLint 10 are blocked upstream: `typescript-eslint` does not yet
  support TS 7, and `eslint-config-next` bundles plugins capped at ESLint 9

## [0.2.8] - 2026-04-17

### Added

- Electron desktop app with OAuth deep-link auth flow
- Desktop app build instructions in the README
- Electron dev icon and lockfile
- Header on the login page, including the version display
- Combined `schema.sql` alongside updated docs
- README badges

### Changed

- Renamed the package to `tldrq`
- Share dialog converted to a centered modal with a title and close button
- Bulk import rendered as a modal dialog, preventing icon bar layout shift
- Bulk import shows browser tab gathering instructions by default, replacing
  collapsible details with static content
- Import moved to an icon button next to download in the toolbar
- Import and export icons swapped; both tooltips updated
- Bookmark list fades out during refresh
- Login header structure matched to the authenticated header layout

### Fixed

- Desktop OAuth now redirects via HTTPS instead of a custom protocol
- Electron OAuth starts the flow in the system browser for PKCE
- Local HTTP server used for Electron OAuth token handoff
- Stale browser session cleared before the desktop OAuth flow
- Desktop auth pages wrapped in Suspense for `useSearchParams`
- Electron window drag behavior on navigation
- Suppressed legitimate set-state-in-effect lint errors

## [0.2.7] - 2026-03-10

### Added

- Shared views with custom titles and search
- Custom favicon and Apple Touch Icon

### Changed

- Gold header text in dark mode
- Cache-busting query param on the favicon link
- Tooltip copy updates

## [0.2.6] - 2026-03-10

### Changed

- Bookmark creation message now mentions drag-and-drop support

## [0.2.5] - 2026-03-10

### Added

- Drag-and-drop URL support for bookmark creation
- Tooltips on the save and import buttons

### Changed

- Branding updated from "Reading List" to "tldrq.com" across the app and documentation
- Delete animation changed to slide-right then collapse
- Swapped the order of "Set priority" and "Move to collection" in the overflow menu

## [0.2.4] - 2026-03-04

### Changed

- Replaced the disintegrate animation with fade and collapse on bookmark delete

## [0.2.3] - 2026-03-03

### Added

- Tooltips on toolbar buttons
- Browser tab URL export instructions in bulk import, shown per operating system
- URL input field auto-focuses on page load

### Changed

- Delete moved from the overflow menu to a trash icon on the card
- Menu and delete icons aligned
- Delete animation and API call now run concurrently

## [0.2.2] - 2026-03-03

### Added

- Disintegration animation on bookmark delete

## [0.2.1] - 2026-03-03

### Added

- Bulk delete button for displayed bookmarks

### Changed

- Slack login notification includes the OAuth provider
- Save button moved before the collection dropdown
- Timezone suffix removed from the Slack login timestamp

## [0.2.0] - 2026-03-03

### Added

- Local timestamp in the Slack login notification

### Fixed

- Slack login timestamp now renders on the same line

## [0.1.9] - 2026-03-03

### Added

- Auth error message shown on the login page

## [0.1.8] - 2026-03-03

### Added

- Bulk URL import from `.txt` files
- URL format validation, flagging invalid URLs on import
- Visual feedback during bookmark deletion, plus a delete animation

### Changed

- Slack notification moved from bookmark creation to user login
- Shared helpers extracted; mutation error handling added
- Parenthetical removed from bulk import instructions

### Fixed

- Slack webhook awaited to prevent serverless runtime termination

## [0.1.7] - 2026-03-03

### Added

- Slack notification on bookmark creation
- Error logging for the Slack webhook

### Fixed

- Duplicate bookmark URLs prevented, with an error message

## [0.1.6] - 2026-03-03

### Added

- Rich GitHub and GitLab repo metadata: stars, forks, and language
- Repos default collection with GitHub/GitLab auto-categorization
- oEmbed support for Vimeo, TikTok, Spotify, Reddit, SoundCloud, Flickr,
  SlideShare, and Instagram
- Export button to download displayed URLs as a text file
- Bookmark count and refresh button above the list
- GitHub icon link in the header
- `CLAUDE.md`, `llms.txt`, `drop_all.sql`, and Vercel deployment instructions

### Changed

- Articles is now the default collection for uncategorized URLs
- GitHub OAuth button moved above Google on the login page
- SQL migrations consolidated into a single schema file
- Docs moved to a `docs/` folder
- Spin animation on the refresh button when clicked
- User name and email aligned left in the header

### Fixed

- Tweet thumbnail fetched from the OG image tag

## [0.1.5] - 2026-03-02

### Added

- Four-level priority system for bookmarks
- Collection badge on bookmark cards, with the current collection highlighted in the menu
- User name and avatar from the OAuth provider shown in the header

### Changed

- Dark mode is now the default theme
- Collections and Filters grouped into a single collapsible section

## [0.1.3] - 2026-03-02

### Added

- Twitter/X tweet display
- Auto-collection for tweets and videos

### Changed

- Collections sorted alphabetically
- Version display moved to the header, next to the app title

## [0.1.1] - 2026-03-02

### Added

- Light/dark mode toggle with `localStorage` persistence
- Version footer
- Deployment documentation for Vercel and Supabase

### Changed

- YouTube oEmbed API used for reliable video titles and thumbnails

## [0.1.0] - 2026-03-02

### Added

- Initial implementation of the Reading List web app

[0.3.0]: https://github.com/pambrose/tldrq/compare/0.2.14...0.3.0
[0.2.14]: https://github.com/pambrose/tldrq/compare/0.2.13...0.2.14
[0.2.13]: https://github.com/pambrose/tldrq/compare/0.2.12...0.2.13
[0.2.12]: https://github.com/pambrose/tldrq/compare/0.2.11...0.2.12
[0.2.11]: https://github.com/pambrose/tldrq/compare/0.2.10...0.2.11
[0.2.10]: https://github.com/pambrose/tldrq/compare/0.2.9...0.2.10
[0.2.9]: https://github.com/pambrose/tldrq/compare/0.2.8...0.2.9
[0.2.8]: https://github.com/pambrose/tldrq/compare/0.2.7...0.2.8
[0.2.7]: https://github.com/pambrose/tldrq/compare/0.2.6...0.2.7
[0.2.6]: https://github.com/pambrose/tldrq/compare/0.2.5...0.2.6
[0.2.5]: https://github.com/pambrose/tldrq/compare/0.2.4...0.2.5
[0.2.4]: https://github.com/pambrose/tldrq/compare/0.2.3...0.2.4
[0.2.3]: https://github.com/pambrose/tldrq/compare/0.2.2...0.2.3
[0.2.2]: https://github.com/pambrose/tldrq/compare/0.2.1...0.2.2
[0.2.1]: https://github.com/pambrose/tldrq/compare/0.2.0...0.2.1
[0.2.0]: https://github.com/pambrose/tldrq/compare/0.1.9...0.2.0
[0.1.9]: https://github.com/pambrose/tldrq/compare/0.1.8...0.1.9
[0.1.8]: https://github.com/pambrose/tldrq/compare/0.1.7...0.1.8
[0.1.7]: https://github.com/pambrose/tldrq/compare/0.1.6...0.1.7
[0.1.6]: https://github.com/pambrose/tldrq/compare/0.1.5...0.1.6
[0.1.5]: https://github.com/pambrose/tldrq/compare/0.1.3...0.1.5
[0.1.3]: https://github.com/pambrose/tldrq/compare/0.1.1...0.1.3
[0.1.1]: https://github.com/pambrose/tldrq/compare/0.1.0...0.1.1
[0.1.0]: https://github.com/pambrose/tldrq/commits/0.1.0
