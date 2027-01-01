// Copies users, sign-in accounts, collections, bookmarks and share links from Supabase into
// the app's own database, keeping every ID. Supabase is only read.
//
//   SUPABASE_DATABASE_URL=… SUPABASE_CA_CERT=prod-ca-2021.crt DATABASE_URL=… \
//     npx tsx scripts/copy-from-supabase.ts [--replace]
//
// SUPABASE_CA_CERT is the certificate file from the Supabase dashboard's database settings.
// Supabase signs its database certificates itself, so they can't be verified without it.
// DATABASE_URL should be a local tunnel, from `railway connect Postgres --tunnel-only`.
//
// The target must already be migrated. --replace deletes everything in it first, including
// sessions, so everyone has to sign in again.

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pg from "pg";

const PROVIDERS = ["google", "github"];
const BATCH_SIZE = 1000;

// Columns the two databases share. bookmarks.priority_order is generated, so it isn't copied.
const APP_TABLES = {
  collections: ["id", "user_id", "name", "is_public", "share_slug", "created_at"],
  bookmarks: [
    "id", "user_id", "collection_id", "url", "title", "description", "image_url", "site_name",
    "repo_stars", "repo_forks", "repo_language", "is_read", "priority", "created_at",
  ],
  shared_views: [
    "id", "user_id", "slug", "title", "collection_id", "collection_uncategorized", "filter",
    "priority", "sort", "search", "is_active", "created_at",
  ],
};

const USERS = `
  select id,
         lower(email) as email,
         email_confirmed_at is not null as email_verified,
         coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name',
                  raw_user_meta_data->>'user_name', split_part(email, '@', 1)) as name,
         coalesce(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture') as image,
         created_at,
         coalesce(updated_at, created_at) as updated_at
  from auth.users`;

const ACCOUNTS = `
  select user_id,
         provider as provider_id,
         coalesce(identity_data->>'sub', provider_id) as account_id,
         coalesce(created_at, now()) as created_at,
         coalesce(updated_at, created_at, now()) as updated_at
  from auth.identities`;

type Row = Record<string, unknown>;

export interface CopyReport {
  tables: Record<string, { supabase: number; copied: number }>;
  /** Users who couldn't be copied, whose rows were left behind too */
  skippedUsers: string[];
  /** Copied, but without a Google or GitHub account to match. Signing in matches them by email. */
  usersWithoutProvider: string[];
}

// Rows travel as JSON made by Postgres, which keeps timestamps to the microsecond.
async function read(source: pg.ClientBase, query: string): Promise<Row[]> {
  const { rows } = await source.query(`select to_jsonb(t) as row from (${query}) t`);
  return rows.map((r) => r.row);
}

async function write(target: pg.ClientBase, table: string, columns: string[], rows: Row[]) {
  const list = columns.map((c) => `"${c}"`).join(", ");
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    await target.query(
      `insert into "${table}" (${list}) select ${list} from jsonb_populate_recordset(null::"${table}", $1::jsonb)`,
      [JSON.stringify(rows.slice(i, i + BATCH_SIZE))]
    );
  }
}

async function count(target: pg.ClientBase, table: string): Promise<number> {
  return (await target.query(`select count(*)::int as n from "${table}"`)).rows[0].n;
}

export async function copyFromSupabase(
  source: pg.ClientBase,
  target: pg.ClientBase,
  { replace = false } = {}
): Promise<CopyReport> {
  // One read-only snapshot, so rows saved meanwhile can't leave the copy inconsistent
  await source.query("begin transaction isolation level repeatable read read only");
  await target.query("begin");
  try {
    if (replace) await target.query('truncate "user" cascade');
    else if ((await count(target, "user")) > 0) {
      throw new Error("The target database already has users. Use --replace to delete its data first.");
    }

    const allUsers = await read(source, USERS);
    const deleted = new Set((await read(source, "select id from auth.users where deleted_at is not null")).map((r) => r.id));
    const users = allUsers.filter((u) => u.email && !deleted.has(u.id));
    const copiedIds = new Set(users.map((u) => u.id));
    const belongs = (row: Row) => copiedIds.has(row.user_id);

    const allAccounts = (await read(source, ACCOUNTS)).filter((a) => PROVIDERS.includes(a.provider_id as string));
    const accounts = allAccounts.filter(belongs);
    const withProvider = new Set(accounts.map((a) => a.user_id));

    const report: CopyReport = {
      tables: {},
      skippedUsers: allUsers.filter((u) => !copiedIds.has(u.id)).map((u) => u.id as string),
      usersWithoutProvider: users.filter((u) => !withProvider.has(u.id)).map((u) => u.id as string),
    };

    const copy = async (table: string, columns: string[], all: Row[], rows: Row[]) => {
      await write(target, table, columns, rows);
      const copied = await count(target, table);
      if (copied !== rows.length) throw new Error(`${table}: expected ${rows.length} rows, found ${copied}`);
      report.tables[table] = { supabase: all.length, copied };
    };

    await copy("user", ["id", "email", "email_verified", "name", "image", "created_at", "updated_at"], allUsers, users);
    // account.id is a new value, which the column's default fills in
    await copy("account", ["user_id", "provider_id", "account_id", "created_at", "updated_at"], allAccounts, accounts);
    for (const [table, columns] of Object.entries(APP_TABLES)) {
      const rows = await read(source, `select ${columns.map((c) => `"${c}"`).join(", ")} from public.${table}`);
      await copy(table, columns, rows, rows.filter(belongs));
    }

    await target.query("commit");
    return report;
  } catch (err) {
    await target.query("rollback");
    throw err;
  } finally {
    await source.query("rollback");
  }
}

function readCaCert(): string {
  const path = process.env.SUPABASE_CA_CERT;
  if (!path) throw new Error("SUPABASE_CA_CERT is not set");
  return readFileSync(path, "utf8");
}

function connect(name: string): pg.Client {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  url.searchParams.delete("sslmode");
  return new pg.Client({
    connectionString: url.href,
    ssl: local ? false : { ca: readCaCert() },
    connectionTimeoutMillis: 15000,
  });
}

async function main() {
  const source = connect("SUPABASE_DATABASE_URL");
  const target = connect("DATABASE_URL");
  await source.connect();
  await target.connect();
  try {
    const report = await copyFromSupabase(source, target, { replace: process.argv.includes("--replace") });
    console.table(report.tables);
    if (report.skippedUsers.length > 0) {
      console.log("Not copied (deleted, or no email address), along with their rows:", report.skippedUsers);
    }
    if (report.usersWithoutProvider.length > 0) {
      console.log("Copied without a Google or GitHub account, so matched by email:", report.usersWithoutProvider);
    }
  } finally {
    await source.end();
    await target.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error("Copy failed, and nothing was changed:", err.message);
    process.exit(1);
  });
}
