import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { Priority } from "@/lib/utils/priority";

// ------------------------------------------------------------
// Sign-in tables. Better Auth looks fields up by these property names.
// ------------------------------------------------------------

const authTimestamp = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => authTimestamp("created_at").notNull().defaultNow();
const updatedAt = () =>
  authTimestamp("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const user = pgTable("user", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: authTimestamp("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("idx_session_user_id").on(t.userId)]
);

export const account = pgTable(
  "account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // The provider's name ("google", "github") and its own ID for the user
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: authTimestamp("access_token_expires_at"),
    refreshTokenExpiresAt: authTimestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("idx_account_user_id").on(t.userId),
    unique("account_provider_account_unique").on(t.providerId, t.accountId),
  ]
);

export const verification = pgTable(
  "verification",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: authTimestamp("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("idx_verification_identifier").on(t.identifier)]
);

// ------------------------------------------------------------
// App tables. Property names match the column names, because rows go to the client
// as they are (see src/types/database.ts).
//
// Nothing in the database limits a user to their own rows. Read and write these tables
// only through queries.ts, which does.
// ------------------------------------------------------------

// A timestamptz that reads as an ISO string, which every browser can parse
const isoTimestamp = customType<{ data: string; driverData: string }>({
  dataType: () => "timestamp with time zone",
  fromDriver: (value) => new Date(value).toISOString(),
});

export const collections = pgTable(
  "collections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    is_public: boolean("is_public").notNull().default(false),
    share_slug: text("share_slug").unique(),
    created_at: isoTimestamp("created_at").notNull().default(sql`now()`),
  },
  (t) => [index("idx_collections_user_id").on(t.user_id)]
);

export const bookmarks = pgTable(
  "bookmarks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    collection_id: uuid("collection_id").references(() => collections.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    title: text("title"),
    description: text("description"),
    image_url: text("image_url"),
    site_name: text("site_name"),
    repo_stars: integer("repo_stars"),
    repo_forks: integer("repo_forks"),
    repo_language: text("repo_language"),
    is_read: boolean("is_read").notNull().default(false),
    priority: text("priority").$type<Priority>().notNull().default("normal"),
    priority_order: smallint("priority_order").generatedAlwaysAs(
      sql`case priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 when 'low' then 3 end`
    ),
    created_at: isoTimestamp("created_at").notNull().default(sql`now()`),
  },
  (t) => [
    check("bookmarks_priority_check", sql`${t.priority} in ('urgent', 'high', 'normal', 'low')`),
    index("idx_bookmarks_user_id").on(t.user_id),
    index("idx_bookmarks_collection_id").on(t.collection_id),
    index("idx_bookmarks_user_read").on(t.user_id, t.is_read),
    index("idx_bookmarks_priority").on(t.user_id, t.priority),
    index("idx_bookmarks_priority_order").on(t.user_id, t.priority_order, t.created_at.desc().nullsFirst()),
  ]
);

// The filters of a shared dashboard view. A link stays live: it shows whatever matches now.
export const shared_views = pgTable(
  "shared_views",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    title: text("title"),
    collection_id: uuid("collection_id").references(() => collections.id, { onDelete: "cascade" }),
    collection_uncategorized: boolean("collection_uncategorized").notNull().default(false),
    filter: text("filter"),
    priority: text("priority"),
    sort: text("sort"),
    search: text("search"),
    is_active: boolean("is_active").notNull().default(true),
    created_at: isoTimestamp("created_at").notNull().default(sql`now()`),
  },
  (t) => [
    check("shared_views_filter_check", sql`${t.filter} in ('read', 'unread')`),
    check("shared_views_priority_check", sql`${t.priority} in ('urgent', 'high', 'normal', 'low')`),
    check("shared_views_sort_check", sql`${t.sort} in ('priority')`),
    index("idx_shared_views_user_id").on(t.user_id),
  ]
);
