// POST /api/send-report  { uid, email }  ->  { ok: true, email }
// Emails the customer a copy of a report's PDF. Only a report already saved in the
// database can be sent (the PDF comes from the database, not from the browser), with a
// fixed message, and at most MAX_SENDS times per report, so this cannot be used to send
// other content.
//
// Sending uses an email account over SMTP. Set these in Vercel's environment variables:
//   SMTP_USER   the Gmail address that sends the reports, e.g. mquest.reports@gmail.com
//   SMTP_PASS   a Gmail "App password" for that account (not the normal password)
// Optional:
//   SMTP_HOST / SMTP_PORT   another provider (default: Gmail, smtp.gmail.com port 465)
//   MAIL_FROM_NAME          name shown as the sender (default "MQuest Pte Ltd")
//   MAIL_REPLY_TO           where customer replies go (default: enquiries@mquestsys.com)
//   MAIL_BCC                also send a copy here, e.g. the office inbox
// Local testing: EMAIL_MOCK=1 builds the email without sending it.

import nodemailer from "nodemailer";
import { query, DbNotConfiguredError } from "../lib/db.js";

export const config = { maxDuration: 30 };

const UID_RE = /^[A-Za-z0-9-]{8,64}$/;
// Plain ASCII addresses only (e.g. name@gmail.com): simple to check, no look-alike domains.
const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/;
const MAX_SENDS = 5;

class SendError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const oneLine = (v, max = 200) => String(v || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const escHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let transport = null;
function getTransport() {
  if (transport) return transport;
  if (process.env.EMAIL_MOCK === "1") {
    transport = nodemailer.createTransport({ jsonTransport: true });
    return transport;
  }
  const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  if (!user || !pass) {
    throw new SendError(503, "Email is not set up yet. In Vercel, add SMTP_USER and SMTP_PASS (a Gmail app password), then redeploy.");
  }
  const port = Number(process.env.SMTP_PORT || 465);
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    auth: { user, pass: pass.replace(/\s+/g, "") }, // Google shows app passwords with spaces
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  return transport;
}

export function buildMessage(report, to) {
  const from = process.env.SMTP_USER || "reports@example.com";
  const company = oneLine(process.env.MAIL_FROM_NAME || "MQuest Pte Ltd", 80);
  const ref = oneLine(report.ref_no, 40);
  const customer = oneLine(report.customer);
  const date = oneLine(report.date_attend, 20);
  const subject = `Service Report${ref ? " " + ref : ""} - ${company}`;

  const intro = "Please find attached the service report" +
    (ref ? ` (Ref No: ${ref})` : "") +
    (date ? ` for our service on ${date}` : "") +
    (customer ? ` at ${customer}` : "") + ".";
  const text = [
    "Dear Customer,", "",
    intro, "",
    "If you have any questions, please reply to this email or call us at +65 6377 2377.", "",
    "Thank you,",
    company,
    "57 Genting Lane, #04-00 Gani Building, Singapore 349564",
    "Tel: +65 6377 2377",
    "Email: enquiries@mquestsys.com",
  ].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1d2733">
<p>Dear Customer,</p>
<p>${escHtml(intro)}</p>
<p>If you have any questions, please reply to this email or call us at +65 6377 2377.</p>
<p>Thank you,<br><strong>${escHtml(company)}</strong><br>57 Genting Lane, #04-00 Gani Building, Singapore 349564<br>Tel: +65 6377 2377<br>Email: <a href="mailto:enquiries@mquestsys.com">enquiries@mquestsys.com</a></p>
</div>`;

  return {
    from: { name: company, address: from },
    to,
    replyTo: process.env.MAIL_REPLY_TO || "enquiries@mquestsys.com",
    ...(process.env.MAIL_BCC ? { bcc: process.env.MAIL_BCC } : {}),
    subject,
    text,
    html,
    attachments: [{
      filename: oneLine(report.pdf_filename, 200).replace(/[^\w .()-]+/g, "_") || "Service Report.pdf",
      content: Buffer.from(report.pdf_base64, "base64"),
      contentType: "application/pdf",
    }],
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const { uid } = req.body || {};
  const email = String((req.body && req.body.email) || "").trim();
  if (typeof uid !== "string" || !UID_RE.test(uid)) return res.status(400).json({ error: "Invalid report id." });
  if (email.length > 254 || !EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email address." });

  let claimed = false;
  try {
    const mailer = getTransport(); // fails early if email is not set up
    // Reserve one send for this report (stops at MAX_SENDS).
    const rows = await query(
      `UPDATE service_reports SET email_count = email_count + 1
        WHERE report_uid = $1 AND pdf_base64 IS NOT NULL AND email_count < $2
        RETURNING ref_no, customer, date_attend, pdf_filename, pdf_base64`,
      [uid, MAX_SENDS]
    );
    if (!rows.length) {
      const found = await query(`SELECT email_count, (pdf_base64 IS NOT NULL) AS has_pdf FROM service_reports WHERE report_uid = $1`, [uid]);
      if (!found.length || !found[0].has_pdf) throw new SendError(404, "This report has not been saved yet. Download the PDF again, then send it.");
      throw new SendError(429, `This report has already been emailed ${MAX_SENDS} times.`);
    }
    claimed = true;
    const info = await mailer.sendMail(buildMessage(rows[0], email));
    if (process.env.EMAIL_MOCK === "1") console.log("EMAIL_MOCK: built email to", email, "-", JSON.parse(info.message).subject);
    await query(`UPDATE service_reports SET customer_email = $2, emailed_at = now() WHERE report_uid = $1`, [uid, email]);
    return res.status(200).json({ ok: true, email });
  } catch (error) {
    if (claimed) {
      // Not sent: give the attempt back.
      await query(`UPDATE service_reports SET email_count = GREATEST(email_count - 1, 0) WHERE report_uid = $1`, [uid]).catch(() => {});
    }
    if (error instanceof SendError) return res.status(error.status).json({ error: error.message });
    if (error instanceof DbNotConfiguredError) return res.status(503).json({ error: error.message });
    console.error("Send report: email failed", error && (error.code || error.name), error && error.message);
    if (error && error.code === "EAUTH") {
      return res.status(503).json({ error: "The email account rejected the login. Check SMTP_USER and SMTP_PASS (a Gmail app password) in Vercel." });
    }
    if (error && error.responseCode >= 500 && error.responseCode < 600) {
      return res.status(400).json({ error: "The email server refused this address. Please check it is correct." });
    }
    return res.status(502).json({ error: "The email could not be sent. Please try again." });
  }
}
