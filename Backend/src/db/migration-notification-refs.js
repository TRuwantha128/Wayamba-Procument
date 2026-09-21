import { query } from "../config/db.js";
import { NOTIFICATION_EVENTS } from "../utils/notificationCatalog.js";

const typesFor = (entity) =>
  Object.entries(NOTIFICATION_EVENTS).filter(([, v]) => v.entity === entity).map(([k]) => k);

const tableExists = async (name) => {
  const { rows } = await query(`SELECT to_regclass($1) AS t`, [name]);
  return !!rows[0].t;
};

const escapeRe = `regexp_replace(%COL%, '([.^$*+?()\\[\\]{}|\\\\/-])', '\\\\\\1', 'g')`;

const backfill = async (entity, table, column) => {
  if (!(await tableExists(table))) return;
  const esc = escapeRe.replace("%COL%", `x.${column}`);
  await query(
    `UPDATE notifications n
        SET entity_type = $1,
            entity_id = (
              SELECT x.id FROM ${table} x
               WHERE x.${column} IS NOT NULL AND length(x.${column}) > 2
                 AND (n.subject || ' ' || n.message) ~ ('(^|[^0-9A-Za-z])' || ${esc} || '($|[^0-9A-Za-z])')
               ORDER BY length(x.${column}) DESC
               LIMIT 1
            )
      WHERE n.entity_type IS NULL
        AND n.event_type = ANY($2::text[])`,
    [entity, typesFor(entity)]
  );
  await query(`UPDATE notifications SET entity_type = NULL WHERE entity_type = $1 AND entity_id IS NULL`, [entity]);
};

export const migrateNotificationRefs = async () => {
  await query(`
    ALTER TABLE notifications
      ADD COLUMN IF NOT EXISTS entity_type TEXT,
      ADD COLUMN IF NOT EXISTS entity_id BIGINT,
      ADD COLUMN IF NOT EXISTS link TEXT,
      ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS refs_backfilled BOOLEAN NOT NULL DEFAULT FALSE
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id) WHERE is_read = FALSE;
  `);

  const { rows } = await query(
    `SELECT COUNT(*)::int AS c FROM notifications WHERE refs_backfilled = FALSE`
  );
  if (rows[0].c > 0) {
    await backfill("PURCHASE_ORDER", "purchase_orders", "po_number");
    await backfill("JOB", "jobs", "job_number");
    await backfill("REQUEST", "purchase_requests", "request_id");
    await query(`UPDATE notifications SET refs_backfilled = TRUE WHERE refs_backfilled = FALSE`);
  }

  console.log("Notification refs migration complete.");
};
