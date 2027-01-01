import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createAppDatabase, runMigrations } from "./database";

type Queries = typeof import("@/lib/db/queries");

let database: Awaited<ReturnType<typeof createAppDatabase>>;
let q: Queries;
let pool: typeof import("@/lib/db/client").pool;
let alice: string;
let bob: string;

const MISSING_ID = "00000000-0000-4000-8000-000000000000";

before(async () => {
  database = await createAppDatabase();
  q = await import("@/lib/db/queries");
  ({ pool } = await import("@/lib/db/client"));
});

after(async () => {
  await pool.end();
  await database.drop();
});

beforeEach(async () => {
  await pool.query('truncate "user" cascade');
  const { rows } = await pool.query(
    `insert into "user" (name, email) values ('Alice', 'alice@example.com'), ('Bob', 'bob@example.com') returning id`
  );
  [alice, bob] = rows.map((r) => r.id);
});

const urls = (bookmarks: { url: string }[]) => bookmarks.map((b) => b.url).sort();

test("running migrations again changes nothing", () => {
  assert.match(runMigrations(database.url), /up to date/);
});

test("a user sees only their own rows", async () => {
  await q.createCollection(alice, "Alice's");
  await q.createCollection(bob, "Bob's");
  await q.createBookmark(alice, { url: "https://a.example" });
  await q.createBookmark(bob, { url: "https://b.example" });

  assert.deepEqual(urls(await q.listBookmarks(bob)), ["https://b.example"]);
  assert.deepEqual((await q.listCollections(bob)).map((c) => c.name), ["Bob's"]);
  assert.equal(await q.hasBookmark(bob, "https://a.example"), false);
  assert.equal(await q.hasBookmark(alice, "https://a.example"), true);
});

test("no filter reaches another user's bookmarks", async () => {
  const collection = await q.createCollection(alice, "Private");
  await q.createBookmark(alice, {
    url: "https://a.example", title: "secret", priority: "urgent", collection_id: collection.id,
  });
  for (const filters of [
    { collection: collection.id }, { collection: "uncategorized" }, { filter: "read" }, { filter: "unread" },
    { priority: "urgent" }, { search: "secret" }, { search: "' or 1=1 --" }, { sort: "priority" },
  ]) {
    assert.deepEqual(await q.listBookmarks(bob, filters), [], JSON.stringify(filters));
  }
});

test("a user can't change or delete another user's rows", async () => {
  const collection = await q.createCollection(alice, "Alice's");
  const bookmark = await q.createBookmark(alice, { url: "https://a.example", collection_id: collection.id });

  assert.equal(await q.updateBookmark(bob, bookmark.id, { is_read: true }), null);
  assert.equal(await q.updateCollection(bob, collection.id, { name: "Taken", is_public: true, share_slug: "x" }), null);
  await q.deleteBookmark(bob, bookmark.id);
  await q.deleteCollection(bob, collection.id);

  assert.deepEqual(await q.listBookmarks(alice), [bookmark]);
  assert.deepEqual(await q.listCollections(alice), [collection]);
});

test("a user can't file or share into another user's collection", async () => {
  const collection = await q.createCollection(alice, "Alice's");
  const bookmark = await q.createBookmark(bob, { url: "https://b.example" });
  const refused = q.CollectionNotFoundError;

  await assert.rejects(q.createBookmark(bob, { url: "https://c.example", collection_id: collection.id }), refused);
  await assert.rejects(q.updateBookmark(bob, bookmark.id, { collection_id: collection.id }), refused);
  await assert.rejects(q.createSharedView(bob, { slug: "s", collection_id: collection.id }), refused);
  await assert.rejects(q.createBookmark(bob, { url: "https://c.example", collection_id: MISSING_ID }), refused);
  await assert.rejects(q.createBookmark(bob, { url: "https://c.example", collection_id: "not-a-uuid" }), refused);
  assert.deepEqual(urls(await q.listBookmarks(bob)), ["https://b.example"]);
});

test("find-or-create and default collections stay with the user", async () => {
  const mine = await q.findOrCreateCollection(alice, "Videos");
  assert.equal(await q.findOrCreateCollection(alice, "Videos"), mine);
  assert.notEqual(await q.findOrCreateCollection(bob, "Videos"), mine);

  await q.ensureDefaultCollections(alice);
  await q.ensureDefaultCollections(alice);
  assert.deepEqual((await q.listCollections(alice)).map((c) => c.name).sort(), [...q.DEFAULT_COLLECTIONS].sort());
  assert.equal((await q.listCollections(bob)).length, 1);

  await q.ensureDefaultCollections(bob);
  assert.equal((await q.listCollections(bob)).length, q.DEFAULT_COLLECTIONS.length);
});

test("filters, search and sorting", async () => {
  const collection = await q.createCollection(alice, "Videos");
  await q.createBookmark(alice, { url: "https://one.example", title: "100% cotton", priority: "low", collection_id: collection.id });
  const two = await q.createBookmark(alice, { url: "https://two.example", description: "snake_case, (really)", priority: "urgent" });
  await q.createBookmark(alice, { url: "https://three.example", site_name: "Snakes" });
  await q.updateBookmark(alice, two.id, { is_read: true });
  const list = async (f: Parameters<Queries["listBookmarks"]>[1]) => (await q.listBookmarks(alice, f)).map((b) => b.url.slice(8, -8));

  assert.deepEqual(await list({}), ["three", "two", "one"]);
  assert.deepEqual(await list({ sort: "priority" }), ["two", "three", "one"]);
  assert.deepEqual(await list({ collection: collection.id }), ["one"]);
  assert.deepEqual(await list({ collection: "uncategorized" }), ["three", "two"]);
  assert.deepEqual(await list({ collection: "not-a-uuid" }), []);
  assert.deepEqual(await list({ filter: "read" }), ["two"]);
  assert.deepEqual(await list({ filter: "unread", priority: "low" }), ["one"]);
  assert.deepEqual(await list({ priority: "nonsense" }), ["three", "two", "one"]);
  assert.deepEqual(await list({ search: "SNAKE" }), ["three", "two"]);
  assert.deepEqual(await list({ search: "snake_" }), ["two"]);
  assert.deepEqual(await list({ search: "0%" }), ["one"]);
  assert.deepEqual(await list({ search: "case, (" }), ["two"]);
});

test("rows have the shape the client expects", async () => {
  const bookmark = await q.createBookmark(alice, { url: "https://a.example", priority: "high" });
  assert.match(bookmark.created_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  assert.equal((bookmark as unknown as { priority_order: number }).priority_order, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(bookmark)), bookmark);
});

test("deleting a collection keeps its bookmarks and removes its share links", async () => {
  const collection = await q.createCollection(alice, "Temp");
  await q.createBookmark(alice, { url: "https://a.example", collection_id: collection.id });
  await q.createSharedView(alice, { slug: "temp", collection_id: collection.id });
  await q.deleteCollection(alice, collection.id);
  assert.equal((await q.listBookmarks(alice))[0].collection_id, null);
  assert.equal(await q.getSharedView("temp"), null);
});

test("a share link shows only the owner's matching bookmarks", async () => {
  const collection = await q.createCollection(alice, "Reading");
  await q.createBookmark(alice, { url: "https://in.example", collection_id: collection.id });
  await q.createBookmark(alice, { url: "https://out.example" });
  await q.createBookmark(bob, { url: "https://bob.example" });
  await q.createSharedView(alice, { slug: "view", collection_id: collection.id, filter: "unread" });
  await q.createSharedView(alice, { slug: "loose", collection_uncategorized: true });
  await q.createSharedView(alice, { slug: "all" });

  assert.deepEqual(urls((await q.getSharedView("view"))!.bookmarks), ["https://in.example"]);
  assert.deepEqual(urls((await q.getSharedView("loose"))!.bookmarks), ["https://out.example"]);
  assert.deepEqual(urls((await q.getSharedView("all"))!.bookmarks), ["https://in.example", "https://out.example"]);
  assert.equal(await q.getSharedView("nope"), null);
});

test("a share link hides a private collection's name", async () => {
  const collection = await q.createCollection(alice, "Secret project");
  await q.createSharedView(alice, { slug: "view", collection_id: collection.id });
  assert.equal((await q.getSharedView("view"))!.collectionName, null);
  await q.updateCollection(alice, collection.id, { is_public: true, share_slug: "pub" });
  assert.equal((await q.getSharedView("view"))!.collectionName, "Secret project");
});

test("inactive share links and private collections show nothing", async () => {
  const collection = await q.createCollection(alice, "Public");
  await q.createBookmark(alice, { url: "https://a.example", collection_id: collection.id });
  await q.updateCollection(alice, collection.id, { is_public: true, share_slug: "pub" });
  assert.deepEqual(urls((await q.getPublicCollection("pub"))!.bookmarks), ["https://a.example"]);

  await pool.query("update collections set is_public = false");
  assert.equal(await q.getPublicCollection("pub"), null);

  await q.createSharedView(alice, { slug: "view" });
  await pool.query("update shared_views set is_active = false");
  assert.equal(await q.getSharedView("view"), null);
});
