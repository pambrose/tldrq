import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { copyFromSupabase } from "../scripts/copy-from-supabase";
import { createDatabase, runMigrations } from "./database";

// The parts of a Supabase project's database that the copy reads
const SUPABASE = `
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
    raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz, deleted_at timestamptz);
  create table auth.identities (id uuid primary key default gen_random_uuid(), provider text, provider_id text,
    user_id uuid, identity_data jsonb, created_at timestamptz, updated_at timestamptz);
  create table collections (id uuid, user_id uuid, name text, is_public boolean, share_slug text, created_at timestamptz);
  create table bookmarks (id uuid, user_id uuid, collection_id uuid, url text, title text, description text,
    image_url text, site_name text, repo_stars integer, repo_forks integer, repo_language text, is_read boolean,
    priority text, priority_order smallint, created_at timestamptz);
  create table shared_views (id uuid, user_id uuid, slug text, collection_id uuid, collection_uncategorized boolean,
    filter text, priority text, sort text, search text, is_active boolean, created_at timestamptz, title text);

  insert into auth.users values
    ('00000000-0000-4000-8000-00000000000a', 'Alice@Example.com', now(), '{"full_name":"Alice A","avatar_url":"https://img.example/a"}', '2026-01-02 03:04:05.123456+00', null, null),
    ('00000000-0000-4000-8000-00000000000b', 'bob@example.com', null, '{}', now(), now(), null),
    ('00000000-0000-4000-8000-00000000000c', null, null, '{}', now(), now(), null);
  insert into auth.identities (provider, provider_id, user_id, identity_data, created_at) values
    ('google', '1111', '00000000-0000-4000-8000-00000000000a', '{"sub":"1111"}', now()),
    ('github', '2222', '00000000-0000-4000-8000-00000000000a', '{"sub":"2222"}', now()),
    ('email', 'x', '00000000-0000-4000-8000-00000000000b', '{}', now());
  insert into collections values
    ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000a', 'Videos', true, 'pubslug1', now()),
    ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-00000000000c', 'Orphan', false, null, now());
  insert into bookmarks values
    ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000c1',
     'https://a.example', 'It''s "quoted" — 日本', null, null, null, 5, 6, 'Kotlin', true, 'urgent', 0, '2026-01-02 03:04:05.123456+00');
  insert into shared_views values
    ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-00000000000a', 'viewslug', null, false, 'unread', null, null, null, true, now(), 'My list');
`;

let databases: Awaited<ReturnType<typeof createDatabase>>[];
let source: pg.Client;
let target: pg.Client;

before(async () => {
  databases = await Promise.all([createDatabase(), createDatabase()]);
  [source, target] = databases.map((d) => new pg.Client({ connectionString: d.url }));
  runMigrations(databases[1].url);
  await Promise.all([source.connect(), target.connect()]);
  await source.query(SUPABASE);
});

after(async () => {
  await Promise.all([source.end(), target.end()]);
  await Promise.all(databases.map((d) => d.drop()));
});

test("copies everything, keeping IDs, and reports what it couldn't map", async () => {
  const report = await copyFromSupabase(source, target);
  assert.deepEqual(report, {
    tables: {
      user: { supabase: 3, copied: 2 },
      account: { supabase: 2, copied: 2 },
      collections: { supabase: 2, copied: 1 },
      bookmarks: { supabase: 1, copied: 1 },
      shared_views: { supabase: 1, copied: 1 },
    },
    skippedUsers: ["00000000-0000-4000-8000-00000000000c"],
    usersWithoutProvider: ["00000000-0000-4000-8000-00000000000b"],
  });

  const one = async (query: string) => (await target.query(query)).rows[0];
  assert.deepEqual(await one(`select id, email, email_verified, name, image, created_at::text from "user" where name = 'Alice A'`), {
    id: "00000000-0000-4000-8000-00000000000a", email: "alice@example.com", email_verified: true, name: "Alice A",
    image: "https://img.example/a", created_at: "2026-01-02 03:04:05.123456+00",
  });
  assert.equal((await one(`select name from "user" where email = 'bob@example.com'`)).name, "bob");
  const accounts = await target.query("select provider_id, account_id from account order by 1");
  assert.deepEqual(accounts.rows, [{ provider_id: "github", account_id: "2222" }, { provider_id: "google", account_id: "1111" }]);

  const columns = "id, user_id, collection_id, url, title, repo_stars, is_read, priority, priority_order, created_at::text";
  assert.deepEqual(await one(`select ${columns} from bookmarks`), (await source.query(`select ${columns} from bookmarks`)).rows[0]);
  assert.equal((await one("select share_slug from collections")).share_slug, "pubslug1");
  assert.deepEqual(await one("select slug, title, filter from shared_views"), { slug: "viewslug", title: "My list", filter: "unread" });
});

test("refuses a target with data, unless told to replace it", async () => {
  await assert.rejects(copyFromSupabase(source, target), /already has users/);
  await target.query("update bookmarks set title = 'changed'");
  await copyFromSupabase(source, target, { replace: true });
  assert.match((await target.query("select title from bookmarks")).rows[0].title, /quoted/);
});

test("a failure leaves the target as it was", async () => {
  await source.query(`insert into bookmarks (id, user_id, url, is_read, priority, created_at) values
    (gen_random_uuid(), '00000000-0000-4000-8000-00000000000a', 'https://bad.example', false, 'not a priority', now())`);
  await assert.rejects(copyFromSupabase(source, target, { replace: true }), /bookmarks_priority_check/);
  assert.equal((await target.query("select count(*)::int as n from bookmarks")).rows[0].n, 1);
});
