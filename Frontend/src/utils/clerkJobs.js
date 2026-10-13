export const SUPPLIER_CATEGORIES = [
  "IT Equipment",
  "Electrical Equipment",
  "Laboratory Equipment",
  "Furniture",
  "Office Equipment",
];

export const JOB_STEPS = [
  { key: "category", label: "Category", sub: "Supplier category" },
  { key: "suppliers", label: "Suppliers", sub: "Invite suppliers" },
  { key: "letters", label: "Quotation Letters", sub: "Send requests" },
  { key: "quotations", label: "Quotations & TEC", sub: "Record and evaluate" },
];

export const JOB_STATUS_META = {
  CLERK_ASSIGNED: { label: "New Job", tone: "info", step: 0, action: "Start" },
  METHOD_SELECTED: { label: "New Job", tone: "info", step: 0, action: "Start" },
  CATEGORY_SELECTED: { label: "Selecting Suppliers", tone: "attention", step: 1, action: "Continue" },
  IN_PROCUREMENT: { label: "Awaiting Quotations", tone: "warning", step: 3, action: "Quotations" },
  QUOTATION_EVALUATED: { label: "Evaluated", tone: "success", step: 3, action: "View" },
  COMPLETED: { label: "Completed", tone: "success", step: 4, action: "View" },
};

export const getJobStatusMeta = (status) =>
  JOB_STATUS_META[status] || {
    label: (status || "").replace(/_/g, " "),
    tone: "neutral",
    step: 0,
    action: "Open",
  };

export const isProcurementStage = (status) =>
  status === "IN_PROCUREMENT" || status === "QUOTATION_EVALUATED";

const OFFICE_LABELS = {
  VICE_CHANCELLOR: "Vice Chancellor",
  REGISTRAR: "Registrar",
  BURSAR: "Bursar",
  DIRECTOR_ICT_KULIYAPITIYA: "Director ICT (Kuliyapitiya)",
  DIRECTOR_ICT_MAKANDURA: "Director ICT (Makandura)",
};

const itemUnit = (item) => {
  if (item?.department) return item.department;
  const role = item?.requester_role;
  if (role && OFFICE_LABELS[role]) return OFFICE_LABELS[role];
  if (role === "DEAN") return item.faculty ? `Dean · ${item.faculty}` : "Dean";
  return item?.faculty || "";
};

export const getJobDepartmentList = (job) =>
  [...new Set((job?.items || []).map(itemUnit).filter(Boolean))];

export const getJobDepartments = (job) => getJobDepartmentList(job).join(", ");

export const formatDisplayDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

export const toISODate = (value) => {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
};

export const todayISO = () => toISODate(new Date());

export const dayValue = (value) => {
  if (!value) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

export const getQuotationResponse = (received, submissionDate, deadline) => {
  const deadlineDay = dayValue(deadline);
  if (received) {
    if (deadlineDay && submissionDate && dayValue(submissionDate) > deadlineDay) {
      return { key: "late", label: "Received (Late)", tone: "warning" };
    }
    return { key: "received", label: "Received", tone: "success" };
  }
  if (deadlineDay && dayValue(new Date()) > deadlineDay) {
    return { key: "no-response", label: "Not Received", tone: "danger" };
  }
  return { key: "awaiting", label: "Awaiting", tone: "info" };
};

export const NO_DEPARTMENT = "No Department";

export const departmentLabel = (job) => getJobDepartments(job) || NO_DEPARTMENT;
