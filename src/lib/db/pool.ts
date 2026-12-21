import { Pool } from "pg";

// Direct connection for login and the push route. Server only: it bypasses
// row-level security. Everything else goes through the Data API clients.
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  // Neon sleeps after five idle minutes and takes about three seconds to wake.
  connectionTimeoutMillis: 10_000,
});
