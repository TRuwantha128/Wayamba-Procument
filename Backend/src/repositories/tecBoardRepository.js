import * as db from "../config/db.js";

export const tecBoardRepository = {
  async createMember(userId, specialization, designation, department, memberType = "TEC_BOARD") {
    const result = await db.query(
      `INSERT INTO tec_board_members (user_id, specialization, designation, department, member_type, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id, user_id, specialization, designation, department, member_type, is_active, created_at`,
      [userId, specialization, designation, department, memberType]
    );
    return result.rows[0];
  },

  async findMemberByUserId(userId) {
    const result = await db.query(
      `SELECT id, user_id, specialization, designation, department, member_type, is_active, created_at, updated_at
       FROM tec_board_members
       WHERE user_id = $1`,
      [userId]
    );
    return result.rows[0] || null;
  },

  async findMemberById(memberId) {
    const result = await db.query(
      `SELECT id, user_id, specialization, designation, department, member_type, is_active, created_at, updated_at
       FROM tec_board_members
       WHERE id = $1 AND deleted_at IS NULL`,
      [memberId]
    );
    return result.rows[0] || null;
  },

  async listActiveMembers() {
    const result = await db.query(
      `SELECT tbm.id, tbm.user_id, tbm.specialization, tbm.designation, tbm.department, tbm.member_type,
              u.full_name, u.email
       FROM tec_board_members tbm
       JOIN users u ON tbm.user_id = u.id
       WHERE tbm.is_active = TRUE AND tbm.deleted_at IS NULL
       ORDER BY u.full_name ASC`
    );
    return result.rows;
  },

 async listAllMembers() {
    const result = await db.query(
      `SELECT tbm.id, tbm.user_id, tbm.specialization, tbm.designation, tbm.department, tbm.member_type,
              tbm.is_active, u.full_name, u.email, u.role, u.status, tbm.created_at
       FROM tec_board_members tbm
       JOIN users u ON tbm.user_id = u.id
       WHERE tbm.deleted_at IS NULL
       ORDER BY tbm.is_active DESC, u.full_name ASC`
    );
    return result.rows;
  },

  async updateMember(memberId, { specialization, designation, department, memberType, isActive }) {
    const result = await db.query(
      `UPDATE tec_board_members
       SET specialization = COALESCE($1, specialization),
           designation = COALESCE($2, designation),
           department = COALESCE($3, department),
           member_type = COALESCE($4, member_type),
           is_active = COALESCE($5, is_active),
           updated_at = NOW()
       WHERE id = $6
       RETURNING id, user_id, specialization, designation, department, member_type, is_active, updated_at`,
      [specialization, designation, department, memberType, isActive, memberId]
    );
    return result.rows[0] || null;
  },

  async deactivateMember(memberId) {
    const result = await db.query(
      `UPDATE tec_board_members
       SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1
       RETURNING id, user_id, is_active, updated_at`,
      [memberId]
    );
    return result.rows[0] || null;
  },

  async softDeleteMember(memberId) {
    const result = await db.query(
      `UPDATE tec_board_members
       SET is_active = FALSE, deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, user_id, member_type`,
      [memberId]
    );
    const member = result.rows[0] || null;
    if (member) {
      await db.query(
        `UPDATE users
         SET status = 'deleted',
             email = CONCAT('deleted.', id, '.', EXTRACT(EPOCH FROM NOW())::bigint, '.', email)
         WHERE id = $1 AND status <> 'deleted'`,
        [member.user_id]
      );
    }
    return member;
  },

  async listCommitteeRoles() {
    const result = await db.query(
      `SELECT role_key, display_name, description
       FROM system_roles
       WHERE is_active = TRUE AND permissions::text ILIKE '%COMMITTEE_ACCESS%'
       ORDER BY display_name ASC`
    );
    return result.rows;
  },

  async listCommitteeAccounts() {
    const result = await db.query(
      `SELECT u.id AS user_id, u.full_name, u.email, u.status AS account_status, u.role,
              r.display_name AS role_label,
              m.id AS member_id, m.specialization, m.designation, m.department,
              m.member_type, m.is_active AS member_active
       FROM users u
       JOIN system_roles r ON r.role_key = u.role
       LEFT JOIN tec_board_members m ON m.user_id = u.id AND m.deleted_at IS NULL
       WHERE u.status <> 'deleted'
         AND r.is_active = TRUE
         AND r.permissions::text ILIKE '%COMMITTEE_ACCESS%'
       ORDER BY u.full_name ASC`
    );
    return result.rows;
  },

  async findCommitteeAccount(userId) {
    const rows = await this.listCommitteeAccounts();
    return rows.find((r) => Number(r.user_id) === Number(userId)) || null;
  },

  async setUserActive(userId, active) {
    const result = await db.query(
      `UPDATE users SET status = $2 WHERE id = $1 RETURNING id, status`,
      [userId, active ? "active" : "inactive"]
    );
    return result.rows[0] || null;
  },

  async createSchedule(jobId, scheduleByUserId) {
    const result = await db.query(
      `INSERT INTO tec_schedules (job_id, schedule_sent_by, tec_decision_status)
       VALUES ($1, $2, 'PENDING')
       RETURNING id, job_id, schedule_sent_by, schedule_sent_at, tec_decision_status, round, created_at`,
      [jobId, scheduleByUserId]
    );
    return result.rows[0];
  },

  async findScheduleByJobId(jobId) {
    const result = await db.query(
      `SELECT ts.id, ts.job_id, ts.schedule_sent_by, ts.schedule_sent_at, ts.tec_decision_status,
              ts.tec_decision_notes, ts.decided_at, ts.decided_by, ts.created_at, ts.updated_at,
              u.full_name as sent_by_name, d.full_name as decided_by_name
       FROM tec_schedules ts
       LEFT JOIN users u ON ts.schedule_sent_by = u.id
       LEFT JOIN users d ON ts.decided_by = d.id
       WHERE ts.job_id = $1`,
      [jobId]
    );
    return result.rows[0] || null;
  },

  async findScheduleById(scheduleId) {
    const result = await db.query(
      `SELECT ts.id, ts.job_id, ts.schedule_sent_by, ts.schedule_sent_at, ts.tec_decision_status,
              ts.tec_decision_notes, ts.decided_at, ts.decided_by, ts.created_at, ts.updated_at,
              u.full_name as sent_by_name, d.full_name as decided_by_name
       FROM tec_schedules ts
       LEFT JOIN users u ON ts.schedule_sent_by = u.id
       LEFT JOIN users d ON ts.decided_by = d.id
       WHERE ts.id = $1`,
      [scheduleId]
    );
    return result.rows[0] || null;
  },

  async updateScheduleStatus(scheduleId, status, notes, decidedByUserId) {
    const result = await db.query(
      `UPDATE tec_schedules
       SET tec_decision_status = $1,
           tec_decision_notes = $2,
           decided_by = $3,
           decided_at = NOW(),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, job_id, tec_decision_status, tec_decision_notes, decided_at, decided_by`,
      [status, notes, decidedByUserId, scheduleId]
    );
    return result.rows[0] || null;
  },

  async notifyTecMembers(tecScheduleId) {
    const result = await db.query(
      `SELECT tbm.id, tbm.user_id, u.full_name, u.email
       FROM tec_board_members tbm
       JOIN users u ON tbm.user_id = u.id
       WHERE tbm.is_active = TRUE AND tbm.deleted_at IS NULL
         AND COALESCE(tbm.member_type, 'TEC_BOARD') = 'TEC_BOARD'
         AND u.status = 'active'
       ORDER BY u.full_name ASC`
    );
    const members = result.rows;
    for (const member of members) {
      await db.query(
        `INSERT INTO tec_schedule_notifications (tec_schedule_id, tec_member_id, is_read)
         VALUES ($1, $2, FALSE)`,
        [tecScheduleId, member.id]
      );
    }
    return members;
  },

  async getTecNotifications(tecMemberId) {
    const result = await db.query(
      `SELECT tsn.id, tsn.tec_schedule_id, tsn.is_read, tsn.created_at,
              ts.job_id, ts.schedule_sent_at, ts.tec_decision_status,
              j.job_number, u.full_name as sent_by
       FROM tec_schedule_notifications tsn
       JOIN tec_schedules ts ON tsn.tec_schedule_id = ts.id
       JOIN jobs j ON ts.job_id = j.id
       LEFT JOIN users u ON ts.schedule_sent_by = u.id
       WHERE tsn.tec_member_id = $1
       ORDER BY tsn.created_at DESC`,
      [tecMemberId]
    );
    return result.rows;
  },

  async markNotificationAsRead(notificationId) {
    const result = await db.query(
      `UPDATE tec_schedule_notifications
       SET is_read = TRUE
       WHERE id = $1
       RETURNING id, is_read`,
      [notificationId]
    );
    return result.rows[0] || null;
  },

  async getUnreadNotificationsCount(tecMemberId) {
    const result = await db.query(
      `SELECT COUNT(*) as count
       FROM tec_schedule_notifications
       WHERE tec_member_id = $1 AND is_read = FALSE`,
      [tecMemberId]
    );
    return parseInt(result.rows[0].count, 10);
  },

  async listPendingSchedules() {
    const result = await db.query(
      `SELECT ts.id, ts.job_id, ts.schedule_sent_at, ts.tec_decision_status, ts.schedule_sent_by,
              j.job_number, j.procurement_method,
              u.full_name as requester_name, u.email as requester_email,
              sb.full_name as sent_by_name
       FROM tec_schedules ts
       JOIN jobs j ON ts.job_id = j.id
       JOIN purchase_requests pr ON j.purchase_request_id = pr.id
       JOIN users u ON pr.requester_id = u.id
       JOIN users sb ON ts.schedule_sent_by = sb.id
       WHERE ts.tec_decision_status = 'PENDING'
       ORDER BY ts.schedule_sent_at DESC`
    );
    return result.rows;
  },

  async saveItemDecision(tecScheduleId, requestItemId, supplierId, decision, remarks) {
    const result = await db.query(
      `INSERT INTO tec_item_decisions (tec_schedule_id, purchase_request_id, request_item_id, supplier_id, decision, remarks)
       VALUES ($1, (SELECT purchase_request_id FROM request_items WHERE id = $2), $2, $3, $4, $5)
       ON CONFLICT (tec_schedule_id, request_item_id, supplier_id)
       DO UPDATE SET decision = $4, remarks = $5, updated_at = NOW()
       RETURNING *`,
      [tecScheduleId, requestItemId, supplierId, decision, remarks]
    );
    return result.rows[0];
  },

  async getItemDecisionsBySchedule(tecScheduleId) {
    const result = await db.query(
      `SELECT tid.*, s.name as supplier_name, COALESCE(ri.item_name, pr.item_name) AS item_name
       FROM tec_item_decisions tid
       JOIN suppliers s ON tid.supplier_id = s.id
       JOIN purchase_requests pr ON tid.purchase_request_id = pr.id
       LEFT JOIN request_items ri ON ri.id = tid.request_item_id
       WHERE tid.tec_schedule_id = $1`,
      [tecScheduleId]
    );
    return result.rows;
  },

  async listAllSchedules() {
    const result = await db.query(
      `SELECT ts.id, ts.job_id, ts.schedule_sent_at, ts.tec_decision_status, ts.schedule_sent_by,
              j.job_number, j.procurement_method,
              u.full_name as requester_name, u.email as requester_email,
              sb.full_name as sent_by_name
       FROM tec_schedules ts
       JOIN jobs j ON ts.job_id = j.id
       JOIN purchase_requests pr ON j.purchase_request_id = pr.id
       JOIN users u ON pr.requester_id = u.id
       JOIN users sb ON ts.schedule_sent_by = sb.id
       ORDER BY ts.schedule_sent_at DESC`
    );
    return result.rows;
  },
  async upsertMemberDecision(scheduleId, memberId, decision, notes) {
  const result = await db.query(
    `INSERT INTO tec_schedule_decisions (tec_schedule_id, tec_member_id, decision, notes, decided_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (tec_schedule_id, tec_member_id)
     DO UPDATE SET decision = $3, notes = $4, decided_at = NOW()
     RETURNING *`,
    [scheduleId, memberId, decision, notes]
  );
  return result.rows[0];
},

async getMemberDecisionsBySchedule(scheduleId) {
  const result = await db.query(
    `SELECT tsd.tec_member_id, tsd.decision, tsd.notes, tsd.decided_at, u.full_name, tbm.user_id
     FROM tec_schedule_decisions tsd
     JOIN tec_board_members tbm ON tbm.id = tsd.tec_member_id
     JOIN users u ON u.id = tbm.user_id
     WHERE tsd.tec_schedule_id = $1
     ORDER BY tsd.decided_at ASC`,
    [scheduleId]
  );
  return result.rows;
},

async countActiveMembers() {
  const result = await db.query(
    `SELECT COUNT(*) as count FROM tec_board_members
     WHERE is_active = TRUE AND deleted_at IS NULL AND COALESCE(member_type, 'TEC_BOARD') = 'TEC_BOARD'`
  );
  return parseInt(result.rows[0].count, 10);
},

  async listSpecializations() {
    const result = await db.query(
      `SELECT s.id, s.name, s.group_key, s.created_at,
              (SELECT COUNT(*)::int FROM tec_board_members m
                WHERE m.specialization = s.name AND m.deleted_at IS NULL) AS member_count
         FROM specializations s
        ORDER BY s.name ASC`
    );
    return result.rows;
  },

  async findSpecializationById(id) {
    const result = await db.query(`SELECT id, name, group_key FROM specializations WHERE id = $1`, [id]);
    return result.rows[0] || null;
  },

  async findSpecializationByName(name) {
    const result = await db.query(
      `SELECT id, name, group_key FROM specializations WHERE LOWER(name) = LOWER($1) LIMIT 1`,
      [name]
    );
    return result.rows[0] || null;
  },

  async createSpecialization(name, groupKey) {
    const result = await db.query(
      `INSERT INTO specializations (name, group_key) VALUES ($1, $2) RETURNING id, name, group_key, created_at`,
      [name, groupKey]
    );
    return result.rows[0];
  },

  async updateSpecialization(id, oldName, name, groupKey) {
    const client = await db.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `UPDATE specializations SET name = $2, group_key = $3 WHERE id = $1 RETURNING id, name, group_key, created_at`,
        [id, name, groupKey]
      );
      let membersUpdated = 0;
      if (oldName !== name) {
        const m = await client.query(
          `UPDATE tec_board_members SET specialization = $2, updated_at = NOW() WHERE specialization = $1`,
          [oldName, name]
        );
        membersUpdated = m.rowCount;
      }
      await client.query("COMMIT");
      return { specialization: result.rows[0], membersUpdated };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async countSpecializationMembers(name) {
    const result = await db.query(
      `SELECT COUNT(*)::int AS n FROM tec_board_members WHERE specialization = $1 AND deleted_at IS NULL`,
      [name]
    );
    return result.rows[0].n;
  },

  async deleteSpecialization(id) {
    await db.query(`DELETE FROM specializations WHERE id = $1`, [id]);
  },

  async listSpecializationGroups() {
    const result = await db.query(
      `SELECT g.id, g.group_key, g.label, g.tone, g.created_at,
              (SELECT COUNT(*)::int FROM specializations s WHERE s.group_key = g.group_key) AS item_count
         FROM specialization_groups g
        ORDER BY g.id ASC`
    );
    return result.rows;
  },

  async findSpecializationGroupById(id) {
    const result = await db.query(`SELECT id, group_key, label, tone FROM specialization_groups WHERE id = $1`, [id]);
    return result.rows[0] || null;
  },

  async findSpecializationGroupByKey(key) {
    const result = await db.query(`SELECT id, group_key, label, tone FROM specialization_groups WHERE group_key = $1`, [key]);
    return result.rows[0] || null;
  },

  async findSpecializationGroupByLabel(label) {
    const result = await db.query(
      `SELECT id, group_key, label, tone FROM specialization_groups WHERE LOWER(label) = LOWER($1) LIMIT 1`,
      [label]
    );
    return result.rows[0] || null;
  },

  async createSpecializationGroup(key, label, tone) {
    const result = await db.query(
      `INSERT INTO specialization_groups (group_key, label, tone) VALUES ($1, $2, $3) RETURNING id, group_key, label, tone, created_at`,
      [key, label, tone]
    );
    return result.rows[0];
  },

  async renameSpecializationGroup(id, label) {
    const result = await db.query(
      `UPDATE specialization_groups SET label = $2 WHERE id = $1 RETURNING id, group_key, label, tone, created_at`,
      [id, label]
    );
    return result.rows[0] || null;
  },

  async countSpecializationsInGroup(key) {
    const result = await db.query(`SELECT COUNT(*)::int AS n FROM specializations WHERE group_key = $1`, [key]);
    return result.rows[0].n;
  },

  async deleteSpecializationGroup(id) {
    await db.query(`DELETE FROM specialization_groups WHERE id = $1`, [id]);
  },
};