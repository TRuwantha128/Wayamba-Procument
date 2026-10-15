import { ApiError } from "../utils/apiError.js";
import { supplierMessageRepository as repo } from "../repositories/supplierMessageRepository.js";
import { supplierRepository } from "../repositories/supplierRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { notificationService } from "./notificationService.js";
import { mailService } from "./mailService.js";
import { supplierPushService } from "./supplierPushService.js";
import { removeStoredFile } from "../utils/storage.js";

const hasPerm = (user, p) => (user?.permissions || []).map((x) => x.toUpperCase()).includes(p);
const assertSupplyBranch = (user) => {
  if (!(hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS"))) {
    throw new ApiError(403, "Only supply branch can send messages to suppliers");
  }
};

const discard = (files = []) => files.forEach((f) => removeStoredFile(f.path));
const text = (v, max) => String(v ?? "").trim().slice(0, max);
const portalUrl = (origin, path = "") => `${String(process.env.SUPPLIER_PORTAL_URL || process.env.PUBLIC_URL || origin || "").replace(/\/+$/, "")}/supplier${path}`;

const audienceLabel = (m) =>
  m.audience_type === "all" ? "All active suppliers"
  : m.audience_type === "category" ? `Category: ${m.audience_category}`
  : "Selected suppliers";

const emailRecipients = async (messageId, recipients, { subject, body, sender, origin, fileCount }) => {
  for (const r of recipients) {
    const to = [...new Set([r.email, r.login_email].filter(Boolean).map((e) => e.toLowerCase()))];
    if (!to.length) continue;
    const result = await mailService.send({
      to: to.join(", "),
      replyTo: sender.email,
      subject: `Wayamba University: ${subject}`,
      text:
        `Dear ${r.name},\n\n${body}\n\n` +
        (fileCount ? `This message has ${fileCount} attached document${fileCount === 1 ? "" : "s"}. ` : "") +
        `Read it and reply on the supplier portal: ${portalUrl(origin, `/messages/${messageId}`)}\n\n` +
        `${sender.full_name || ""}\nSupply Branch, Wayamba University of Sri Lanka`,
    });
    if (result.sent) await repo.markEmailed(messageId, r.id, null);
    else if (result.reason !== "Email is turned off") await repo.markEmailed(messageId, r.id, result.reason);
  }
};

export const supplierMessageService = {
  // ── Staff ────────────────────────────────────────────────────────────────
  async send(user, body = {}, files = [], origin) {
    try {
      assertSupplyBranch(user);
      const subject = text(body.subject, 200);
      const message = text(body.body, 10000);
      const type = ["all", "category", "selected"].includes(body.audience_type) ? body.audience_type : null;
      if (!subject) throw new ApiError(400, "Enter a subject.");
      if (!message) throw new ApiError(400, "Write the message.");
      if (!type) throw new ApiError(400, "Choose who receives the message.");

      let category = null;
      let supplierIds = [];
      if (type === "category") {
        category = text(body.category, 120);
        if (!category || !(await supplierRepository.findCategoryByName(category))) throw new ApiError(400, "Choose a supplier category.");
      }
      if (type === "selected") {
        let ids = body.supplier_ids;
        if (typeof ids === "string") {
          try { ids = JSON.parse(ids); } catch { ids = ids.split(","); }
        }
        supplierIds = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
        if (!supplierIds.length) throw new ApiError(400, "Select at least one supplier.");
      }

      const recipients = await repo.resolveAudience(type, { category, supplierIds });
      if (!recipients.length) throw new ApiError(400, "No active suppliers match. Nothing was sent.");

      const created = await repo.create({
        subject, body: message, audienceType: type, audienceCategory: category, sentBy: user.id, recipients, files,
      });
      await adminRepository.logAction(user.id, "SUPPLIER_MESSAGE_SENT", "supplier_message", created.id, {
        subject, audience: type, category, recipients: recipients.length, files: files.length,
      });

      const sender = { email: user.email, full_name: (await userRepository.findById(user.id))?.full_name };
      supplierPushService.notifySuppliers(recipients.map((r) => r.id), {
        title: "New message from the supply branch",
        body: subject,
        url: `/supplier/messages/${created.id}`,
        tag: `message-${created.id}`,
      });
      emailRecipients(created.id, recipients, { subject, body: message, sender, origin, fileCount: files.length })
        .catch((err) => console.error("Supplier message emails failed:", err.message));

      return { id: created.id, recipients: recipients.length };
    } catch (err) {
      discard(files);
      throw err;
    }
  },

  async list(user) {
    assertSupplyBranch(user);
    const rows = await repo.listForStaff();
    return rows.map((m) => ({ ...m, audience_label: audienceLabel(m) }));
  },

  async detail(user, id) {
    assertSupplyBranch(user);
    const message = await repo.findMessage(id);
    if (!message) throw new ApiError(404, "Message not found");
    const [recipients, files, replies] = await Promise.all([repo.recipientsOf(id), repo.filesOf(id), repo.repliesOf(id)]);
    await repo.markRepliesSeen(id);
    return {
      ...message,
      audience_label: audienceLabel(message),
      recipients,
      files: files.filter((f) => !f.reply_id),
      replies: replies.map((r) => ({ ...r, files: files.filter((f) => String(f.reply_id) === String(r.id)) })),
    };
  },

  async staffFile(user, fileId) {
    assertSupplyBranch(user);
    const file = await repo.findFile(fileId);
    if (!file) throw new ApiError(404, "File not found");
    return file;
  },

  async unreadReplies(user) {
    assertSupplyBranch(user);
    return { unread_replies: await repo.unreadRepliesTotal() };
  },

  // ── Supplier ─────────────────────────────────────────────────────────────
  async inbox(account) {
    return repo.inbox(account.supplier_id);
  },

  async summary(account) {
    return { unread: await repo.unreadCount(account.supplier_id) };
  },

  async open(account, id) {
    if (!(await repo.isRecipient(id, account.supplier_id))) throw new ApiError(404, "Message not found");
    const message = await repo.findMessage(id);
    const replies = await repo.repliesOf(id, account.supplier_id);
    const files = await repo.filesOf(id, { replyIds: replies.map((r) => r.id) });
    await repo.markRead(id, account.supplier_id);
    return {
      id: message.id,
      subject: message.subject,
      body: message.body,
      created_at: message.created_at,
      sent_by_name: message.sent_by_name,
      files: files.filter((f) => !f.reply_id),
      replies: replies.map((r) => ({
        id: r.id, body: r.body, created_at: r.created_at, seen: !!r.staff_read_at,
        files: files.filter((f) => String(f.reply_id) === String(r.id)),
      })),
    };
  },

  async reply(account, id, body = {}, files = []) {
    try {
      if (!(await repo.isRecipient(id, account.supplier_id))) throw new ApiError(404, "Message not found");
      const message = text(body.body, 5000);
      if (!message && !files.length) throw new ApiError(400, "Write a reply or attach a document.");
      const created = await repo.addReply({
        messageId: id, supplierId: account.supplier_id, accountId: account.id, body: message || "(Documents attached)", files,
      });
      const original = await repo.findMessage(id);
      const supplierName = account.supplier_name || account.company_name || "A supplier";
      let notify = original?.sent_by ? [original.sent_by] : [];
      if (!notify.length) notify = (await userRepository.findByPermission("MANAGE_SUPPLIERS")).map((u) => u.id);
      await notificationService.notifyUsers(notify, {
        eventType: "SUPPLIER_MESSAGE_REPLY",
        subject: `${supplierName} replied: ${original?.subject || "message"}`,
        message: (message || "Documents attached").slice(0, 200),
      });
      return { id: created.id, created_at: created.created_at };
    } catch (err) {
      discard(files);
      throw err;
    }
  },

  async supplierFile(account, fileId) {
    const file = await repo.findFile(fileId);
    if (!file) throw new ApiError(404, "File not found");
    const allowed = file.reply_id
      ? String(file.reply_supplier_id) === String(account.supplier_id)
      : await repo.isRecipient(file.message_id, account.supplier_id);
    if (!allowed) throw new ApiError(404, "File not found");
    return file;
  },
};
