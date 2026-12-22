// /api/reports
//   POST                      save a report when the user downloads its PDF (anyone using the form)
//   GET                       list saved reports                     (admin password needed)
//   GET ?id=123               one report with all its fields         (admin password needed)
//   GET ?id=123&pdf=1         the PDF file that was downloaded       (admin password needed)
//   GET ?all=1[&q=][&offset=] everyone's reports, newest first, 30 at a time (History list)
//   GET ?share=CODE           one report's filled-in form, for its share link (/?r=CODE)
//   GET ?share=CODE&pdf=view  its PDF (pdf=1 downloads it)
//   GET ?mine=1&uid=...       one of this browser's own reports with all its fields, to continue editing it
//                             (needs the browser's random visitor id in "x-visitor-id")
// Anyone with the website link can see the History list and open shared reports. Only the
// browser that saved a report gets its private report_uid back, which is needed to edit it.
// The admin password is the ADMIN_PASSWORD environment variable in Vercel, sent in
// the "x-admin-password" header by admin.html.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { query, DbNotConfiguredError } from "../lib/db.js";

export const config = { maxDuration: 30 };

const MAX_PDF_BASE64 = 3_500_000; // ~2.6 MB PDF (Vercel's request limit is 4.5 MB)
const MAX_DATA_JSON = 600_000;    // form fields + two signature images
const UID_RE = /^[A-Za-z0-9-]{8,64}$/;
const VISITOR_RE = /^[A-Za-z0-9-]{16,64}$/;
const SHARE_RE = /^[A-Za-z0-9_-]{10,40}$/;
const PAGE_SIZE = 30;
const LANGS = new Set(["en", "zh", "ms", "ta"]);

const str = (v, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");

function isAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD;
  const given = req.headers["x-admin-password"];
  if (!expected || typeof given !== "string") return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

async function saveReport(req, res) {
  const body = req.body || {};
  const { uid, lang, data, pdfBase64, fileName } = body;
  const ownerId = typeof body.visitorId === "string" && VISITOR_RE.test(body.visitorId) ? body.visitorId : null;
  if (typeof uid !== "string" || !UID_RE.test(uid)) return res.status(400).json({ error: "Invalid report id." });
  if (!data || typeof data !== "object" || Array.isArray(data)) return res.status(400).json({ error: "Missing report data." });
  const dataJson = JSON.stringify(data);
  if (dataJson.length > MAX_DATA_JSON) return res.status(413).json({ error: "Report data is too large." });
  let pdf = null;
  if (pdfBase64 != null) {
    if (typeof pdfBase64 !== "string" || !pdfBase64.startsWith("JVBER")) return res.status(400).json({ error: "The PDF is not valid." });
    if (pdfBase64.length > MAX_PDF_BASE64) return res.status(413).json({ error: "The PDF is too large to store." });
    pdf = pdfBase64;
  }

  const rows = await query(
    `INSERT INTO service_reports
       (report_uid, ref_no, customer, date_attend, serviced_by, accepted_by, job_type, language, data, pdf_filename, pdf_base64,
        user_name, contact_no, address, owner_id, share_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::text::jsonb, $10, $11, $12, $13, $14, $15, $16)
     ON CONFLICT (report_uid) DO UPDATE SET
       updated_at = now(),
       download_count = service_reports.download_count + 1,
       ref_no = EXCLUDED.ref_no, customer = EXCLUDED.customer, date_attend = EXCLUDED.date_attend,
       serviced_by = EXCLUDED.serviced_by, accepted_by = EXCLUDED.accepted_by, job_type = EXCLUDED.job_type,
       language = EXCLUDED.language, data = EXCLUDED.data,
       pdf_filename = EXCLUDED.pdf_filename, pdf_base64 = EXCLUDED.pdf_base64,
       user_name = EXCLUDED.user_name, contact_no = EXCLUDED.contact_no, address = EXCLUDED.address,
       owner_id = COALESCE(service_reports.owner_id, EXCLUDED.owner_id),  -- stays with the browser that first saved it
       share_id = COALESCE(service_reports.share_id, EXCLUDED.share_id)   -- the share link never changes
     RETURNING id, download_count, share_id`,
    [
      uid,
      str(data.refFull, 40),
      str(data.customerName, 200),
      str(data.dateAttendShow, 20),
      str(data.servicedBy, 200),
      str(data.acceptedBy, 200),
      str(data.jobType, 40),
      LANGS.has(lang) ? lang : "en",
      dataJson,
      str(fileName, 200) || "Service Report.pdf",
      pdf,
      str(data.user, 200),
      str(data.contact, 60),
      str(data.address, 1000),
      ownerId,
      randomBytes(12).toString("base64url"),
    ]
  );
  return res.status(200).json({ ok: true, id: Number(rows[0].id), downloads: rows[0].download_count, shareId: rows[0].share_id });
}

// Continue editing one of this browser's own reports (identified by its random visitor id).
async function readMine(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const owner = req.headers["x-visitor-id"];
  if (typeof owner !== "string" || !VISITOR_RE.test(owner)) return res.status(400).json({ error: "This browser has no history id." });
  const uid = req.query?.uid;
  if (typeof uid !== "string" || !UID_RE.test(uid)) return res.status(400).json({ error: "Invalid report id." });
  const rows = await query(
    `SELECT report_uid, ref_no, language, data, customer_email, updated_at, share_id
       FROM service_reports WHERE report_uid = $1 AND owner_id = $2`,
    [uid, owner]
  );
  if (!rows.length) return res.status(404).json({ error: "Report not found on this device." });
  return res.status(200).json({ report: rows[0] });
}

// History: everyone's reports, newest first, a page at a time. Rows saved by this browser
// come with their report_uid (so they can be edited) and whether they were emailed.
async function readAll(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const h = req.headers["x-visitor-id"];
  const owner = typeof h === "string" && VISITOR_RE.test(h) ? h : "";
  const offset = Math.min(Math.max(parseInt(req.query?.offset, 10) || 0, 0), 100000);
  const q = typeof req.query?.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const params = [owner, PAGE_SIZE + 1, offset];
  let where = "";
  if (q) {
    params.push("%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%");
    where = `WHERE ref_no ILIKE $4 OR customer ILIKE $4 OR serviced_by ILIKE $4 OR date_attend ILIKE $4`;
  }
  const rows = await query(
    `SELECT share_id, ref_no, customer, date_attend, serviced_by, created_at, updated_at,
            data->>'sectionMode' AS section_mode, data->>'template' AS template,
            (owner_id IS NOT NULL AND owner_id = $1) AS mine,
            CASE WHEN owner_id = $1 THEN report_uid END AS report_uid,
            (owner_id = $1 AND customer_email IS NOT NULL) AS emailed
       FROM service_reports ${where}
      ORDER BY updated_at DESC, id DESC LIMIT $2 OFFSET $3`,
    params
  );
  const more = rows.length > PAGE_SIZE;
  return res.status(200).json({ reports: rows.slice(0, PAGE_SIZE), more, pageSize: PAGE_SIZE });
}

// A shared report: what was filled in on the form (read-only), or its PDF.
async function readShared(req, res) {
  const code = req.query.share;
  if (typeof code !== "string" || !SHARE_RE.test(code)) return res.status(400).json({ error: "Invalid share link." });
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  if (req.query.pdf) {
    const rows = await query(`SELECT pdf_filename, pdf_base64 FROM service_reports WHERE share_id = $1`, [code]);
    if (!rows.length || !rows[0].pdf_base64) return res.status(404).json({ error: "No PDF stored for this report." });
    const name = (rows[0].pdf_filename || "Service Report.pdf").replace(/[^\w .()-]+/g, "_");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${req.query.pdf === "view" ? "inline" : "attachment"}; filename="${name}"`);
    return res.status(200).send(Buffer.from(rows[0].pdf_base64, "base64"));
  }
  const rows = await query(
    `SELECT share_id, ref_no, language, data, created_at, updated_at, (pdf_base64 IS NOT NULL) AS has_pdf
       FROM service_reports WHERE share_id = $1`,
    [code]
  );
  if (!rows.length) return res.status(404).json({ error: "This report was not found. The link may be wrong." });
  return res.status(200).json({ report: rows[0] });
}

async function readReports(req, res) {
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: "Records are locked: set ADMIN_PASSWORD in the Vercel project's environment variables, then redeploy." });
  }
  if (!isAdmin(req)) return res.status(401).json({ error: "Wrong password." });
  res.setHeader("Cache-Control", "no-store");

  const id = req.query?.id;
  if (id != null) {
    if (!/^\d{1,18}$/.test(String(id))) return res.status(400).json({ error: "Invalid id." });
    if (req.query.pdf) {
      const rows = await query(`SELECT pdf_filename, pdf_base64 FROM service_reports WHERE id = $1::bigint`, [id]);
      if (!rows.length || !rows[0].pdf_base64) return res.status(404).json({ error: "No PDF stored for this report." });
      const buf = Buffer.from(rows[0].pdf_base64, "base64");
      const name = (rows[0].pdf_filename || "Service Report.pdf").replace(/[^\w .()-]+/g, "_");
      res.setHeader("Content-Type", "application/pdf");
      // ?pdf=view opens it in the browser's PDF viewer; ?pdf=1 downloads it.
      const how = req.query.pdf === "view" ? "inline" : "attachment";
      res.setHeader("Content-Disposition", `${how}; filename="${name}"`);
      return res.status(200).send(buf);
    }
    const rows = await query(
      `SELECT id, created_at, updated_at, download_count, language, pdf_filename, data,
              customer_email, email_count, emailed_at, (pdf_base64 IS NOT NULL) AS has_pdf
         FROM service_reports WHERE id = $1::bigint`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: "Report not found." });
    return res.status(200).json({ report: rows[0] });
  }

  const rows = await query(
    `SELECT id, created_at, updated_at, download_count, ref_no, customer, date_attend,
            serviced_by, accepted_by, job_type, language, user_name, contact_no, address,
            customer_email, email_count, emailed_at, (pdf_base64 IS NOT NULL) AS has_pdf,
            data->>'template' AS template
       FROM service_reports ORDER BY created_at DESC LIMIT 1000`
  );
  return res.status(200).json({ reports: rows });
}

export default async function handler(req, res) {
  try {
    if (req.method === "POST") return await saveReport(req, res);
    if (req.method === "GET") {
      const q = req.query || {};
      if (q.share != null) return await readShared(req, res);
      if (q.all) return await readAll(req, res);
      if (q.mine) return await readMine(req, res);
      return await readReports(req, res);
    }
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    if (error instanceof DbNotConfiguredError) return res.status(503).json({ error: error.message });
    console.error("Reports API error", error);
    return res.status(500).json({ error: "Could not reach the records database. Please try again." });
  }
}
