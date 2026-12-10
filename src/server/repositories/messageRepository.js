import { query } from "../config/db.js";

export const messageRepository = {
  async send(senderId, receiverId, content) {
    const { rows } = await query(
      `INSERT INTO messages (sender_id, receiver_id, content)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [senderId, receiverId, content],
    );
    return rows[0];
  },

  async getConversation(userAId, userBId) {
    const { rows } = await query(
      `SELECT m.*, 
              s.full_name AS sender_name, s.role AS sender_role,
              r.full_name AS receiver_name, r.role AS receiver_role
       FROM messages m
       JOIN users s ON m.sender_id = s.id
       JOIN users r ON m.receiver_id = r.id
       WHERE (m.sender_id = $1 AND m.receiver_id = $2)
          OR (m.sender_id = $2 AND m.receiver_id = $1)
       ORDER BY m.created_at ASC`,
      [userAId, userBId],
    );
    return rows;
  },

  async markConversationRead(readerId, senderId) {
    await query(
      `UPDATE messages
       SET is_read = TRUE
       WHERE receiver_id = $1 AND sender_id = $2 AND is_read = FALSE`,
      [readerId, senderId],
    );
  },

  async getConversationList(userId) {
    const { rows } = await query(
      `SELECT DISTINCT ON (other_user_id)
         other_user_id,
         other_name,
         other_role,
         last_message,
         last_message_at,
         unread_count
       FROM (
         SELECT
           CASE WHEN m.sender_id = $1 THEN m.receiver_id ELSE m.sender_id END AS other_user_id,
           CASE WHEN m.sender_id = $1 THEN r.full_name ELSE s.full_name END AS other_name,
           CASE WHEN m.sender_id = $1 THEN r.role ELSE s.role END AS other_role,
           m.content AS last_message,
           m.created_at AS last_message_at,
           (
             SELECT COUNT(*) FROM messages unread
             WHERE unread.receiver_id = $1
               AND unread.sender_id = CASE WHEN m.sender_id = $1 THEN m.receiver_id ELSE m.sender_id END
               AND unread.is_read = FALSE
           ) AS unread_count
         FROM messages m
         JOIN users s ON m.sender_id = s.id
         JOIN users r ON m.receiver_id = r.id
         WHERE m.sender_id = $1 OR m.receiver_id = $1
         ORDER BY m.created_at DESC
       ) sub
       ORDER BY other_user_id, last_message_at DESC`,
      [userId],
    );
    return rows;
  },

  async getTotalUnread(userId) {
    const { rows } = await query(
      `SELECT COUNT(*) AS count FROM messages
       WHERE receiver_id = $1 AND is_read = FALSE`,
      [userId],
    );
    return parseInt(rows[0].count, 10);
  },

  async getAllUsers(excludeUserId) {
    const { rows } = await query(
      `SELECT id, full_name, role FROM users
       WHERE id != $1
       ORDER BY full_name ASC`,
      [excludeUserId],
    );
    return rows;
  },
};