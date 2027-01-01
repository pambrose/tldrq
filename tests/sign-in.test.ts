import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { inspect } from "node:util";
import { createAppDatabase } from "./database";

const SITE = "https://tldrq.test";

let database: Awaited<ReturnType<typeof createAppDatabase>>;
let auth: typeof import("@/lib/auth").auth;
let pool: typeof import("@/lib/db/client").pool;
let githubUser: { id: number; email: string; verified: boolean };
const slackMessages: string[] = [];
const realFetch = globalThis.fetch;

before(async () => {
  database = await createAppDatabase();
  Object.assign(process.env, {
    BETTER_AUTH_URL: SITE,
    BETTER_AUTH_SECRET: "test-only-4f1c9a7be2d85036c1f7a90b6e3d2845",
    GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "secret",
    GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret",
    SLACK_WEBHOOK_URL: "https://slack.test/hook",
  });
  // Stands in for GitHub and Slack
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/login/oauth/access_token")) return Response.json({ access_token: "gh-token", token_type: "bearer", scope: "user:email" });
    if (url.endsWith("api.github.com/user")) return Response.json({ id: githubUser.id, login: "alice", name: "Alice A", email: githubUser.email, avatar_url: "https://img.example/a" });
    if (url.endsWith("api.github.com/user/emails")) return Response.json([{ email: githubUser.email, primary: true, verified: githubUser.verified }]);
    if (url.startsWith("https://slack.test/")) {
      slackMessages.push(JSON.parse(String(init?.body)).text);
      return new Response("ok");
    }
    throw new Error(`Unexpected request to ${url}`);
  }) as typeof fetch;
  ({ auth } = await import("@/lib/auth"));
  ({ pool } = await import("@/lib/db/client"));
});

after(async () => {
  globalThis.fetch = realFetch;
  await pool.end();
  await database.drop();
});

beforeEach(async () => {
  await pool.query('truncate "user", verification cascade');
  slackMessages.length = 0;
  githubUser = { id: 2222, email: "alice@example.com", verified: true };
});

const cookiesFrom = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

async function signIn(callbackURL = "/") {
  const start = await auth.handler(new Request(`${SITE}/api/auth/sign-in/social`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: SITE },
    body: JSON.stringify({ provider: "github", callbackURL, errorCallbackURL: "/login?error=auth" }),
  }));
  if (!start.ok) return { start, callback: start, cookie: "" };
  const authorize = new URL((await start.json()).url);
  assert.equal(authorize.searchParams.get("redirect_uri"), `${SITE}/api/auth/callback/github`);
  const callback = await auth.handler(new Request(
    `${SITE}/api/auth/callback/github?code=x&state=${authorize.searchParams.get("state")}`,
    { headers: { Cookie: cookiesFrom(start) } }
  ));
  return { start, callback, cookie: cookiesFrom(callback) };
}

const sessionFor = (cookie: string) => auth.api.getSession({ headers: new Headers({ Cookie: cookie }) });

test("a new user gets a session, the default collections and a Slack notice", async () => {
  const { callback, cookie } = await signIn();
  assert.equal(new URL(callback.headers.get("location")!, SITE).href, `${SITE}/`);
  const session = await sessionFor(cookie);
  assert.equal(session?.user.email, "alice@example.com");
  assert.match(session!.user.id, /^[0-9a-f-]{36}$/);
  const { rows } = await pool.query("select name from collections where user_id = $1 order by name", [session!.user.id]);
  assert.deepEqual(rows.map((r) => r.name), ["Articles", "Repos", "Tweets", "Videos"]);
  assert.match(slackMessages.join(), /Alice A just logged in via Github/);
  const { rows: [account] } = await pool.query("select access_token from account");
  assert.notEqual(account.access_token, "gh-token");
});

test("a user copied from Supabase keeps their ID", async () => {
  const id = "00000000-0000-4000-8000-00000000000a";
  await pool.query(`insert into "user" (id, name, email, email_verified) values ($1, 'Alice', 'alice@example.com', true)`, [id]);
  await pool.query(`insert into account (user_id, provider_id, account_id) values ($1, 'github', '2222')`, [id]);
  githubUser.email = "changed@example.com"; // matched by GitHub's ID, not by email
  assert.equal((await sessionFor((await signIn()).cookie))?.user.id, id);
  assert.equal((await pool.query('select 1 from "user"')).rowCount, 1);
});

test("an unverified GitHub email can't take over an existing account", async () => {
  await pool.query(`insert into "user" (name, email, email_verified) values ('Alice', 'alice@example.com', true)`);
  githubUser = { id: 9999, email: "alice@example.com", verified: false };
  const { callback, cookie } = await signIn();
  assert.match(callback.headers.get("location")!, /\/login\?error=/);
  assert.equal(await sessionFor(cookie), null);
});

test("a callback that matches no sign-in goes to the login page", async () => {
  const res = await auth.handler(new Request(`${SITE}/api/auth/callback/github?code=x&state=unknown`));
  assert.equal(res.status, 302);
  const location = new URL(res.headers.get("location")!, SITE);
  assert.equal(location.origin + location.pathname, `${SITE}/login`);
  assert.ok(location.searchParams.get("error"));
});

test("sign-in won't return to another site", async () => {
  for (const url of ["https://other.example/", "//other.example", "/\\other.example", "@other.example"]) {
    const { start } = await signIn(url);
    assert.equal(start.status, 403, url);
  }
});

test("the desktop app's token works once, and only a signed-in user can get one", async () => {
  const { cookie } = await signIn("/auth/callback-desktop?port=51234");
  await assert.rejects(auth.api.generateOneTimeToken({ headers: new Headers() }));
  const { token } = await auth.api.generateOneTimeToken({ headers: new Headers({ Cookie: cookie }) });
  const verify = () => auth.handler(new Request(`${SITE}/api/auth/one-time-token/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: SITE },
    body: JSON.stringify({ token }),
  }));
  const first = await verify();
  assert.equal((await sessionFor(cookiesFrom(first)))?.user.email, "alice@example.com");
  assert.equal((await verify()).status, 400);
  const fromBrowser = await auth.handler(new Request(`${SITE}/api/auth/one-time-token/generate`, { headers: { Cookie: cookie } }));
  assert.equal(fromBrowser.status, 400);
});

test("signing out ends the session", async () => {
  const { cookie } = await signIn();
  await auth.handler(new Request(`${SITE}/api/auth/sign-out`, { method: "POST", headers: { Cookie: cookie, Origin: SITE } }));
  assert.equal(await sessionFor(cookie), null);
});

test("a database failure isn't mistaken for being signed out, or logged with its token", async (t) => {
  const { cookie } = await signIn();
  const { rows: [{ token }] } = await pool.query("select token from session");
  const logged = t.mock.method(console, "error", () => {});
  await pool.query("alter table session rename to session_gone");
  try {
    await assert.rejects(sessionFor(cookie));
    const output = logged.mock.calls.map((c) => inspect(c.arguments, { depth: 10 })).join();
    assert.match(output, /relation "session" does not exist/);
    assert.ok(!output.includes(token), "the session token was logged");
  } finally {
    await pool.query("alter table session_gone rename to session");
  }
});
