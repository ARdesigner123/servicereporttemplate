// Database helper for the service report records (Supabase Postgres).
//
// On Vercel, set SUPABASE_DB_URL to the Supabase "Transaction pooler" connection
// string (Supabase > Project > Connect > Transaction pooler, port 6543), with your
// database password filled in. POSTGRES_URL / DATABASE_URL are also accepted.
// Locally, dev-server.mjs provides an in-process Postgres through globalThis.__mqLocalQuery
// (or set SUPABASE_DB_URL in .env.local to test against the real database).

import postgres from "postgres";

export class DbNotConfiguredError extends Error {}

let queryFn = null;
let schemaReady = null;

function getQuery() {
  if (queryFn) return queryFn;
  const url = process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (url) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    const sql = postgres(url, {
      ssl: local ? false : "require",
      // Settings for Supabase's transaction pooler (port 6543), per the driver's docs:
      prepare: false,     // the pooler does not keep prepared statements between transactions
      max_pipeline: 1,    // older Supavisor versions hang on pipelined queries
      max: 1,             // one connection per serverless function instance
      idle_timeout: 20,
      connect_timeout: 15,
      query_timeout: 25,
    });
    queryFn = (text, params = []) => sql.unsafe(text, params);
  } else if (typeof globalThis.__mqLocalQuery === "function") {
    queryFn = globalThis.__mqLocalQuery;
  } else {
    throw new DbNotConfiguredError(
      "Database is not set up. Add SUPABASE_DB_URL in the Vercel project's environment variables, then redeploy."
    );
  }
  return queryFn;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS service_reports (
    id             BIGSERIAL PRIMARY KEY,
    report_uid     TEXT UNIQUE NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    download_count INTEGER NOT NULL DEFAULT 1,
    ref_no         TEXT,
    customer       TEXT,
    date_attend    TEXT,
    serviced_by    TEXT,
    accepted_by    TEXT,
    job_type       TEXT,
    language       TEXT,
    data           JSONB NOT NULL,
    pdf_filename   TEXT,
    pdf_base64     TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS service_reports_created_at_idx ON service_reports (created_at DESC)`,
  // Supabase exposes tables in the public schema through its REST API; with row level
  // security on and no policies, only this server (which connects as the database owner)
  // can read or write the reports.
  `ALTER TABLE service_reports ENABLE ROW LEVEL SECURITY`,
];

/** Runs a query and returns the rows. Creates the table on first use. */
export async function query(text, params = []) {
  const q = getQuery();
  if (!schemaReady) {
    schemaReady = (async () => { for (const stmt of SCHEMA) await q(stmt); })()
      .catch((err) => { schemaReady = null; throw err; });
  }
  await schemaReady;
  return q(text, params);
}
