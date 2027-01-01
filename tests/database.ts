import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import pg from "pg";

// Needs a Postgres server it can create databases on. `make test` provides one. For npm test, start one:
//   docker run --rm -d -p 127.0.0.1:54329:5432 -e POSTGRES_PASSWORD=postgres postgres:18-alpine
const SERVER = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/postgres";

async function onServer(statement: string) {
  const client = new pg.Client({ connectionString: SERVER });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

/** Creates an empty database, so that test files can run at the same time. */
export async function createDatabase() {
  const name = `tldrq_test_${randomBytes(6).toString("hex")}`;
  await onServer(`create database ${name}`);
  const url = new URL(SERVER);
  url.pathname = `/${name}`;
  return { url: url.href, drop: () => onServer(`drop database ${name} with (force)`) };
}

export function runMigrations(url: string) {
  return execFileSync("node", ["scripts/migrate.mjs"], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8",
  });
}

/** A migrated database that the app's own modules use. Call it before importing them. */
export async function createAppDatabase() {
  const database = await createDatabase();
  runMigrations(database.url);
  process.env.DATABASE_URL = database.url;
  return database;
}
