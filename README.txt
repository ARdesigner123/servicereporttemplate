MQUEST SERVICE REPORT & ACCEPTANCE SHEET - WEBSITE
==================================================

WHAT IT DOES
  - The report form (/) in English, Chinese, Malay or Tamil (globe dropdown at the top).
  - The description section has two tabs: "Problem Description & Resolution"
    (Problem Statement, Solution, Cause, Recommendation) and "Service Performed"
    (one box). The PDF shows only the tab that is selected.
  - Text typed into the Problem / Solution / Cause / Recommendation / Service
    Performed, Remarks,
    Materials and Designation boxes is translated into the chosen language when the
    user leaves the box (free MyMemory service; no key or payment needed). Names, phone numbers, customer and address are
    never translated. Switching language translates what is already typed.
  - Voice entry: a microphone button on Problem / Solution / Cause / Recommendation,
    Service Performed, Remarks and Materials. Tap it, choose the language you will speak, talk,
    then tap the red microphone. The words are added to the box, translated into the
    form's language if different. Uses the browser's own speech recognition (free):
    Chrome, Edge and Safari on computers and phones; not Firefox. The site must be
    opened over https (Vercel is) and the browser will ask to allow the microphone.
  - Template picker above the form: "Service Report (default)" or "Gantry Maintenance"
    (SJ gantry checklist: 16 checks with Pass / Fail and remarks, and two finger/mouse
    signatures, Inspected by and Witness by). Each template keeps its own draft.
    Submit, PDF, share link, email, History and /admin work the same for both.
    The checklist rows are in gantry.js; their wording is in i18n.js.
  - "Submit" (below the form) saves the PDF on the device AND stores the report (all fields,
    signatures and the same PDF) in the database.
  - User icon next to "New Report": the number of unique visitors. Each browser gets
    a random id the first time (kept on the device), so opening the site again does not
    add to the count. The same person on another device or browser, or after clearing
    the browser's data, counts as a new visitor. Stored in the same Neon database
    (table site_visitors); no names or IP addresses are kept.
  - After "Submit", a pop-up shows the report's share link (Copy link, or Share on
    phones). Anyone who opens the link sees the filled-in report read-only, with
    "View PDF". The pop-up also asks whether a copy by email is wanted: type the
    email address and press Send (or "Close"). The PDF stored in the database is
    attached. Each report can be emailed at most 5 times.
  - History button (next to the visitor count): everyone who opens the website sees
    ALL submitted reports, newest first, 30 at a time (scroll down to load more),
    searchable by ref no, customer or serviced-by name. Reports submitted from this
    device are marked "Yours" and open to continue editing; press Submit again to
    save the changes (the same record is updated). Anyone else's open read-only.
    Note: this means anyone with the website address can read every report,
    including customer names, addresses, contact numbers and signatures.
  - Records page (/admin): password-protected list of saved reports showing customer,
    user, contact no and the email the PDF was sent to. Search by any of these, open a
    report to see every field and signature, "View PDF" (opens the form full-size),
    "Download PDF", export CSV.
    Submitting the same report again updates its record instead of adding a new one.

FILES
  index.html      the report form            i18n.js      label text in 4 languages
  admin.html      the records page           customers.js customer list
  api/translate.js  translation (MyMemory)   api/reports.js  save / list records
  lib/db.js       database (Neon) connection        logo.jpeg, vercel.json, package.json
  gantry.js       gantry checklist rows      sj-logo.png  logo on the gantry form
  dev-server.mjs  local testing only (not deployed)

ONE-TIME SETUP (free Neon database + Vercel)
  1. Vercel > your project > Storage. If a Neon database is already listed and
     connected to this project, skip to step 3.
  2. Otherwise: Storage > Create Database > Neon (Serverless Postgres) > Free plan,
     region Singapore if offered > Create > Connect to this project (tick Production,
     Preview and Development). This adds DATABASE_URL / POSTGRES_URL automatically.
  3. Vercel > Settings > Environment Variables:
       - DELETE SUPABASE_DB_URL if you added it (it would take priority over Neon).
       - DELETE ANTHROPIC_API_KEY if you added it (otherwise paid Claude is used).
       - ADD ADMIN_PASSWORD = the password for the records page (choose a strong one).
       - Optional: MYMEMORY_EMAIL = an email address; raises the free translation limit
         from 5,000 to 50,000 characters a day.
  4. Redeploy (Deployments > ... > Redeploy) so the new settings take effect.
  5. Open https://<your-site>/admin and log in with ADMIN_PASSWORD. The table
     "service_reports" is created automatically on the first save.

  Notes: Neon's free plan has 0.5 GB of storage. Each report with its PDF is about
  0.3-0.5 MB, so roughly 1,000+ reports fit. Translation quality from the free service
  is fair, weaker for Tamil <-> Malay. For better translations later, add
  ANTHROPIC_API_KEY (paid) and Claude is used instead.

EMAIL SETUP (free, sends from a Gmail account)
  1. Use (or create) the Gmail account that should send the reports, e.g. the
     company's Gmail. Turn on 2-Step Verification for it:
     myaccount.google.com > Security > 2-Step Verification.
  2. Create an app password: myaccount.google.com/apppasswords > name it
     "Service report" > Create. Copy the 16-letter password Google shows.
  3. In Vercel > project > Settings > Environment Variables, add (all environments):
       SMTP_USER  = that Gmail address
       SMTP_PASS  = the 16-letter app password
     Optional: MAIL_BCC = an address that gets a copy of every email sent,
               MAIL_FROM_NAME = sender name (default "MQuest Pte Ltd").
  4. Deployments > ... > Redeploy.
  Gmail allows about 500 emails a day. Customers see the email as coming from that
  Gmail address; their replies go to enquiries@mquestsys.com (change it with
  MAIL_REPLY_TO).

TEST ON THIS COMPUTER
  npm install       (first time only)
  npm run dev       then open http://localhost:3000  (records: /admin, password "localtest")
  Translation uses the free service (set TRANSLATE_MOCK=1 to fake it offline).
  Local test records are kept in the .localdb folder (delete it to start fresh),
  or put DATABASE_URL=... in a .env.local file to use the real database.

ADD OR EDIT CUSTOMERS / LABEL WORDING
  customers.js for customers (each can have several addresses; the first is the default), i18n.js for the template wording in each language.
  Redeploy after changing.
