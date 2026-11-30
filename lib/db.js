// Database helper for the service report records.
// On Vercel it uses Neon Postgres (DATABASE_URL is added automatically when you
// connect a Neon database to the project). Locally, dev-server.mjs provides an
// in-process Postgres (PGlite) through globalThis.__mqLocalQuery.

import { neon } from "@neondatabase/serverless";

export class DbNotConfiguredError extends Error {}

let queryFn = null;
let schemaReady = null;

function getQuery() {
  if (queryFn) return queryFn;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const sql = neon(url);
    queryFn = (text, params = []) => sql.query(text, params);
  } else if (typeof globalThis.__mqLocalQuery === "function") {
    queryFn = globalThis.__mqLocalQuery;
  } else {
    throw new DbNotConfiguredError(
      "Database is not set up. In Vercel, open the project > Storage > connect a Neon Postgres database, then redeploy."
    );
  }
  return queryFn;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS service_reports (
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
);
CREATE INDEX IF NOT EXISTS service_reports_created_at_idx ON service_reports (created_at DESC);
`;

/** Runs a query and returns the rows. Creates the table on first use. */
export async function query(text, params = []) {
  const q = getQuery();
  if (!schemaReady) {
    schemaReady = (async () => {
      for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await q(stmt);
    })().catch((err) => { schemaReady = null; throw err; });
  }
  await schemaReady;
  return q(text, params);
}
