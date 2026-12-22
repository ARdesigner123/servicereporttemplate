// Local test server: serves the website and runs the /api functions like Vercel does.
//   npm run dev            (http://localhost:3000)
// Uses a local Postgres (PGlite) stored in .localdb/ unless a postgres:// address is set (e.g. DATABASE_URL).
// Translation uses the free MyMemory service (TRANSLATE_MOCK=1 to fake it offline).
// Settings can go in .env.local (KEY=value per line).

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);

// --- .env.local ---
const envFile = path.join(root, ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
// Translation uses the free MyMemory service by default; set TRANSLATE_MOCK=1 to test offline.
if (!process.env.ADMIN_PASSWORD) process.env.ADMIN_PASSWORD = "localtest";

// --- local database ---
const { findDatabaseUrl } = await import(pathToFileURL(path.join(root, "lib/db.js")));
const dbUrl = findDatabaseUrl();
if (!dbUrl) {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.env.LOCAL_DB === "memory" ? undefined : path.join(root, ".localdb"));
  globalThis.__mqLocalQuery = async (text, params = []) => (await db.query(text, params)).rows;
}

const api = {
  "/api/translate": (await import(pathToFileURL(path.join(root, "api/translate.js")))).default,
  "/api/reports": (await import(pathToFileURL(path.join(root, "api/reports.js")))).default,
  "/api/visitors": (await import(pathToFileURL(path.join(root, "api/visitors.js")))).default,
  "/api/send-report": (await import(pathToFileURL(path.join(root, "api/send-report.js")))).default,
};

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon",
};
const PUBLIC = new Set(["index.html", "admin.html", "customers.js", "i18n.js", "gantry.js", "logo.jpeg", "sj-logo.png"]);

function vercelRes(res) {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(obj)); return res; };
  res.send = (body) => { res.end(body); return res; };
  return res;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  vercelRes(res);
  try {
    if (api[url.pathname]) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString("utf8");
      req.query = Object.fromEntries(url.searchParams);
      req.body = raw && (req.headers["content-type"] || "").includes("application/json") ? JSON.parse(raw) : undefined;
      return await api[url.pathname](req, res);
    }
    let name = url.pathname === "/" ? "index.html" : url.pathname === "/admin" ? "admin.html" : url.pathname.slice(1);
    if (!PUBLIC.has(name)) return res.status(404).send("Not found");
    res.setHeader("Content-Type", TYPES[path.extname(name)] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.end(fs.readFileSync(path.join(root, name)));
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: String(err.message || err) });
  }
}).listen(port, () => {
  console.log(`Service Report dev server: http://localhost:${port}   (records: http://localhost:${port}/admin)`);
  console.log(`Translation: ${process.env.TRANSLATE_MOCK === "1" ? "MOCK" : process.env.ANTHROPIC_API_KEY ? "Claude API" : "MyMemory (free)"}`);
  console.log(`Database: ${dbUrl ? "Postgres at " + dbUrl.replace(/\/\/[^@]*@/, "//***@") : process.env.LOCAL_DB === "memory" ? "local PGlite (in memory)" : "local PGlite (.localdb folder)"}`);
  console.log(`Admin password (local): ${process.env.ADMIN_PASSWORD}`);
});
