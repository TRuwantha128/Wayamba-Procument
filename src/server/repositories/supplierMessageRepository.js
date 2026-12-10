import { query, pool } from "../config/db.js";

const AUDIENCE_SELECT = `
  SELECT s.id, s.name, s.email, a.email AS login_email
    FROM suppliers s
    LEFT JOIN supplier_accounts a ON a.supplier_id = s.id AND a.status = 'active'`;

export const supplierMessageRepository = {
  async resolveAudience(type, { category, supplierIds }) {
    if (type === "all") {
      const { rows } = await query(`${AUDIENCE_SELECT} WHERE s.is_active IS NOT FALSE ORDER BY s.name`);
      return rows;
    }
    if (type === "category") {
      const { rows } = await query(
        `${AUDIENCE_SELECT} WHERE s.is_active IS NOT FALSE AND s.category = $1 ORDER BY s.name`,
        [category],
      );
      return rows;
    }
    const { rows } = await query(
      `${AUDIENCE_SELECT} WHERE s.is_active IS NOT FALSE AND s.id = ANY($1::bigint[]) ORDER BY s.name`,
      [supplierIds],
    );
    return rows;
  },

  async create({ subject, body, audienceType, audienceCategory, sentBy, recipients, files }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `INSERT INTO supplier_messages (subject, body, audience_type, audience_category, sent_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
        [subject, body, audienceType, audienceCategory, sentBy],
      );
      const messageId = rows[0].id;
      await client.query(
        `INSERT INTO supplier_message_recipients (message_id, supplier_id, email)
         SELECT $1, s.id, s.email FROM suppliers s WHERE s.id = ANY($2::bigint[])`,
        [messageId, recipients.map((r) => r.id)],
      );
      for (const f of files) {
        await client.query(
          `INSERT INTO supplier_message_files (message_id, file_path, original_name, file_type, file_size)
           VALUES ($1, $2, $3, $4, $5)`,
          [messageId, f.path, f.originalname, f.mimetype, f.size],
        );
      }
      await client.query("COMMIT");
      return { id: messageId, created_at: rows[0].created_at };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  },

  async markEmailed(messageId, supplierId, error) {
    await query(
      `UPDATE supplier_message_recipients
          SET emailed_at = CASE WHEN $3::text IS NULL THEN NOW() ELSE emailed_at END, email_error = $3
        WHERE message_id = $1 AND supplier_id = $2`,
      [messageId, supplierId, error],
    );
  },

  // ── Staff ────────────────────────────────────────────────────────────────
  async listForStaff() {
    const { rows } = await query(
      `SELECT m.id, m.subject, m.audience_type, m.audience_category, m.created_at,
              u.full_name AS sent_by_name,
              (SELECT COUNT(*)::int FROM supplier_message_recipients r WHERE r.message_id = m.id) AS recipients,
              (SELECT COUNT(*)::int FROM supplier_message_recipients r WHERE r.message_id = m.id AND r.read_at IS NOT NULL) AS read_count,
              (SELECT COUNT(*)::int FROM supplier_message_files f WHERE f.message_id = m.id AND f.reply_id IS NULL) AS files,
              (SELECT COUNT(*)::int FROM supplier_message_replies p WHERE p.message_id = m.id) AS replies,
              (SELECT COUNT(*)::int FROM supplier_message_replies p WHERE p.message_id = m.id AND p.staff_read_at IS NULL) AS unread_replies
         FROM supplier_messages m
         LEFT JOIN users u ON u.id = m.sent_by
        ORDER BY m.created_at DESC
        LIMIT 300`,
    );
    return rows;
  },

  async findMessage(id) {
    const { rows } = await query(
      `SELECT m.*, u.full_name AS sent_by_name, u.email AS sent_by_email
         FROM supplier_messages m LEFT JOIN users u ON u.id = m.sent_by
        WHERE m.id = $1`,
      [id],
    );
    return rows[0] || null;
  },

  async recipientsOf(messageId) {
    const { rows } = await query(
      `SELECT r.supplier_id, s.name, r.email, r.emailed_at, r.email_error, r.read_at,
              (a.id IS NOT NULL AND a.status = 'active') AS has_login
         FROM supplier_message_recipients r
         JOIN suppliers s ON s.id = r.supplier_id
         LEFT JOIN supplier_accounts a ON a.supplier_id = r.supplier_id
        WHERE r.message_id = $1
        ORDER BY s.name`,
      [messageId],
    );
    return rows;
  },

  async filesOf(messageId, { replyIds = null } = {}) {
    const { rows } = await query(
      `SELECT id, reply_id, original_name, file_type, file_size, uploaded_at
         FROM supplier_message_files
        WHERE message_id = $1 AND (reply_id IS NULL OR ($2::bigint[] IS NULL OR reply_id = ANY($2::bigint[])))
        ORDER BY id`,
      [messageId, replyIds],
    );
    return rows;
  },

  async repliesOf(messageId, supplierId = null) {
    const { rows } = await query(
      `SELECT p.id, p.supplier_id, s.name AS supplier_name, p.body, p.created_at, p.staff_read_at
         FROM supplier_message_replies p
         JOIN suppliers s ON s.id = p.supplier_id
        WHERE p.message_id = $1 AND ($2::bigint IS NULL OR p.supplier_id = $2)
        ORDER BY p.created_at`,
      [messageId, supplierId],
    );
    return rows;
  },

  async markRepliesSeen(messageId) {
    await query(`UPDATE supplier_message_replies SET staff_read_at = NOW() WHERE message_id = $1 AND staff_read_at IS NULL`, [messageId]);
  },

  async findFile(fileId) {
    const { rows } = await query(
      `SELECT f.*, p.supplier_id AS reply_supplier_id
         FROM supplier_message_files f
         LEFT JOIN supplier_message_replies p ON p.id = f.reply_id
        WHERE f.id = $1`,
      [fileId],
    );
    return rows[0] || null;
  },

  async unreadRepliesTotal() {
    const { rows } = await query(`SELECT COUNT(*)::int AS n FROM supplier_message_replies WHERE staff_read_at IS NULL`);
    return rows[0].n;
  },

  // ── Supplier ─────────────────────────────────────────────────────────────
  async inbox(supplierId) {
    const { rows } = await query(
      `SELECT m.id, m.subject, LEFT(m.body, 160) AS preview, m.created_at, r.read_at,
              (SELECT COUNT(*)::int FROM supplier_message_files f WHERE f.message_id = m.id AND f.reply_id IS NULL) AS files,
              (SELECT COUNT(*)::int FROM supplier_message_replies p WHERE p.message_id = m.id AND p.supplier_id = $1) AS my_replies
         FROM supplier_message_recipients r
         JOIN supplier_messages m ON m.id = r.message_id
        WHERE r.supplier_id = $1
        ORDER BY m.created_at DESC
        LIMIT 300`,
      [supplierId],
    );
    return rows;
  },

  async isRecipient(messageId, supplierId) {
    const { rowCount } = await query(
      `SELECT 1 FROM supplier_message_recipients WHERE message_id = $1 AND supplier_id = $2`,
      [messageId, supplierId],
    );
    return rowCount > 0;
  },

  async markRead(messageId, supplierId) {
    await query(
      `UPDATE supplier_message_recipients SET read_at = NOW()
        WHERE message_id = $1 AND supplier_id = $2 AND read_at IS NULL`,
      [messageId, supplierId],
    );
  },

  async unreadCount(supplierId) {
    const { rows } = await query(
      `SELECT COUNT(*)::int AS n FROM supplier_message_recipients WHERE supplier_id = $1 AND read_at IS NULL`,
      [supplierId],
    );
    return rows[0].n;
  },

  async addReply({ messageId, supplierId, accountId, body, files }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `INSERT INTO supplier_message_replies (message_id, supplier_id, account_id, body)
         VALUES ($1, $2, $3, $4) RETURNING id, created_at`,
        [messageId, supplierId, accountId, body],
      );
      for (const f of files) {
        await client.query(
          `INSERT INTO supplier_message_files (message_id, reply_id, file_path, original_name, file_type, file_size)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [messageId, rows[0].id, f.path, f.originalname, f.mimetype, f.size],
        );
      }
      await client.query("COMMIT");
      return rows[0];
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  },
};
