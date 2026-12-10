import { query } from "../config/db.js";

/**
 * Adds the request_attachments table.
 *
 * item_index is the 0-based position of the item inside the request
 * (NULL = attachment belongs to the whole request, not a single item).
 * Position is used instead of request_items.id because modifyRequest()
 * deletes and recreates the item rows, which would otherwise orphan
 * every attachment on resubmission.
 */
export const migrateRequestAttachments = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS request_attachments (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
      item_index INTEGER,
      file_path TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      file_type TEXT,
      file_size BIGINT,
      uploaded_by BIGINT REFERENCES users(id),
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_request_attachments_request
      ON request_attachments(purchase_request_id);
  `);

  console.log("Migration complete: request_attachments");
};

export default migrateRequestAttachments;
