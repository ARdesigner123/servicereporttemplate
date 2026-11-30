MQUEST SERVICE REPORT & ACCEPTANCE SHEET - WEBSITE
==================================================

WHAT IT DOES
  - The report form (/) in English, Chinese, Malay or Tamil (globe dropdown at the top).
  - Text typed into the Problem / Solution / Cause / Preventive Action, Remarks,
    Materials and Designation boxes is translated into the chosen language when the
    user leaves the box (Claude AI). Names, phone numbers, customer and address are
    never translated. Switching language translates what is already typed.
  - "Download PDF" saves the PDF on the device AND stores the report (all fields,
    signatures and the same PDF) in the database.
  - Records page (/admin): password-protected list of saved reports. Search, open a
    report to see every field and signature, download its PDF again, export CSV.
    Downloading the same report again updates its record instead of adding a new one.

FILES
  index.html      the report form            i18n.js      label text in 4 languages
  admin.html      the records page           customers.js customer list
  api/translate.js  translation (Claude)     api/reports.js  save / list records
  lib/db.js       database connection        logo.jpeg, vercel.json, package.json
  dev-server.mjs  local testing only (not deployed)

ONE-TIME SETUP ON VERCEL (needed for translation and records)
  1. Deploy this folder as before (push to GitHub, or run: npx vercel --prod).
     Vercel installs the packages from package.json automatically.
  2. Database: Vercel > your project > Storage > Create Database > Neon (Postgres)
     > choose the free plan > Connect to your project.
     This adds DATABASE_URL to the project. The table is created automatically.
  3. Vercel > your project > Settings > Environment Variables, add:
       ANTHROPIC_API_KEY = your Claude API key (from platform.claude.com > API keys)
       ADMIN_PASSWORD    = the password for the records page (choose a strong one)
     Optional:
       CLAUDE_MODEL      = model used for translation (default: claude-opus-5-5)
  4. Redeploy (Deployments > ... > Redeploy) so the new settings take effect.
  5. Open https://<your-site>/admin and log in with ADMIN_PASSWORD.

  Until step 2/3 is done the form still works and downloads PDFs; the status line
  just says translation / saving is not set up.

TEST ON THIS COMPUTER
  npm install       (first time only)
  npm run dev       then open http://localhost:3000  (records: /admin, password "localtest")
  Without ANTHROPIC_API_KEY, translation is simulated: "[ms] your text".
  Local test records are kept in the .localdb folder (delete it to start fresh).

ADD OR EDIT CUSTOMERS / LABEL WORDING
  customers.js for customers, i18n.js for the template wording in each language.
  Redeploy after changing.
