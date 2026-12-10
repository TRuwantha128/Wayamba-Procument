import { query } from "../config/db.js";
import { ApiError } from "../utils/apiError.js";
import { sealSecret, openSecret } from "../utils/secretBox.js";
import { adminRepository } from "../repositories/adminRepository.js";

// Outgoing email. The account is set by the admin (Admin panel -> Email & Storage),
// so the system never depends on one person's mailbox. Callers can pass replyTo
// (e.g. the supply branch officer's own email) so replies reach that person.

const PURPOSE = "mail-settings";
const SECURITY = ["ssl", "starttls", "none"];
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

let nodemailer = null;
const loadNodemailer = async () => {
  if (!nodemailer) {
    try {
      nodemailer = (await import("nodemailer")).default;
    } catch {
      throw new ApiError(500, "Email needs the nodemailer package. Run npm install in Backend.");
    }
  }
  return nodemailer;
};

const readRow = async () => {
  const { rows } = await query(`SELECT * FROM mail_settings WHERE id = 1`);
  return rows[0] || null;
};

const toPublic = (row) => ({
  enabled: !!row?.enabled,
  host: row?.host || "",
  port: row?.port || 587,
  security: row?.security || "starttls",
  username: row?.username || "",
  has_password: !!row?.password_enc,
  password_readable: row?.password_enc ? openSecret(row.password_enc, PURPOSE) !== null : true,
  from_name: row?.from_name || "",
  from_email: row?.from_email || "",
  reply_to: row?.reply_to || "",
  updated_at: row?.updated_at || null,
});

const buildTransport = async (row) => {
  if (!row?.host || !row?.port) throw new ApiError(400, "Enter the email server (host) and port first.");
  if (!row.from_email) throw new ApiError(400, "Enter the sender email address first.");
  const pass = row.password_enc ? openSecret(row.password_enc, PURPOSE) : null;
  if (row.password_enc && pass === null) {
    throw new ApiError(400, "The saved email password can no longer be read (JWT_SECRET changed). Enter the password again.");
  }
  const mailer = await loadNodemailer();
  return mailer.createTransport({
    host: row.host,
    port: Number(row.port),
    secure: row.security === "ssl",
    requireTLS: row.security === "starttls",
    ignoreTLS: row.security === "none",
    auth: row.username ? { user: row.username, pass: pass || "" } : undefined,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
};

const fromHeader = (row) => (row.from_name ? { name: row.from_name, address: row.from_email } : row.from_email);

export const mailService = {
  async getSettings() {
    return toPublic(await readRow());
  },

  async saveSettings(admin, body = {}) {
    const current = (await readRow()) || {};
    const enabled = !!body.enabled;
    const host = String(body.host ?? "").trim();
    const port = body.port === "" || body.port == null ? null : Number(body.port);
    const security = SECURITY.includes(body.security) ? body.security : "starttls";
    const username = String(body.username ?? "").trim();
    const fromName = String(body.from_name ?? "").trim();
    const fromEmail = String(body.from_email ?? "").trim();
    const replyTo = String(body.reply_to ?? "").trim();

    if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
      throw new ApiError(400, "Port must be a number between 1 and 65535.");
    }
    if (fromEmail && !EMAIL_RE.test(fromEmail)) throw new ApiError(400, "Sender email address is not valid.");
    if (replyTo && !EMAIL_RE.test(replyTo)) throw new ApiError(400, "Reply-to email address is not valid.");
    if (enabled && (!host || !port || !fromEmail)) {
      throw new ApiError(400, "To turn email on, enter the server, port and sender email address.");
    }

    let passwordEnc = current.password_enc || null;
    if (body.clear_password) passwordEnc = null;
    else if (typeof body.password === "string" && body.password.length > 0) passwordEnc = sealSecret(body.password, PURPOSE);

    await query(
      `UPDATE mail_settings
          SET enabled = $1, host = $2, port = $3, security = $4, username = $5, password_enc = $6,
              from_name = $7, from_email = $8, reply_to = $9, updated_by = $10, updated_at = NOW()
        WHERE id = 1`,
      [enabled, host || null, port, security, username || null, passwordEnc,
        fromName || null, fromEmail || null, replyTo || null, admin?.id || null],
    );
    await adminRepository.logAction(admin?.id || null, "MAIL_SETTINGS_UPDATED", "mail_settings", 1, {
      enabled, host, port, security, username, from_email: fromEmail,
    });
    return this.getSettings();
  },

  async sendTest(admin, to) {
    const target = String(to || "").trim();
    if (!EMAIL_RE.test(target)) throw new ApiError(400, "Enter a valid email address to send the test to.");
    const row = await readRow();
    const transport = await buildTransport(row);
    try {
      await transport.verify();
      const info = await transport.sendMail({
        from: fromHeader(row),
        to: target,
        replyTo: row.reply_to || undefined,
        subject: "Procurement System - test email",
        text: "This is a test email from the Procurement System. If you received it, email sending is working.",
      });
      await adminRepository.logAction(admin?.id || null, "MAIL_TEST_SENT", "mail_settings", 1, { to: target });
      return { sent: true, message_id: info.messageId || null };
    } catch (err) {
      throw new ApiError(400, `Could not send the test email: ${err.message}`);
    }
  },

  // For use by features: never throws, so a mail problem never blocks the main action.
  async send({ to, cc, bcc, subject, text, html, attachments, replyTo } = {}) {
    try {
      const row = await readRow();
      if (!row?.enabled) return { sent: false, reason: "Email is turned off" };
      const transport = await buildTransport(row);
      const info = await transport.sendMail({
        from: fromHeader(row),
        to, cc, bcc, subject, text, html, attachments,
        replyTo: replyTo || row.reply_to || undefined,
      });
      return { sent: true, message_id: info.messageId || null };
    } catch (err) {
      console.error("Email send failed:", err.message);
      return { sent: false, reason: err.message };
    }
  },
};
