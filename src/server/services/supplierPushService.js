import crypto from "crypto";
import { query } from "../config/db.js";
import { ApiError } from "../utils/apiError.js";
import { sealSecret, openSecret } from "../utils/secretBox.js";
import { adminRepository } from "../repositories/adminRepository.js";

// Phone notifications for suppliers.
// - Browser and installed web app (Android Chrome, iPhone Safari 16.4+ from the home
//   screen, computers): standard web push. The keys are made automatically, no
//   outside account is needed.
// - Android / iPhone app: Firebase Cloud Messaging. Optional; the admin adds the
//   Firebase service account in Admin panel -> Email & Storage.

const VAPID_PURPOSE = "push-vapid";
const FCM_PURPOSE = "push-fcm";
const PLATFORMS = ["web", "android", "ios"];

let webpush = null;
const loadWebPush = async () => {
  if (!webpush) {
    try {
      webpush = (await import("web-push")).default;
    } catch {
      throw new ApiError(500, "Notifications need the web-push package. Run npm install in Backend.");
    }
  }
  return webpush;
};

const readRow = async () => (await query(`SELECT * FROM push_settings WHERE id = 1`)).rows[0] || {};

let vapidCache = null;
const vapidKeys = async () => {
  if (vapidCache) return vapidCache;
  const row = await readRow();
  const priv = row.vapid_private_key_enc ? openSecret(row.vapid_private_key_enc, VAPID_PURPOSE) : null;
  if (row.vapid_public_key && priv) {
    vapidCache = { publicKey: row.vapid_public_key, privateKey: priv };
    return vapidCache;
  }
  // First start, or JWT_SECRET changed: make new keys. Old browser subscriptions
  // belong to the old keys, so they are removed and suppliers turn notifications on again.
  const wp = await loadWebPush();
  const keys = wp.generateVAPIDKeys();
  await query(
    `UPDATE push_settings SET vapid_public_key = $1, vapid_private_key_enc = $2, updated_at = NOW() WHERE id = 1`,
    [keys.publicKey, sealSecret(keys.privateKey, VAPID_PURPOSE)],
  );
  await query(`DELETE FROM supplier_push_devices WHERE platform = 'web'`);
  vapidCache = keys;
  return vapidCache;
};

const vapidSubject = async () => {
  const pub = String(process.env.PUBLIC_URL || "").trim();
  if (/^https:\/\//i.test(pub)) return pub.replace(/\/+$/, "");
  const { rows } = await query(`SELECT from_email FROM mail_settings WHERE id = 1`).catch(() => ({ rows: [] }));
  return `mailto:${rows[0]?.from_email || "supply-branch@localhost.invalid"}`;
};

// ── Firebase (Android / iPhone app) ──────────────────────────────────────────
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

let fcmToken = null;
const fcmAccessToken = async (row, { fresh = false } = {}) => {
  if (!fresh && fcmToken && fcmToken.email === row.fcm_client_email && fcmToken.expires > Date.now() + 60000) return fcmToken.value;
  const key = openSecret(row.fcm_private_key_enc, FCM_PURPOSE);
  if (!key) throw new ApiError(400, "The saved Firebase key can no longer be read (JWT_SECRET changed). Add the service account file again.");
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: row.fcm_client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  let signature;
  try {
    signature = b64url(crypto.createSign("RSA-SHA256").update(`${head}.${claims}`).sign(key));
  } catch {
    throw new ApiError(400, "The Firebase private key is not valid. Download a new service account file.");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claims}.${signature}` }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new ApiError(400, `Firebase did not accept the service account: ${data.error_description || data.error || res.status}`);
  }
  fcmToken = { value: data.access_token, email: row.fcm_client_email, expires: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return fcmToken.value;
};

const sendFcm = async (row, device, msg) => {
  const token = await fcmAccessToken(row);
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(row.fcm_project_id)}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token: device.endpoint,
        notification: { title: msg.title, body: msg.body },
        data: { url: msg.url || "/supplier" },
        android: { priority: "HIGH", notification: { sound: "default", tag: msg.tag || undefined } },
        apns: { payload: { aps: { sound: "default" } } },
      },
    }),
  });
  if (res.ok) return { ok: true };
  const data = await res.json().catch(() => ({}));
  const status = data.error?.status || "";
  const gone = res.status === 404 || status === "UNREGISTERED" || (res.status === 400 && /registration token/i.test(data.error?.message || ""));
  return { ok: false, gone, error: data.error?.message || `HTTP ${res.status}` };
};

const sendWeb = async (device, msg) => {
  const wp = await loadWebPush();
  const keys = await vapidKeys();
  try {
    await wp.sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify({ title: msg.title, body: msg.body, url: msg.url || "/supplier", tag: msg.tag || null }),
      { TTL: 4 * 24 * 3600, urgency: "high", vapidDetails: { subject: await vapidSubject(), publicKey: keys.publicKey, privateKey: keys.privateKey } },
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, gone: err.statusCode === 404 || err.statusCode === 410, error: err.body || err.message };
  }
};

const deliver = async (devices, msg) => {
  if (!devices.length) return { sent: 0, failed: 0 };
  const row = await readRow();
  let sent = 0;
  let failed = 0;
  for (const d of devices) {
    let result;
    try {
      if (d.platform === "web") result = await sendWeb(d, msg);
      else if (row.fcm_enabled && row.fcm_project_id && row.fcm_private_key_enc) result = await sendFcm(row, d, msg);
      else result = { ok: false, error: "Phone app notifications are not set up" };
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    if (result.ok) {
      sent += 1;
      await query(`UPDATE supplier_push_devices SET last_sent_at = NOW(), last_error = NULL WHERE id = $1`, [d.id]);
    } else if (result.gone) {
      failed += 1;
      await query(`DELETE FROM supplier_push_devices WHERE id = $1`, [d.id]);
    } else {
      failed += 1;
      await query(`UPDATE supplier_push_devices SET last_error = $2 WHERE id = $1`, [d.id, String(result.error).slice(0, 300)]);
    }
  }
  return { sent, failed };
};

const settingsView = async () => {
  const row = await readRow();
  const { rows } = await query(
    `SELECT d.platform, COUNT(*)::int AS n FROM supplier_push_devices d GROUP BY d.platform`,
  );
  const devices = Object.fromEntries(PLATFORMS.map((p) => [p, rows.find((r) => r.platform === p)?.n || 0]));
  return {
    web_ready: !!row.vapid_public_key,
    fcm_enabled: !!row.fcm_enabled,
    fcm_project_id: row.fcm_project_id || "",
    fcm_client_email: row.fcm_client_email || "",
    has_fcm_key: !!row.fcm_private_key_enc,
    fcm_key_readable: row.fcm_private_key_enc ? openSecret(row.fcm_private_key_enc, FCM_PURPOSE) !== null : true,
    devices,
    updated_at: row.updated_at || null,
  };
};

export const supplierPushService = {
  async init() {
    try {
      await vapidKeys();
    } catch (err) {
      console.warn("Web push keys not ready:", err.message);
    }
  },

  // ── Supplier ─────────────────────────────────────────────────────────────
  async config() {
    const keys = await vapidKeys();
    const row = await readRow();
    return { web_public_key: keys.publicKey, app_push: !!(row.fcm_enabled && row.fcm_private_key_enc) };
  },

  async register(account, body = {}, userAgent = "") {
    const platform = PLATFORMS.includes(body.platform) ? body.platform : null;
    if (!platform) throw new ApiError(400, "Unknown device type.");
    let endpoint;
    let p256dh = null;
    let auth = null;
    if (platform === "web") {
      const sub = body.subscription || {};
      endpoint = String(sub.endpoint || "");
      p256dh = String(sub.keys?.p256dh || "");
      auth = String(sub.keys?.auth || "");
      if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) throw new ApiError(400, "This browser did not give a valid notification address.");
    } else {
      endpoint = String(body.token || "").trim();
      if (endpoint.length < 20) throw new ApiError(400, "The app did not give a valid notification token.");
    }
    if (endpoint.length > 2000) throw new ApiError(400, "Notification address is too long.");
    await query(
      `INSERT INTO supplier_push_devices (account_id, platform, endpoint, p256dh, auth, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (endpoint) DO UPDATE
         SET account_id = EXCLUDED.account_id, platform = EXCLUDED.platform, p256dh = EXCLUDED.p256dh,
             auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, last_seen_at = NOW(), last_error = NULL`,
      [account.id, platform, endpoint, p256dh, auth, String(userAgent || "").slice(0, 300)],
    );
    return { registered: true };
  },

  async unregister(account, body = {}) {
    const endpoint = String(body.endpoint || body.token || "");
    if (!endpoint) return { removed: 0 };
    const { rowCount } = await query(`DELETE FROM supplier_push_devices WHERE account_id = $1 AND endpoint = $2`, [account.id, endpoint]);
    return { removed: rowCount };
  },

  async test(account, body = {}) {
    const endpoint = String(body.endpoint || body.token || "");
    const { rows } = await query(
      `SELECT * FROM supplier_push_devices WHERE account_id = $1 AND ($2 = '' OR endpoint = $2)`,
      [account.id, endpoint],
    );
    if (!rows.length) throw new ApiError(400, "Notifications are not turned on for this device.");
    const result = await deliver(rows, { title: "Notifications are on", body: "You will get a message here for quotation requests, messages and gate passes.", url: "/supplier", tag: "test" });
    if (!result.sent) throw new ApiError(400, "The test notification could not be sent. Turn notifications off and on again.");
    return result;
  },

  // Never throws: notifications must not stop the main action.
  async notifySuppliers(supplierIds, msg) {
    try {
      const ids = [...new Set((supplierIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
      if (!ids.length) return;
      await query(
        `INSERT INTO supplier_notifications (supplier_id, title, body, url)
         SELECT unnest($1::bigint[]), $2, $3, $4`,
        [ids, String(msg.title || "").slice(0, 200), msg.body ? String(msg.body).slice(0, 500) : null, msg.url || null],
      );
      const { rows } = await query(
        `SELECT d.* FROM supplier_push_devices d
           JOIN supplier_accounts a ON a.id = d.account_id
          WHERE a.supplier_id = ANY($1::bigint[]) AND a.status = 'active'`,
        [ids],
      );
      await deliver(rows, msg);
    } catch (err) {
      console.error("Supplier notification failed:", err.message);
    }
  },

  // ── In-portal list (bell) ────────────────────────────────────────────────
  async listForSupplier(account) {
    const { rows } = await query(
      `SELECT id, title, body, url, created_at, read_at FROM supplier_notifications
        WHERE supplier_id = $1 ORDER BY created_at DESC, id DESC LIMIT 60`,
      [account.supplier_id],
    );
    const unread = await query(
      `SELECT COUNT(*)::int AS n FROM supplier_notifications WHERE supplier_id = $1 AND read_at IS NULL`,
      [account.supplier_id],
    );
    return { items: rows, unread: unread.rows[0].n };
  },

  async markRead(account, body = {}) {
    const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    if (!body.all && !ids.length) return { updated: 0 };
    const { rowCount } = await query(
      `UPDATE supplier_notifications SET read_at = NOW()
        WHERE supplier_id = $1 AND read_at IS NULL AND ($2::boolean OR id = ANY($3::bigint[]))`,
      [account.supplier_id, !!body.all, ids],
    );
    return { updated: rowCount };
  },

  // ── Admin ────────────────────────────────────────────────────────────────
  getSettings: settingsView,

  async saveSettings(admin, body = {}) {
    const current = await readRow();
    let projectId = current.fcm_project_id || null;
    let clientEmail = current.fcm_client_email || null;
    let keyEnc = current.fcm_private_key_enc || null;

    if (body.service_account) {
      let json = body.service_account;
      if (typeof json === "string") {
        try { json = JSON.parse(json); } catch { throw new ApiError(400, "That is not a Firebase service account file (it is not JSON)."); }
      }
      if (json?.type !== "service_account" || !json.project_id || !json.client_email || !json.private_key) {
        throw new ApiError(400, "That is not a Firebase service account file. In Firebase: Project settings → Service accounts → Generate new private key.");
      }
      projectId = String(json.project_id);
      clientEmail = String(json.client_email);
      keyEnc = sealSecret(String(json.private_key), FCM_PURPOSE);
      fcmToken = null;
    }
    if (body.remove_service_account) {
      projectId = null;
      clientEmail = null;
      keyEnc = null;
      fcmToken = null;
    }
    const enabled = !!body.fcm_enabled && !!keyEnc;
    if (body.fcm_enabled && !keyEnc) throw new ApiError(400, "Add the Firebase service account file first.");

    await query(
      `UPDATE push_settings
          SET fcm_enabled = $1, fcm_project_id = $2, fcm_client_email = $3, fcm_private_key_enc = $4,
              updated_by = $5, updated_at = NOW()
        WHERE id = 1`,
      [enabled, projectId, clientEmail, keyEnc, admin?.id || null],
    );
    await adminRepository.logAction(admin?.id || null, "PUSH_SETTINGS_UPDATED", "push_settings", 1, {
      fcm_enabled: enabled, fcm_project_id: projectId, new_key: !!body.service_account, removed: !!body.remove_service_account,
    });
    return settingsView();
  },

  async testFirebase(admin) {
    const row = await readRow();
    if (!row.fcm_private_key_enc) throw new ApiError(400, "Add the Firebase service account file first.");
    await fcmAccessToken(row, { fresh: true });
    await adminRepository.logAction(admin?.id || null, "PUSH_FIREBASE_TESTED", "push_settings", 1, { project: row.fcm_project_id });
    return { ok: true, message: `Firebase accepted the service account for project ${row.fcm_project_id}.` };
  },
};
