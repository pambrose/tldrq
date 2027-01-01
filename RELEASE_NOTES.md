# Release Notes

Verbatim release notes as published on GitHub, newest first.
For a curated, categorized history see [CHANGELOG.md](CHANGELOG.md).

Dates are the commit date of each tag. Releases 0.1.0 through 0.2.8 were
published to GitHub retroactively on 2026-04-18, so their GitHub publish
timestamps do not reflect when the work landed.

Versions 0.1.2 and 0.1.4 were never released.

---

## v0.3.0 — 2027-01-01

tldrq now runs on Railway, with its own PostgreSQL database, instead of Vercel and Supabase. Your bookmarks, collections and share links have all moved with it. **You need to sign in again once**, with the same GitHub or Google account as before. The desktop app doesn't need an update.

### What you'll notice

- **You stay signed in for longer.** A session lasts 90 days from your last visit.
- **Share links open for everyone.** People signed in to a different tldrq account used to get "not found".
- Search treats `%` and `_` as ordinary characters.

### Security

- Desktop sign-in uses a single-use token that expires in 3 minutes.
- Sign-in redirects accept only a valid port number and pages on this site.
- Stricter checks on share links, collections and bookmarked URLs.

### If you run your own copy

- **Sign-in and the database have changed.** The app now uses Better Auth and connects to PostgreSQL directly, so it needs new settings. [Deployment](https://docs.tldrq.com/developer-guide/deployment/) has the steps.
- `scripts/copy-from-supabase.ts` copies users, collections, bookmarks and share links from Supabase, and keeps their IDs.
- Database migrations run before each deployment, and `/api/health` reports whether the app can reach its database.
- Updating a bookmark or collection that doesn't exist returns 404 instead of 500.

### Development

- **One command to start:** `make dev` runs the app with a local database in Docker. `make help` lists the other commands.
- **Tests** run with `make test`, and in CI.
- **Pull requests go to `develop`.** `make release` moves `master` to it, which puts it live.
- `make electron-build` builds the desktop app. Builds without an Apple certificate get a complete signature again.

### Dependencies

- Added: **better-auth** 1.7, **drizzle-orm** 0.45, **pg** 8.23 and **undici** 8.14
- Removed: **@supabase/ssr** and **@supabase/supabase-js**

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.14...0.3.0

---

## v0.2.14 — 2026-12-30

Security release: a crafted page could crash the server when a signed-in user bookmarked it. Pages are now read without building a document tree, and with limits on size and time. If you run your own copy of tldrq, please update.

### Security

- **Bookmarking a crafted page** could use up the server's memory or CPU, because the whole page was loaded into a document tree. Pages are now scanned in one pass, without a tree.
- **Limits on reading a page.** The server reads at most 5 MB, for up to 5 seconds, and uses whatever has arrived. Neither was limited before.
- **Cheerio is gone**, replaced by `htmlparser2` 12.0.0. That also removes `css-what`, `parse5` and `domutils` 3, closing ten Dependabot alerts.
- **Next.js** 16.4.5 and 16.5.2 fix 15 advisories, five of them high severity.
- **Electron 45.8.2** updates Chromium to 156.0.8078.159.
- **Development tools:** `cross-spawn` 7.0.6 → 7.1.2 (critical) and `js-yaml` 4.3.2 → 4.3.3 (high) in both the web app and `electron/`; `zod` 4.4.3 → 4.6.7 (high), `semver`, `minimatch` and `typescript-eslint` 8.65.0 → 8.77.0 in the web app.
- The web app has no open Dependabot alerts. In `electron/`, 31 remain for **tar** and **minimatch**: `electron-builder` 26.18.0 doesn't allow the fixed versions. Both are only in packaging tools, not in the desktop app itself.

### Bookmark details

- A title no longer includes the titles of the page's inline SVG icons.
- When a page repeats a tag, the first one that isn't empty is used. Tags inside `<noscript>` count too.

### Dependencies

- **Next.js** / **eslint-config-next** 16.4.3 → 16.5.3
- **@supabase/supabase-js** 2.118.0 → 2.121.0
- **Tailwind CSS** / **@tailwindcss/postcss** 4.3.3 → 4.3.5
- **@types/node** 26.6.6 → 26.6.12, **@types/react** 19.3.0 → 19.3.4
- Desktop wrapper: **Electron** 45.1.0 → 45.8.2
- **astral-sh/setup-uv** 10.3.3 → 10.4.2 and **actions/upload-pages-artifact** 5.0.0 → 5.0.1 in the documentation workflow

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.13...0.2.14

---

## v0.2.13 — 2026-11-08

tldrq now handles Supabase outages cleanly: pages that could hang for a minute fail straight away with a clear message, and an outage no longer looks like being signed out. The dashboard also loads faster, and this release includes security and dependency updates.

### Reliability

- **Fails fast during an outage.** Reads on the server no longer retry, which could hold a page open for about 30 seconds per read.
- **An outage isn't a sign-out.** If Supabase Auth can't be reached, you get a notice that reloads itself instead of being sent to the sign-in page. API calls get a `503` with `{ "error": "..." }`.
- **Failed reads are reported.** You now see an error page with a **Try again** button, rather than an empty dashboard or a 404 for a share link that exists.

### Performance

- The dashboard shows a **loading skeleton** while your bookmarks load.
- The dashboard's two reads run in parallel, and the layout uses `getClaims()` so that, with asymmetric signing keys, the proxy's check is the only Auth round trip for a page.

### Security

- **undici** 7.30.0 → 7.30.1 in both the web app and `electron/`, fixing seven advisories
- The **minimatch** alerts (GHSA-g3hv-75wg-m249) are dismissed as tolerable risk: the fixed release is blocked by version ranges in ESLint 9's plugins, `typescript-estree`, and `electron-builder`, and it is only in lint and packaging tools, not in either app. No Dependabot alerts remain open.

### Dependencies

- **Next.js** / **eslint-config-next** 16.4.1 → 16.4.3
- **@supabase/supabase-js** 2.117.3 → 2.118.0
- **@types/node** 26.6.5 → 26.6.6
- Desktop wrapper: **Electron** 44.7.2 → 45.1.0, **electron-builder** 26.15.3 → 26.18.0
- **astral-sh/setup-uv** 10.3.0 → 10.3.3 in the documentation workflow

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.12...0.2.13

---

## v0.2.12 — 2026-10-21

Security release: Next.js 16.4.1 fixes two critical remote code execution advisories. tldrq also has a documentation site now, at https://docs.tldrq.com. No app feature changes.

### Security

- **Next.js 16.4.1** fixes two critical remote code execution advisories (`use cache` functions returning typed arrays, Image Optimization API with SVG files) and a high-severity denial of service in App Router Server Actions
- **Electron 44.7.2** (with 44.7.1) updates Chromium to 152.0.7977.149 and backports ANGLE, Chromium, PDFium, and V8 fixes
- The **sprintf-js** alert in `electron/` noted in v0.2.10 is dismissed as tolerable risk: no fixed release exists, and it is only in the tooling that downloads Electron, not in either app. No Dependabot alerts remain open.

### Documentation

- New documentation site at **https://docs.tldrq.com**, with a User Guide (9 pages) and a Developer Guide (11 pages). The schema, both `package.json` files, the workflows, and the Dependabot config are included directly from the repository, so the pages can't drift from them.
- A **Documentation** workflow builds the site on pull requests and deploys it to GitHub Pages from `master`.

### Dependencies

- **Next.js** / **eslint-config-next** 16.4.0 → 16.4.1, **React** / **React DOM** 19.3.0 → 19.3.1
- **@types/node** 26.6.4 → 26.6.5
- Desktop wrapper: **Electron** 44.7.0 → 44.7.2
- **astral-sh/setup-uv** 10.2.0 → 10.3.0 in the documentation workflow

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.11...0.2.12

---

## v0.2.11 — 2026-10-15

Bug-fix release: sign-out no longer ends your sessions on other devices, and bookmark thumbnails with relative image paths now load.

### Fixes

- **Sign-out is local to the current browser.** The **Sign out** button and the desktop app's sign-in hand-off both called Supabase's `signOut()` with its default global scope, which revokes every session the user has. Every desktop sign-in therefore signed the user out on all their other devices. Both now end only the current browser's session.
- **Relative thumbnail URLs are resolved.** When a page's `og:image` is a relative path (such as `/marketing/og-image.png`), it was saved as-is and then loaded from tldrq.com, which returned 404. The scraper now resolves it against the bookmarked page, and existing bookmarks are resolved when displayed, so no data migration is needed.

### Behavior changes

- `og:image` values that are not http(s) URLs, such as `data:` URIs, are no longer stored or displayed.

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.10...0.2.11

---

## v0.2.10 — 2026-10-15

Security and maintenance release. No user-facing feature changes. This release clears 100 Dependabot security alerts, including three critical remote code execution advisories in Next.js.

### Security

- **Next.js 16.4.0** fixes three critical remote code execution advisories (Image Optimization API with AVIF files, `next/og` `ImageResponse`, Windows-hosted servers), along with SSRF in Image Optimization and SSG/ISR cache poisoning
- **sharp** 0.34.5 → 0.35.5, picking up libvips, librsvg, and libheif fixes
- **undici** 7.29.0 → 7.30.0, including a TLS certificate validation bypass fix
- Lockfile updates for **source-map-js**, **brace-expansion**, **js-yaml**, and **nanoid**
- **Electron 44** fixes sandbox and context-isolation bypasses; the **electron-builder** update brings fixed **tar**, **xmldom**, and **extract-zip**
- In total: 100 alerts resolved (4 critical, 57 high, 33 medium, 6 low) — 38 in the web app, 62 in `electron/`

### Dependencies

- **Next.js** / **eslint-config-next** 16.2.12 → 16.4.0, **React** / **React DOM** 19.2.8 → 19.3.0
- **@supabase/ssr** 0.12.3 → 0.12.7, **@supabase/supabase-js** 2.110.8 → 2.117.3
- **@types/node** 26.1.1 → 26.6.4, **@types/react** / **@types/react-dom** → 19.3.0
- Desktop wrapper: **Electron** 35.7.5 → 44.7.0, **electron-builder** 26.8.1 → 26.15.3

### Tooling

- Added Dependabot version updates: weekly checks for npm at the root and in `electron/`, plus GitHub Actions, each with a 7-day cooldown
- Dependabot ignores TypeScript and ESLint major updates until the toolchain supports them
- Added `CHANGELOG.md` and `RELEASE_NOTES.md`

### Known limitations

- TypeScript 7 and ESLint 10 remain blocked upstream. TypeScript 7 drops the JavaScript compiler API that the Next.js build type-check and `typescript-eslint` load, and `eslint-config-next` bundles an `eslint-plugin-react` that crashes on ESLint 10.
- One medium alert remains open: `sprintf-js` in `electron/`, which has no fixed release yet. It is only used by electron-builder's download tooling and is not part of the app.

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.9...0.2.10

---

## v0.2.9 — 2026-08-01

Maintenance release. No user-facing feature changes — this is a dependency refresh plus the repo's first CI setup.

### Dependencies

- **Next.js** 16.1.6 → 16.2.12, **React** / **React DOM** 19.2.5 → 19.2.8
- **@supabase/ssr** 0.10.2 → 0.12.3 — 47 commits upstream, concentrated in cookie handling
- **@supabase/supabase-js** 2.103.0 → 2.110.8
- **TypeScript** 5.9.3 → 6.0.3
- **@types/node** 25 → 26, matching the Node 26 runtime
- **Tailwind CSS** 4.2.1 → 4.3.3, **ESLint** 9.39.3 → 9.39.5
- Removed **@types/cheerio**, a stub package — cheerio 1.x ships its own type definitions

### Tooling

- Added a GitHub Actions CI workflow running lint and build on pull requests and pushes to `master`
- Made `Lint and build` a required status check on `master`, with admin bypass retained
- Cleared all outstanding lint problems; `npm run lint` now exits clean

### Fixes

- `fade-collapse.ts`: the two deliberate forced reflows are now written as `void element.offsetHeight`, preserving the layout flush while making the intent legible to the linter

### Known limitations

TypeScript 7 and ESLint 10 are both blocked upstream. `typescript-eslint` does not yet support TS 7 ([typescript-eslint#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940)), and `eslint-config-next` bundles plugins capped at ESLint 9.

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.8...0.2.9

---

## v0.2.8 — 2026-04-17

### Changes

- Rename package to tldrq, bump to 0.2.8, add README badges (#4)
- Update import and export button tooltips
- Swap import and export icons and update export tooltip
- Convert share dialog to centered modal with title
- Add close button to share popup dialog
- Render bulk import as modal dialog to prevent icon bar layout shift
- Replace collapsible details with static content in bulk import
- Show browser tab gathering instructions by default in bulk import
- Fade out bookmark list during refresh
- Move import to icon button next to download in toolbar
- Match login header structure to authenticated header layout
- Add gap between title and version in login header
- Add version to login page header
- Add header to login page and fix Electron drag on navigation
- Add desktop app build instructions to README
- Add Electron dev icon and lockfile
- Clear stale browser session before desktop OAuth flow
- Use local HTTP server for Electron OAuth token handoff
- Fix desktop OAuth: redirect via HTTPS instead of custom protocol
- Wrap desktop auth pages in Suspense for useSearchParams
- Fix Electron OAuth by starting flow in system browser for PKCE
- Add Electron desktop app with OAuth deep-link auth flow
- Add combined schema.sql and update docs
- Suppress legitimate set-state-in-effect lint errors

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.7...0.2.8

---

## v0.2.7 — 2026-03-10

### Changes

- Add shared views with custom titles, search, and tooltip updates
- Add cache-busting query param to favicon link
- Add Apple Touch Icon and refine favicon colors
- Add custom favicon and gold header text in dark mode

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.6...0.2.7

---

## v0.2.6 — 2026-03-10

### Changes

- Bump version to 0.2.6
- Refine bookmark creation message to mention drag-and-drop support

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.5...0.2.6

---

## v0.2.5 — 2026-03-10

### Changes

- Bump version to 0.2.5
- Add drag-and-drop URL support for bookmark creation
- Update branding from "Reading List" to "tldrq.com" across app and documentation
- Add tooltip to save button
- Add tooltip to import button
- Change delete animation to slide-right then collapse
- Swap order of Set priority and Move to collection in overflow menu

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.4...0.2.5

---

## v0.2.4 — 2026-03-04

### Changes

- Replace disintegrate animation with fade+collapse on bookmark delete, bump to 0.2.4 (#3)

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.3...0.2.4

---

## v0.2.3 — 2026-03-03

### Changes

- Add tooltips to toolbar buttons, align menu/delete icons, bump to 0.2.3
- Move delete button from overflow menu to trash icon on card
- Show OS-specific browser tab export instructions in bulk import
- Add browser tab URL export instructions to bulk import
- Auto-focus URL input field on page load
- Run delete animation and API call concurrently

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.2...0.2.3

---

## v0.2.2 — 2026-03-03

### Changes

- Add disintegration animation on bookmark delete, bump to 0.2.2

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.1...0.2.2

---

## v0.2.1 — 2026-03-03

### Changes

- Add bulk delete button for displayed bookmarks (#2)
- Include OAuth provider in Slack login notification
- Move Save button before collection dropdown
- Remove timezone suffix from Slack login timestamp

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.2.0...0.2.1

---

## v0.2.0 — 2026-03-03

### Changes

- Fix Slack login timestamp on same line, bump to 0.2.0
- Include local timestamp in Slack login notification

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.1.9...0.2.0

---

## v0.1.9 — 2026-03-03

### Changes

- Show auth error message on login page

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.1.8...0.1.9

---

## v0.1.8 — 2026-03-03

### Changes

- Add delete animation and bump version to 0.1.8
- Validate URL format and flag invalid URLs on import
- Remove parenthetical from bulk import instructions
- Refactor: extract shared helpers, add mutation error handling
- Move Slack notification from bookmark creation to user login
- Add bulk URL import from .txt files
- Add visual feedback during bookmark deletion
- Reapply "Await Slack webhook to fix serverless runtime termination"
- Revert "Await Slack webhook to fix serverless runtime termination"
- Await Slack webhook to fix serverless runtime termination

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.1.7...0.1.8

---

## v0.1.7 — 2026-03-03

### Changes

- Bump version to 0.1.7
- Add error logging to Slack webhook for debugging
- Prevent duplicate bookmark URLs with error message
- Add Slack notification on bookmark creation (#1)

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.1.6...0.1.7

---

## v0.1.6 — 2026-03-03

### Changes

- Make Articles the default collection for uncategorized URLs
- Move GitHub OAuth button above Google on login page
- Add rich GitHub/GitLab repo metadata (stars, forks, language)
- Add Repos default collection with GitHub/GitLab auto-categorization
- Add Vercel deployment instructions to README and Articles default collection
- Add oEmbed support for Vimeo, TikTok, Spotify, Reddit, SoundCloud, Flickr, SlideShare, and Instagram
- Add GitHub icon link to header
- Add CLAUDE.md, move docs to docs/ folder
- Update README, add llms.txt and drop_all.sql
- Consolidate SQL migrations into a single schema file
- Add export button to download displayed URLs as text file
- Add spin animation to refresh button on click
- Add bookmark count and refresh button above list
- Align user name and email to the left in header
- Fetch tweet thumbnail from OG image tag

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.1.5...0.1.6

---

## v0.1.5 — 2026-03-02

### Changes

- Show collection badge on bookmark cards and highlight current in menu
- Display user name and avatar from OAuth provider in header
- Make dark mode the default theme
- Group Collections and Filters into a single collapsible section
- Add 4-level priority system for bookmarks

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.1.3...0.1.5

---

## v0.1.3 — 2026-03-02

### Changes

- Sort collections alphabetically and bump to 0.1.3
- Add Twitter/X tweet display and auto-collection for tweets and videos
- Move version display to header next to app title

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.1.1...0.1.3

---

## v0.1.1 — 2026-03-02

### Changes

- Add version footer and bump to 0.1.1
- Use YouTube oEmbed API for reliable video titles and thumbnails
- Add light/dark mode toggle with localStorage persistence
- Update .gitignore and add deployment documentation for Vercel and Supabase

**Full Changelog**: https://github.com/pambrose/tldrq/compare/0.1.0...0.1.1

---

## v0.1.0 — 2026-03-02

### Changes

- Implement Reading List web app
- Add .worktrees to .gitignore
- Initial commit with .gitignore

**Full Changelog**: https://github.com/pambrose/tldrq/commits/0.1.0

