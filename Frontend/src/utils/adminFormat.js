const ACRONYMS = new Set(["HOD", "VC", "DVC", "IT", "PO", "TEC", "MPP", "SQ", "AR", "SAR", "CMIS", "ID", "CSV", "PDF", "LKR"]);

export const humanize = (value) =>
  String(value || "")
    .split("_")
    .filter(Boolean)
    .map((w, i) => {
      const up = w.toUpperCase();
      if (ACRONYMS.has(up)) return up;
      const lo = w.toLowerCase();
      return i === 0 ? lo.charAt(0).toUpperCase() + lo.slice(1) : lo;
    })
    .join(" ");

export const money = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `LKR ${n.toLocaleString("en-LK", { maximumFractionDigits: 0 })}`;
};

export const daysSince = (date) => {
  if (!date) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 86400000));
};

export const relativeTime = (date) => {
  const diff = (Date.now() - new Date(date).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  const d = Math.floor(diff / 86400);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Date(date).toLocaleDateString();
};

export const shortDate = (date) =>
  date ? new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";

export const toISODate = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

export const downloadCsv = (filename, headers, rows) => {
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const STAGES = [
  { key: "spec",        label: "Spec review",      tone: "violet" },
  { key: "requester",   label: "With requester",   tone: "amber" },
  { key: "approval",    label: "Approval",         tone: "blue" },
  { key: "procurement", label: "Procurement",      tone: "teal" },
  { key: "delivery",    label: "Delivery",         tone: "indigo" },
  { key: "done",        label: "Completed",        tone: "green" },
  { key: "closed",      label: "Rejected / closed", tone: "red" },
];

export const stageOf = (status, method) => {
  const s = String(status || "").toUpperCase();
  if (s === "APPROVED") return method === "URGENT_SQ" ? "requester" : "procurement";
  if (["COMPLETED", "URGENT_COMPLETED", "DELIVERY_CONFIRMED"].includes(s)) return "done";
  if (["REJECTED", "CANCELLED", "COMMITTEE_REJECTED"].includes(s)) return "closed";
  if (s.startsWith("SPEC_RETURNED") || s.includes("RETURNED") || s === "CLARIFICATION_REQUESTED") return "requester";
  if (s.startsWith("SPEC")) return "spec";
  if (s.startsWith("APPROVAL") || s.startsWith("CLARIFICATION") || s === "PENDING") return "approval";
  if (s.startsWith("DELIVER")) return "delivery";
  return "procurement";
};

export const stageMeta = (key) => STAGES.find((s) => s.key === key) || STAGES[3];

export const OPEN_STAGES = ["spec", "requester", "approval", "procurement", "delivery"];

export const STALL_DAYS = 7;

export const compactMoney = (value) => {
  const n = Number(value) || 0;
  if (n >= 1e9) return `LKR ${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`;
  if (n >= 1e6) return `LKR ${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e3) return `LKR ${(n / 1e3).toFixed(0)}K`;
  return `LKR ${n.toFixed(0)}`;
};

export const initials = (name) =>
  String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

export const avatarHue = (name) =>
  [...String(name || "")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export const printReport = (title, subtitle, headers, rows, target) => {
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const w = target || window.open("", "_blank");
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>${esc(title)}</title><style>
    body{font-family:"Segoe UI",system-ui,sans-serif;color:#0f172a;margin:28px}
    h1{font-size:20px;margin:0 0 4px}p{margin:0 0 18px;color:#64748b;font-size:12px}
    table{width:100%;border-collapse:collapse;font-size:11px}
    th{text-align:left;background:#f1f5f9;padding:7px 8px;border-bottom:2px solid #cbd5e1}
    td{padding:6px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top}
    tr:nth-child(even) td{background:#f8fafc}
    @page{size:A4 landscape;margin:12mm}
  </style></head><body><h1>${esc(title)}</h1><p>${esc(subtitle)}</p><table><thead><tr>${
    headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")
  }</tbody></table><script>window.onload=function(){window.print()}<\/script></body></html>`);
  w.document.close();
  return true;
};
