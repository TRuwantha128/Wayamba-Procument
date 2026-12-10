import { notificationRepository } from "../repositories/notificationRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { describeEvent, NOTIFICATION_EVENTS, CATEGORIES } from "../utils/notificationCatalog.js";
import { resolveLinks } from "./notificationLinkResolver.js";

const withRefs = (payload) => {
  const meta = describeEvent(payload.eventType);
  return {
    ...payload,
    entityType: payload.entityType || (payload.entityId ? meta.entity : null),
  };
};

const shape = (row, link) => {
  const meta = describeEvent(row.event_type);
  return {
    id: row.id,
    event_type: row.event_type,
    subject: row.subject,
    message: row.message,
    is_read: row.is_read,
    read_at: row.read_at,
    created_at: row.created_at,
    category: meta.category,
    priority: meta.priority,
    link,
  };
};

const eventsInCategory = (category) =>
  Object.entries(NOTIFICATION_EVENTS)
    .filter(([, v]) => v.category === category)
    .map(([k]) => k);

export const notificationService = {
  async notifyByRoles(roles, payload) {
    const usersByRole = await Promise.all(
      roles.map((role) => userRepository.findByRole(role)),
    );
    const userIds = [...new Set(usersByRole.flat().map((u) => u.id))];
    return notificationRepository.createMany(userIds, withRefs(payload));
  },

  async notifyUsers(userIds, payload) {
    const deduped = [...new Set(userIds.filter(Boolean))];
    return notificationRepository.createMany(deduped, withRefs(payload));
  },

  async myNotifications(userId) {
    return notificationRepository.listByUserId(userId);
  },

  async list(user, { limit, before, unreadOnly, category } = {}) {
    const size = Math.min(Math.max(Number(limit) || 20, 1), 100);
    let eventTypes = null;
    let excludeTypes = null;
    if (category && category !== "all") {
      if (category === CATEGORIES.GENERAL) {
        excludeTypes = Object.keys(NOTIFICATION_EVENTS);
      } else {
        eventTypes = eventsInCategory(category);
        if (eventTypes.length === 0) return { items: [], nextCursor: null, unread: await notificationRepository.countUnread(user.id) };
      }
    }
    const rows = await notificationRepository.listByUserId(user.id, {
      limit: size + 1,
      before: before ? Number(before) : null,
      unreadOnly: !!unreadOnly,
      eventTypes,
      excludeTypes,
    });
    const page = rows.slice(0, size);
    const links = await resolveLinks(user, page, describeEvent);
    const unread = await notificationRepository.countUnread(user.id);
    return {
      items: page.map((r, i) => shape(r, links[i])),
      nextCursor: rows.length > size ? page[page.length - 1].id : null,
      unread,
    };
  },

  async summary(user) {
    const rows = await notificationRepository.countUnreadByEvent(user.id);
    const byCategory = {};
    let total = 0;
    for (const r of rows) {
      const cat = describeEvent(r.event_type).category;
      byCategory[cat] = (byCategory[cat] || 0) + r.count;
      total += r.count;
    }
    return { unread: total, byCategory };
  },

  async open(user, notificationId) {
    const row = await notificationRepository.markRead(user.id, notificationId);
    if (!row) return null;
    const [link] = await resolveLinks(user, [row], describeEvent);
    return shape(row, link);
  },

  async markRead(userId, notificationId) {
    return notificationRepository.markRead(userId, notificationId);
  },

  async markUnread(userId, notificationId) {
    return notificationRepository.markUnread(userId, notificationId);
  },

  async markAllRead(userId) {
    return notificationRepository.markAllRead(userId);
  },

  async remove(userId, notificationId) {
    return notificationRepository.remove(userId, notificationId);
  },
};
