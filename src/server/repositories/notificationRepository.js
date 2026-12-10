import { query } from "../config/db.js";

export const notificationRepository = {
  async createMany(userIds, payload) {
    if (!userIds.length) return [];

    const values = [];
    const placeholders = [];

    userIds.forEach((userId, index) => {
      const base = index * 7;
      placeholders.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, TRUE)`,
      );
      values.push(
        userId,
        payload.eventType,
        payload.subject,
        payload.message,
        payload.entityType || null,
        payload.entityId || null,
        payload.link || null,
      );
    });

    const { rows } = await query(
      `INSERT INTO notifications (user_id, event_type, subject, message, entity_type, entity_id, link, refs_backfilled)
       VALUES ${placeholders.join(",")}
       RETURNING id, user_id, event_type, subject, message, is_read, created_at`,
      values,
    );

    return rows;
  },

  async listByUserId(userId, { limit = 50, before = null, unreadOnly = false, eventTypes = null, excludeTypes = null } = {}) {
    const params = [userId];
    const where = ["user_id = $1"];
    if (unreadOnly) where.push("is_read = FALSE");
    if (before) {
      params.push(before);
      where.push(`id < $${params.length}`);
    }
    if (eventTypes) {
      params.push(eventTypes);
      where.push(`event_type = ANY($${params.length}::text[])`);
    }
    if (excludeTypes) {
      params.push(excludeTypes);
      where.push(`NOT (event_type = ANY($${params.length}::text[]))`);
    }
    params.push(limit);
    const { rows } = await query(
      `SELECT id, event_type, subject, message, is_read, read_at, created_at, entity_type, entity_id, link
       FROM notifications
       WHERE ${where.join(" AND ")}
       ORDER BY id DESC
       LIMIT $${params.length}`,
      params,
    );
    return rows;
  },

  async countUnread(userId) {
    const { rows } = await query(
      `SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [userId],
    );
    return rows[0]?.count || 0;
  },

  async countUnreadByEvent(userId) {
    const { rows } = await query(
      `SELECT event_type, COUNT(*)::int AS count
         FROM notifications
        WHERE user_id = $1 AND is_read = FALSE
        GROUP BY event_type`,
      [userId],
    );
    return rows;
  },

  async markRead(userId, notificationId) {
    const { rows } = await query(
      `UPDATE notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, userId],
    );
    return rows[0] || null;
  },

  async markUnread(userId, notificationId) {
    const { rows } = await query(
      `UPDATE notifications
       SET is_read = FALSE, read_at = NULL
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, userId],
    );
    return rows[0] || null;
  },

  async markAllRead(userId) {
    const { rows } = await query(
      `UPDATE notifications
       SET is_read = TRUE, read_at = NOW()
       WHERE user_id = $1 AND is_read = FALSE
       RETURNING id`,
      [userId],
    );
    return { updated: rows.length };
  },

  async remove(userId, notificationId) {
    const { rowCount } = await query(
      `DELETE FROM notifications WHERE id = $1 AND user_id = $2`,
      [notificationId, userId],
    );
    return { deleted: rowCount };
  },
};
