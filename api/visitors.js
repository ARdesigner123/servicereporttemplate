// /api/visitors - counts unique visitors to the website.
//   POST { id }   record this visitor (a random id the browser keeps), returns { count }
//   GET           returns { count } without recording anything
// A visitor who comes back with the same browser keeps the same id, so they are counted once.
// Nothing personal is stored: only the random id and when it was first and last seen.

import { query, DbNotConfiguredError } from "../lib/db.js";

export const config = { maxDuration: 15 };

const ID_RE = /^[A-Za-z0-9-]{16,64}$/;

async function countVisitors() {
  const rows = await query(`SELECT count(*)::int AS count FROM site_visitors`);
  return rows[0] ? rows[0].count : 0;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "POST") {
      const id = req.body && req.body.id;
      if (typeof id !== "string" || !ID_RE.test(id)) return res.status(400).json({ error: "Invalid visitor id." });
      await query(
        `INSERT INTO site_visitors (visitor_id) VALUES ($1)
         ON CONFLICT (visitor_id) DO UPDATE SET last_seen = now(), visits = site_visitors.visits + 1`,
        [id]
      );
      return res.status(200).json({ count: await countVisitors() });
    }
    if (req.method === "GET") return res.status(200).json({ count: await countVisitors() });
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    if (error instanceof DbNotConfiguredError) return res.status(503).json({ error: error.message });
    console.error("Visitors: database error", error);
    return res.status(500).json({ error: "Could not load the visitor count." });
  }
}
