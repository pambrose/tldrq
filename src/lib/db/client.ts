import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function createPool() {
  // No connection is opened until the first query, so a build needs no database.
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    // During an outage, fail quickly and let the 503 and error pages handle it.
    connectionTimeoutMillis: 5000,
    query_timeout: 10000,
  });
  // Without a listener, an idle connection dropped by the server would crash the process.
  pool.on("error", (err) => console.error("Idle database connection failed:", err.message));
  return pool;
}

// Kept across hot reloads in development, which would otherwise leak a pool each time
const globalForDb = globalThis as unknown as { tldrqPool?: Pool };
export const pool = globalForDb.tldrqPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.tldrqPool = pool;

export const db = drizzle(pool, { schema });
