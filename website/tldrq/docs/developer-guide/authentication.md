---
icon: lucide/key-round
---

# Authentication

tldrq has no passwords: users sign in with GitHub or Google. [Better Auth](https://better-auth.com) runs inside the
app, keeps users and sessions in the app's own Postgres, and puts the session in a cookie. The desktop app signs in
through the system browser and hands the session back to the app.

## The pieces

| File | Holds |
|---|---|
| `src/lib/auth.ts` | The Better Auth configuration: providers, session length, the desktop token and the sign-in hook |
| `src/app/api/auth/[...all]/route.ts` | Better Auth's endpoints, under `/api/auth/` |
| `src/lib/auth-client.ts` | `authClient`, for the browser: starting sign-in, signing out |
| `src/lib/session.ts` | `getCurrentUser()`, for server components and route handlers |
| `src/proxy.ts` | The session check on every request |

Users, sessions and provider accounts are in the `user`, `session`, `account` and `verification` tables
(see [Database](database.md#sign-in-tables)). Access tokens from GitHub and Google are stored encrypted; nothing
uses them after sign-in.

A session lasts 90 days and is extended at most once a day while it's in use. The cookie is `HttpOnly`, so scripts
can't read it.

## The proxy

`src/proxy.ts` (the Next.js 16 name for middleware) runs on every request except `_next/static`, `_next/image`,
`favicon.ico` and image files (`svg`, `png`, `jpg`, `jpeg`, `gif`, `webp`).

It looks the session up in Postgres. If there's no user, any path other than `/login`, `/auth/*`, `/share/*`,
`/api/auth/*` and `/api/health` is redirected to `/login`. That includes `/api/*`: a signed-out API call gets the
redirect before its handler's own 401 check runs. When the check extends the session, the proxy passes the new
cookie on, because pages can't set cookies.

If the database can't be reached, those paths get a 503 instead of the redirect, so an outage doesn't look like a
sign-out. Pages get a short HTML notice that reloads itself, and `/api/*` gets `{ error: "..." }`.

Pages and route handlers check again with `getCurrentUser()`, which also gives them the user ID that every query
needs.

## Web sign-in

``` mermaid
sequenceDiagram
    participant B as Browser
    participant T as tldrq
    participant O as GitHub or Google
    B->>T: POST /api/auth/sign-in/social
    T-->>B: the provider's URL, and a state cookie
    B->>O: authorize
    O-->>B: redirect to /api/auth/callback/provider with a code
    B->>T: GET /api/auth/callback/provider
    T->>O: exchange the code, read the profile
    T->>T: create the session and missing default collections, notify Slack
    T-->>B: redirect to / with the session cookie
```

1. `LoginButtons` (`src/components/auth/login-buttons.tsx`) calls `authClient.signIn.social({ provider, callbackURL: "/" })`.
2. The provider sends the user back to `/api/auth/callback/github` or `/api/auth/callback/google`.
3. Better Auth finds the user by the provider's own ID for them. Failing that, it links the new provider to a user
   with the same email address, if the provider says the address is verified. Failing that, it creates a user.
4. If anything fails, the user lands on `/login?error=…`, and `LoginButtons` shows "Authentication failed. Please
   try again."

Better Auth only redirects to paths on the site itself.

## Default collections and notifications

A hook in `src/lib/auth.ts` runs after each new session is created, for web and desktop sign-in alike. It creates
whichever of Videos, Tweets, Articles and Repos the user doesn't have, and calls `notifySlackUserLogin` (see
[Slack sign-in notifications](configuration.md#slack-sign-in-notifications)). If either fails, the error is logged
and the sign-in goes ahead.

## Desktop sign-in

Electron's window doesn't handle the providers' passkey flows well, so the desktop app signs in through the system
browser and gets the session back over a loopback HTTP server.

``` mermaid
sequenceDiagram
    participant A as Electron app
    participant L as Local server 127.0.0.1
    participant B as System browser
    participant T as tldrq.com
    A->>A: LoginButtons sees Electron, calls window.open
    A->>B: openExternal /auth/login-desktop with provider and port
    B->>T: web sign-in, returning to /auth/callback-desktop
    T-->>B: redirect to 127.0.0.1 port /auth/callback with a single-use token
    B->>L: GET /auth/callback
    L-->>B: Sign-in successful page
    L->>A: load tldrq.com /auth/desktop with the token
    A->>T: exchange the token for the session cookie
    A->>A: load /
```

1. In the app, `LoginButtons` sees `Electron` in the user agent and, instead of starting sign-in, calls
   `window.open(origin + "/auth/login-desktop?provider=…")`.
2. `setWindowOpenHandler` in `electron/main.js` appends `&port=` and the local server's port, and opens the URL in
   the default browser with `shell.openExternal`.
3. In the browser, `src/app/auth/login-desktop/page.tsx` starts the usual web sign-in, with
   `/auth/callback-desktop?port=…` as the page to return to.
4. `src/app/auth/callback-desktop/route.ts` creates a one-time token for the browser's new session and redirects to
   `http://127.0.0.1:<port>/auth/callback?access_token=…&refresh_token=unused`.
5. The app's local server, listening on `127.0.0.1` at a random port since the app started, answers with a page
   reading "Sign-in successful! You can close this tab." and loads `https://tldrq.com/auth/desktop` with the same
   parameters in the main window.
6. `src/app/auth/desktop/page.tsx` sees the Electron user agent, exchanges the token for the session cookie, and
   loads `/`.

The token is left in the browser's history, but it works once and only for 3 minutes. The database holds just a hash
of it. It travels as `access_token`, next to an unused `refresh_token`, because copies of the app built before the
move to Better Auth wait for both names.

The app and that browser share one session, so signing out in either one ends it for both.

A `port` that isn't a whole number from 1 to 65535 sends the browser to `/login?error=auth`
(`src/lib/utils/redirects.ts`).

## Signing out

`SignOutButton` (`src/components/layout/sign-out-button.tsx`) calls `authClient.signOut()`, which deletes the
session, and then `router.push("/login")`. The user's sessions on other devices stay signed in.

## Callback URLs

GitHub and Google only return to addresses registered with them. For each address users sign in from, register:

```text
https://tldrq.com/api/auth/callback/github
https://tldrq.com/api/auth/callback/google
```

`BETTER_AUTH_URL` must be that same address. [Deployment](deployment.md#1-oauth-apps) covers the setup.
