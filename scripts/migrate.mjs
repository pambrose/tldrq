// Applies the migrations in drizzle/ that DATABASE_URL hasn't had yet.
// Railway runs this before each deployment; a failure stops the deployment.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
});

try {
  await client.connect();
  await migrate(drizzle(client), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  console.log("Migrations are up to date");
} catch (err) {
  console.error("Migration failed:", err.cause ?? err);
  process.exitCode = 1;
} finally {
  await client.end();
}
