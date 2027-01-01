---
icon: lucide/database
---

# Database

tldrq keeps everything in one Postgres database: three tables for its own data, and four for
[sign-in](#sign-in-tables). [Drizzle](https://orm.drizzle.team) defines them in `src/lib/db/schema.ts`, included in
full at the [end of this page](#full-schema).

## collections

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key, default `gen_random_uuid()` |
| `user_id` | `uuid not null` | References `user(id) on delete cascade` |
| `name` | `text not null` | Not unique |
| `is_public` | `boolean not null default false` | Legacy public sharing (see [below](#making-a-collection-public)) |
| `share_slug` | `text unique` | Legacy share code, set while `is_public` is true |
| `created_at` | `timestamptz not null default now()` | |

Index: `idx_collections_user_id`.

## bookmarks

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key, default `gen_random_uuid()` |
| `user_id` | `uuid not null` | References `user(id) on delete cascade` |
| `collection_id` | `uuid` | References `collections(id) on delete set null`; null means Uncategorized |
| `url` | `text not null` | |
| `title`, `description`, `image_url`, `site_name` | `text` | From the [metadata fetcher](metadata.md); nullable |
| `repo_stars`, `repo_forks` | `integer` | GitHub and GitLab only |
| `repo_language` | `text` | GitHub's language, or GitLab's first topic |
| `is_read` | `boolean not null default false` | |
| `priority` | `text not null default 'normal'` | Check: `urgent`, `high`, `normal`, `low` |
| `priority_order` | `smallint generated always as (…) stored` | 0 for urgent, 1 high, 2 normal, 3 low |
| `created_at` | `timestamptz not null default now()` | |

Indexes: `idx_bookmarks_user_id`, `idx_bookmarks_collection_id`, `idx_bookmarks_user_read (user_id, is_read)`,
`idx_bookmarks_priority (user_id, priority)` and
`idx_bookmarks_priority_order (user_id, priority_order, created_at desc)`, which serves the "By priority" sort.

There's no unique constraint on `url`: `POST /api/bookmarks` checks for an existing bookmark with the same URL
before inserting. `priority_order` has to stay in step with `PRIORITY_ORDER` in `src/lib/utils/priority.ts`.

## shared_views

One row per [share link](../user-guide/sharing.md). It stores the view's settings, not its bookmarks.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key |
| `user_id` | `uuid not null` | References `user(id) on delete cascade` |
| `slug` | `text not null unique` | The code in `/share/slug` |
| `title` | `text` | Optional heading |
| `collection_id` | `uuid` | References `collections(id) on delete cascade` |
| `collection_uncategorized` | `boolean not null default false` | The view is Uncategorized |
| `filter` | `text` | Check: `read`, `unread` |
| `priority` | `text` | Check: the four levels |
| `sort` | `text` | Check: `priority` |
| `search` | `text` | |
| `is_active` | `boolean not null default true` | False turns the link off |
| `created_at` | `timestamptz not null default now()` | |

Index: `idx_shared_views_user_id`. Because `collection_id` cascades, deleting a
collection deletes the share links made for it.

## Access control

The database doesn't limit a user to their own rows: the app connects as one database user. `src/lib/db/queries.ts`
does it instead, and it's the only module that reads or writes these three tables. Every function in it takes the
signed-in user's ID and filters by it, and refuses to file a bookmark or make a share link in someone else's
collection. Only the two [share page lookups](#share-page-lookups) work without a user, and a slug limits those.

!!! warning "Adding a query"
    Put it in `queries.ts`, take a `userId`, and filter by it. Then add a case to `tests/queries.test.ts`, which
    checks that one user can't see or change another's rows.

## Share page lookups

`src/app/share/[slug]/page.tsx` tries two functions, and returns 404 if neither finds anything:

1. `getSharedView(slug)` finds the active `shared_views` row with that slug, and runs the dashboard's own query,
   `listBookmarks`, for the view's owner with the view's settings. It returns a collection's name only if the
   collection is public.
2. `getPublicCollection(slug)` finds a public collection with that `share_slug`, the
   [older way of sharing](#making-a-collection-public), and lists its bookmarks.

## Sign-in tables

[Better Auth](authentication.md) owns these, and finds the fields by their property names in `schema.ts`.

| Table | Holds |
|---|---|
| `user` | Name, email address and avatar |
| `account` | The GitHub and Google accounts each user signs in with, by the provider's own ID |
| `session` | Active sessions |
| `verification` | Short-lived values: sign-ins in progress, and the desktop app's one-time tokens |

Deleting a `user` row deletes everything that belongs to that user.

## Share slugs

`generateShareSlug()` in `src/lib/utils/slug.ts` takes 6 random bytes from Node's `crypto.randomBytes` and
base64url-encodes them: 8 characters, 48 bits. That makes a link hard to guess, and nothing lists the active ones.

## Turning off a share link

The app has no control for this. Connect with `railway connect Postgres` and run:

```sql
update shared_views set is_active = false where slug = 'abcd1234';
```

The share page then ignores the row, and the link shows "not found". Deleting the row
works too; setting `is_active` back to true restores the link.

## Making a collection public

Public collections are the older way of sharing, with no control left in the app. The API still supports it:
`PATCH /api/collections/{id}` with `{"is_public": true}` gives the collection a new `share_slug`, and
`{"is_public": false}` clears it. See the [API Reference](api.md).

## Migrations

Migrations are SQL files in `drizzle/`, made from the schema:

1. Change `src/lib/db/schema.ts`.
2. Run `npm run db:generate`, which writes the SQL for the difference. Read it before committing it.
3. Run `npm run db:migrate` to apply it to your local database.

Railway runs `npm run db:migrate` before each deployment. CI fails if the schema has changed without a migration.
The old version keeps serving while a migration runs, so don't drop or rename a column that it still uses.

## TypeScript types

`src/types/database.ts` defines `Collection`, `Bookmark` and `SharedView` to match the tables (`Bookmark` leaves out
`priority_order`). Update it with any schema change.

## Full schema

This is `src/lib/db/schema.ts`, included from the repository:

```ts title="src/lib/db/schema.ts"
--8<-- "src/lib/db/schema.ts"
```
