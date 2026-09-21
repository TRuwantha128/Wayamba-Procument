import {
  FileText, FileSearch, ShieldCheck, Briefcase, Users, Scale, ShoppingCart,
  Truck, Wallet, Zap, Bell,
} from "lucide-react";

export const NOTIFICATION_CATEGORIES = {
  request:       { label: "Requests",       icon: FileText,     tone: "blue" },
  specification: { label: "Specifications", icon: FileSearch,   tone: "indigo" },
  approval:      { label: "Approvals",      icon: ShieldCheck,  tone: "green" },
  procurement:   { label: "Procurement",    icon: Briefcase,    tone: "slate" },
  tec:           { label: "TEC Board",      icon: Users,        tone: "violet" },
  committee:     { label: "Committee",      icon: Scale,        tone: "teal" },
  order:         { label: "Purchase orders",icon: ShoppingCart, tone: "blue" },
  delivery:      { label: "Deliveries",     icon: Truck,        tone: "amber" },
  budget:        { label: "Budget",         icon: Wallet,       tone: "rose" },
  urgent:        { label: "Urgent",         icon: Zap,          tone: "red" },
  general:       { label: "General",        icon: Bell,         tone: "slate" },
};

export const categoryMeta = (key) => NOTIFICATION_CATEGORIES[key] || NOTIFICATION_CATEGORIES.general;

export const timeAgo = (value) => {
  const date = new Date(value);
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 45) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) {
    const h = Math.floor(diff / 3600);
    return `${h} hour${h > 1 ? "s" : ""} ago`;
  }
  if (diff < 7 * 86400) {
    const d = Math.floor(diff / 86400);
    return d === 1 ? "Yesterday" : `${d} days ago`;
  }
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
  });
};

export const fullTime = (value) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

export const groupByDay = (items) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const yesterday = today - 86400000;
  const week = today - 6 * 86400000;
  const groups = [
    { key: "today", label: "Today", items: [] },
    { key: "yesterday", label: "Yesterday", items: [] },
    { key: "week", label: "Earlier this week", items: [] },
    { key: "older", label: "Older", items: [] },
  ];
  for (const n of items) {
    const t = new Date(n.created_at).getTime();
    if (t >= today) groups[0].items.push(n);
    else if (t >= yesterday) groups[1].items.push(n);
    else if (t >= week) groups[2].items.push(n);
    else groups[3].items.push(n);
  }
  return groups.filter((g) => g.items.length > 0);
};

export const NOTIFICATIONS_CHANGED = "notifications:changed";
export const announceNotificationsChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
