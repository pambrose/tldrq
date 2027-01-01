// The only module that reads or writes collections, bookmarks and shared_views.
//
// The database doesn't limit users to their own rows, so these functions must. Each one
// takes the signed-in user's ID and filters by it, except the public share lookups at the
// end, which are limited by slug. tests/queries.test.ts checks this.

import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "./client";
import { bookmarks, collections, shared_views } from "./schema";
import { PRIORITY_LEVELS } from "@/lib/utils/priority";
import type { Priority } from "@/lib/utils/priority";
import type { Bookmark, Collection, SharedView } from "@/types/database";

export const DEFAULT_COLLECTIONS = ["Videos", "Tweets", "Articles", "Repos"];

export class CollectionNotFoundError extends Error {
  constructor() {
    super("Collection not found");
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Postgres raises an error when a uuid column is compared with anything else. An ID from a
// URL or request body that isn't a UUID simply matches nothing.
function idEquals(column: Parameters<typeof eq>[0], id: string): SQL {
  return typeof id === "string" && UUID.test(id) ? eq(column, id) : sql`false`;
}

async function assertOwnsCollection(userId: string, collectionId: string) {
  const [row] = await db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.user_id, userId), idEquals(collections.id, collectionId)));
  if (!row) throw new CollectionNotFoundError();
}

// --- Bookmarks ---

export interface BookmarkFilters {
  /** A collection's ID, or "uncategorized" */
  collection?: string | null;
  /** "read" or "unread" */
  filter?: string | null;
  priority?: string | null;
  search?: string | null;
  /** "priority", or newest first */
  sort?: string | null;
}

/** A user's bookmarks matching the filters. Values that aren't valid filters are ignored. */
export async function listBookmarks(userId: string, filters: BookmarkFilters = {}): Promise<Bookmark[]> {
  const { collection, filter, priority, search, sort } = filters;
  const where: SQL[] = [eq(bookmarks.user_id, userId)];

  if (collection === "uncategorized") where.push(isNull(bookmarks.collection_id));
  else if (collection) where.push(idEquals(bookmarks.collection_id, collection));

  if (filter === "read") where.push(eq(bookmarks.is_read, true));
  else if (filter === "unread") where.push(eq(bookmarks.is_read, false));

  if (priority && (PRIORITY_LEVELS as readonly string[]).includes(priority)) {
    where.push(eq(bookmarks.priority, priority as Priority));
  }

  if (search) {
    const term = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    where.push(
      or(
        ilike(bookmarks.title, term),
        ilike(bookmarks.description, term),
        ilike(bookmarks.url, term),
        ilike(bookmarks.site_name, term)
      )!
    );
  }

  const newestFirst = desc(bookmarks.created_at);
  return db
    .select()
    .from(bookmarks)
    .where(and(...where))
    .orderBy(...(sort === "priority" ? [asc(bookmarks.priority_order), newestFirst] : [newestFirst]));
}

export async function hasBookmark(userId: string, url: string): Promise<boolean> {
  const rows = await db
    .select({ id: bookmarks.id })
    .from(bookmarks)
    .where(and(eq(bookmarks.user_id, userId), eq(bookmarks.url, url)))
    .limit(1);
  return rows.length > 0;
}

type NewBookmark = Omit<typeof bookmarks.$inferInsert, "id" | "user_id" | "created_at">;

export async function createBookmark(userId: string, values: NewBookmark): Promise<Bookmark> {
  if (values.collection_id) await assertOwnsCollection(userId, values.collection_id);
  const [row] = await db
    .insert(bookmarks)
    .values({ ...values, user_id: userId })
    .returning();
  return row;
}

export async function updateBookmark(
  userId: string,
  id: string,
  updates: { is_read?: boolean; collection_id?: string | null; priority?: Priority }
): Promise<Bookmark | null> {
  if (updates.collection_id) await assertOwnsCollection(userId, updates.collection_id);
  const [row] = await db
    .update(bookmarks)
    .set(updates)
    .where(and(eq(bookmarks.user_id, userId), idEquals(bookmarks.id, id)))
    .returning();
  return row ?? null;
}

export async function deleteBookmark(userId: string, id: string): Promise<void> {
  await db.delete(bookmarks).where(and(eq(bookmarks.user_id, userId), idEquals(bookmarks.id, id)));
}

// --- Collections ---

export async function listCollections(userId: string): Promise<Collection[]> {
  return db
    .select()
    .from(collections)
    .where(eq(collections.user_id, userId))
    .orderBy(asc(collections.created_at));
}

export async function createCollection(userId: string, name: string): Promise<Collection> {
  const [row] = await db.insert(collections).values({ user_id: userId, name }).returning();
  return row;
}

/** The ID of the user's collection with this name, created if they don't have one. */
export async function findOrCreateCollection(userId: string, name: string): Promise<string> {
  const [existing] = await db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.user_id, userId), eq(collections.name, name)))
    .orderBy(asc(collections.created_at))
    .limit(1);
  return existing?.id ?? (await createCollection(userId, name)).id;
}

export async function ensureDefaultCollections(userId: string): Promise<void> {
  const existing = await db
    .select({ name: collections.name })
    .from(collections)
    .where(and(eq(collections.user_id, userId), inArray(collections.name, DEFAULT_COLLECTIONS)));
  const names = new Set(existing.map((c) => c.name));
  const missing = DEFAULT_COLLECTIONS.filter((name) => !names.has(name));
  if (missing.length > 0) {
    await db.insert(collections).values(missing.map((name) => ({ user_id: userId, name })));
  }
}

export async function updateCollection(
  userId: string,
  id: string,
  updates: { name?: string; is_public?: boolean; share_slug?: string | null }
): Promise<Collection | null> {
  const [row] = await db
    .update(collections)
    .set(updates)
    .where(and(eq(collections.user_id, userId), idEquals(collections.id, id)))
    .returning();
  return row ?? null;
}

export async function deleteCollection(userId: string, id: string): Promise<void> {
  await db.delete(collections).where(and(eq(collections.user_id, userId), idEquals(collections.id, id)));
}

// --- Shared views ---

type NewSharedView = Omit<typeof shared_views.$inferInsert, "id" | "user_id" | "is_active" | "created_at">;

export async function createSharedView(userId: string, values: NewSharedView): Promise<void> {
  if (values.collection_id) await assertOwnsCollection(userId, values.collection_id);
  await db.insert(shared_views).values({ ...values, user_id: userId });
}

// --- Public share pages: no signed-in user, limited by slug ---

export interface SharedViewPage {
  view: SharedView;
  /** Only for a public collection. A private collection's name isn't shown to visitors. */
  collectionName: string | null;
  bookmarks: Bookmark[];
}

export async function getSharedView(slug: string): Promise<SharedViewPage | null> {
  const [row] = await db
    .select({ view: shared_views, collectionName: collections.name })
    .from(shared_views)
    .leftJoin(
      collections,
      and(eq(collections.id, shared_views.collection_id), eq(collections.is_public, true))
    )
    .where(and(eq(shared_views.slug, slug), eq(shared_views.is_active, true)));
  if (!row) return null;

  const { view, collectionName } = row;
  return {
    view,
    collectionName,
    bookmarks: await listBookmarks(view.user_id, {
      collection: view.collection_uncategorized ? "uncategorized" : view.collection_id,
      filter: view.filter,
      priority: view.priority,
      search: view.search,
      sort: view.sort,
    }),
  };
}

/** The older way of sharing: a collection made public, with its own slug. */
export async function getPublicCollection(
  slug: string
): Promise<{ collection: Collection; bookmarks: Bookmark[] } | null> {
  const [collection] = await db
    .select()
    .from(collections)
    .where(and(eq(collections.share_slug, slug), eq(collections.is_public, true)));
  if (!collection) return null;
  return {
    collection,
    bookmarks: await listBookmarks(collection.user_id, { collection: collection.id }),
  };
}
