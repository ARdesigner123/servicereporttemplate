// Database helper for the service report records (any Postgres; set up for Neon's free plan).
//
// On Vercel: connect a Neon database to the project (Storage > Neon), which adds
// DATABASE_URL / POSTGRES_URL automatically. SUPABASE_DB_URL is also accepted and
// takes priority if set, so remove it when moving to Neon.
// Locally, dev-server.mjs provides an in-process Postgres through globalThis.__mqLocalQuery.

import postgres from "postgres";

export class DbNotConfiguredError extends Error {}

let queryFn = null;
let schemaReady = null;

// Finds the database address. Neon on Vercel normally adds DATABASE_URL / POSTGRES_URL,
// but if a custom prefix was chosen when connecting (e.g. "STORAGE"), the names become
// STORAGE_URL, STORAGE_DATABASE_URL, ... so any setting holding a postgres:// address is accepted.
export function findDatabaseUrl(env = process.env) {
  const preferred = ["SUPABASE_DB_URL", "POSTGRES_URL", "DATABASE_URL", "NEON_DATABASE_URL"];
  for (const k of preferred) if (env[k]) return env[k];
  const isPg = (v) => typeof v === "string" && /^postgres(ql)?:\/\//i.test(v.trim());
  const keys = Object.keys(env).filter((k) => isPg(env[k])).sort();
  // Prefer the pooled address (the plain *_URL / *_DATABASE_URL), not *_UNPOOLED or *_NON_POOLING.
  const pooled = keys.filter((k) => !/UNPOOLED|NON_POOLING|NO_SSL/i.test(k));
  const k = pooled.find((k) => /_DATABASE_URL$|^DATABASE_URL|_POSTGRES_URL$|_URL$/.test(k)) || pooled[0] || keys[0];
  return k ? env[k].trim() : "";
}

function getQuery() {
  if (queryFn) return queryFn;
  const url = findDatabaseUrl();
  if (url) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    const sql = postgres(url, {
      ssl: local ? false : "require",
      // Settings for connection poolers (Neon / Supabase pooled URLs), per the driver's docs:
      prepare: false,     // the pooler does not keep prepared statements between transactions
      max_pipeline: 1,    // some poolers hang on pipelined queries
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
      "Database is not set up. In Vercel, open the project > Storage > connect a Neon database, then redeploy."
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
  // Customer details kept in their own columns so they can be searched and listed,
  // plus where the PDF was emailed. (Added later; existing databases get them here.)
  `ALTER TABLE service_reports
     ADD COLUMN IF NOT EXISTS user_name      TEXT,
     ADD COLUMN IF NOT EXISTS contact_no     TEXT,
     ADD COLUMN IF NOT EXISTS address        TEXT,
     ADD COLUMN IF NOT EXISTS customer_email TEXT,
     ADD COLUMN IF NOT EXISTS email_count    INTEGER NOT NULL DEFAULT 0,
     ADD COLUMN IF NOT EXISTS emailed_at     TIMESTAMPTZ,
     ADD COLUMN IF NOT EXISTS owner_id       TEXT`,
  // owner_id = the random id of the browser that saved the report (its History list).
  `CREATE INDEX IF NOT EXISTS service_reports_owner_idx ON service_reports (owner_id, updated_at DESC)`,
  // Row level security with no policies: only this server (the table owner) can read
  // or write the reports, even if the database is exposed through a data API.
  `ALTER TABLE service_reports ENABLE ROW LEVEL SECURITY`,
  // share_id = the random code in a report's share link (/?r=...). It is separate from
  // report_uid, which stays private to the browser that saved the report (it allows editing).
  `ALTER TABLE service_reports ADD COLUMN IF NOT EXISTS share_id TEXT`,
  `UPDATE service_reports SET share_id = substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 20)
     WHERE share_id IS NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS service_reports_share_idx ON service_reports (share_id)`,
  `CREATE INDEX IF NOT EXISTS service_reports_updated_idx ON service_reports (updated_at DESC, id DESC)`,
  // One row per browser that has opened the site (an anonymous random id, no personal data).
  `CREATE TABLE IF NOT EXISTS site_visitors (
    visitor_id  TEXT PRIMARY KEY,
    first_seen  TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen   TIMESTAMPTZ NOT NULL DEFAULT now(),
    visits      INTEGER NOT NULL DEFAULT 1
  )`,
  `ALTER TABLE site_visitors ENABLE ROW LEVEL SECURITY`,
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
