MQUEST SERVICE REPORT & ACCEPTANCE SHEET - WEBSITE
==================================================

WHAT IT DOES
  - The report form (/) in English, Chinese, Malay or Tamil (globe dropdown at the top).
  - Text typed into the Problem / Solution / Cause / Preventive Action, Remarks,
    Materials and Designation boxes is translated into the chosen language when the
    user leaves the box (free MyMemory service; no key or payment needed). Names, phone numbers, customer and address are
    never translated. Switching language translates what is already typed.
  - "Download PDF" saves the PDF on the device AND stores the report (all fields,
    signatures and the same PDF) in the database.
  - Records page (/admin): password-protected list of saved reports. Search, open a
    report to see every field and signature, download its PDF again, export CSV.
    Downloading the same report again updates its record instead of adding a new one.

FILES
  index.html      the report form            i18n.js      label text in 4 languages
  admin.html      the records page           customers.js customer list
  api/translate.js  translation (MyMemory)   api/reports.js  save / list records
  lib/db.js       Supabase connection        logo.jpeg, vercel.json, package.json
  dev-server.mjs  local testing only (not deployed)

ONE-TIME SETUP (Supabase database + Vercel)
  1. Supabase: sign in at supabase.com > New project (free plan). Pick a region
     near Singapore and save the database password somewhere safe.
  2. In the Supabase project, click "Connect" (top of the page) > "Transaction pooler"
     and copy the connection string (port 6543). Replace [YOUR-PASSWORD] in it with
     your database password.
  3. Vercel > your project > Settings > Environment Variables, add (tick Production,
     Preview and Development):
       SUPABASE_DB_URL = the connection string from step 2
       ADMIN_PASSWORD  = the password for the records page (choose a strong one)
     Optional:
       MYMEMORY_EMAIL  = an email address; raises the free translation limit from
                         5,000 to 50,000 characters a day
  4. If Neon was connected to the project: Vercel > Storage > the Neon database >
     Settings > disconnect it from the project (so its DATABASE_URL / POSTGRES_URL
     settings are removed), and delete the Neon database if you no longer want it.
  5. Redeploy (Deployments > ... > Redeploy) so the new settings take effect.
  6. Open https://<your-site>/admin and log in with ADMIN_PASSWORD. The table
     "service_reports" is created automatically on the first save.

  Notes: the free Supabase plan pauses a project after a week with no activity;
  open the Supabase dashboard and press "Restore" if saving stops working.
  Translation quality from the free service is fair, weaker for Tamil <-> Malay.
  For better translations later, add ANTHROPIC_API_KEY (paid) and Claude is used.

TEST ON THIS COMPUTER
  npm install       (first time only)
  npm run dev       then open http://localhost:3000  (records: /admin, password "localtest")
  Translation uses the free service (set TRANSLATE_MOCK=1 to fake it offline).
  Local test records are kept in the .localdb folder (delete it to start fresh),
  or put SUPABASE_DB_URL=... in a .env.local file to use the real database.

ADD OR EDIT CUSTOMERS / LABEL WORDING
  customers.js for customers, i18n.js for the template wording in each language.
  Redeploy after changing.
