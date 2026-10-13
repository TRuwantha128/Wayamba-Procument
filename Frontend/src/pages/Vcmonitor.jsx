import { useState, useEffect, useMemo } from "react";
import { Eye, X, ChevronRight, Search as SearchIcon } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../api/client";
import "./Vcmonitor.css";
import UrgentBadge from "../components/UrgentBadge";
import { urgentRowClass, urgentStatusLabel, isUrgentRequest } from "../utils/urgency";
import { getMonitorScope } from "../utils/permissions";

const NO_FACULTY = "NO_FACULTY";

const getSmartStatus = (req, roleLabels) => {
  const { status, approval_stages } = req;
  const activeStage   = (approval_stages || []).find((a) => a.is_active && a.decision === "PENDING");
  const rejectedStage = (approval_stages || []).find((a) => a.decision === "REJECTED");
  const clarStage     = (approval_stages || []).find((a) => a.decision === "CLARIFICATION_REQUESTED");
  const urgentLabel   = urgentStatusLabel(req);
  if (urgentLabel) return { label: urgentLabel, cls: status === "APPROVED" ? "vc-tag-purple" : "vc-tag-orange" };

  switch (status) {
    case "SUBMITTED":                   return { label: "Submitted",                                                      cls: "vc-tag-blue"   };
    case "SPEC_REVIEW_PENDING":         return { label: "Pending Specification Review",                                   cls: "vc-tag-orange" };
    case "SPEC_REWORK_REQUESTED":       return { label: "Rework Requested",                                               cls: "vc-tag-orange" };
    case "SPEC_RETURNED_TO_REQUESTER":  return { label: "Action Required",                                                cls: "vc-tag-purple" };
    case "SPEC_CONFIRMED_BY_REQUESTER": return { label: "Spec Confirmed",                                                 cls: "vc-tag-blue"   };
    case "APPROVAL_PENDING":            return { label: activeStage ? `Awaiting ${roleLabels[activeStage.approver_role] || activeStage.approver_role}` : "Awaiting Approval", cls: "vc-tag-orange" };
    case "CLARIFICATION_REQUESTED":     return { label: clarStage   ? `Clarification — ${roleLabels[clarStage.approver_role]   || clarStage.approver_role}`   : "Clarification Needed", cls: "vc-tag-amber"  };
    case "REJECTED":                    return { label: rejectedStage ? `Rejected by ${roleLabels[rejectedStage.approver_role] || rejectedStage.approver_role}` : "Rejected",  cls: "vc-tag-red"    };
    case "APPROVED":                    return { label: "Approved — With Supply Branch",                                  cls: "vc-tag-green"  };
    case "PROCUREMENT_STARTED":         return { label: "In Procurement",                                                 cls: "vc-tag-blue"   };
    case "CLERK_ASSIGNED":              return { label: "Clerk Assigned",                                                 cls: "vc-tag-blue"   };
    case "CATEGORY_SELECTED":           return { label: "Category Selected",                                              cls: "vc-tag-blue"   };
    case "COMPLETED":                   return { label: "Completed",                                                      cls: "vc-tag-green"  };
    default:                            return { label: status || "—",                                                    cls: "vc-tag-blue"   };
  }
};

const daysBetween = (from, to) => {
  if (!from) return null;
  const end  = to ? new Date(to) : new Date();
  const diff = (end - new Date(from)) / 86400000;
  return Math.max(0, Math.floor(diff));
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : null;

const DaysBadge = ({ days, active }) => {
  if (days === null || days === undefined) return <span className="vc-days-na">—</span>;
  const cls = active ? "vc-days-active" : days > 14 ? "vc-days-red" : days > 7 ? "vc-days-orange" : "vc-days-green";
  return <span className={`vc-days-badge ${cls}`}>{days}d{active ? " ⏳" : ""}</span>;
};

const buildStages = (req, roleLabels) => {
  const stages = [];
  const status = req.status;

  const AFTER_SPEC = ["APPROVAL_PENDING","CLARIFICATION_REQUESTED","REJECTED","APPROVED",
    "PROCUREMENT_STARTED","CLERK_ASSIGNED","CATEGORY_SELECTED","COMPLETED","URGENT_SUBMITTED","URGENT_PO_GENERATED"];
  const AFTER_APPROVAL = ["APPROVED","PROCUREMENT_STARTED","CLERK_ASSIGNED","CATEGORY_SELECTED","COMPLETED","URGENT_SUBMITTED","URGENT_PO_GENERATED"];

  stages.push({
    key:      "submitted",
    label:    "Submitted",
    sublabel: fmtDate(req.created_at) || "—",
    duration: null,
    done:     true,
    active:   false,
  });

  const specPending = ["SPEC_REVIEW_PENDING","SPEC_REWORK_REQUESTED","SPEC_RETURNED_TO_REQUESTER","SPEC_CONFIRMED_BY_REQUESTER"].includes(status);

  // A custom route whose first step is an approver has no specification
  // stage at all, so don't invent one from the status alone — the journey
  // should mirror the route the admin actually configured.
  const hadSpecReview = !!(
    req.specification_checker_role ||
    req.specification_checker_name ||
    req.spec_review_started_at
  );
  const hasSpecStage = (specPending || AFTER_SPEC.includes(status)) && hadSpecReview;

  if (hasSpecStage) {
    const specStart = req.spec_review_started_at || req.created_at;
    const specEnd   = req.spec_review_completed_at;
    const specActive = specPending;
    const dur = daysBetween(specStart, specEnd || (specActive ? null : specStart));

    const checkerLabel = roleLabels[req.specification_checker_role] || req.specification_checker_role || "Specification Review";

    // A stage counts as done if the process has clearly moved past it — i.e. a
    // later stage (approval, job/supply branch) already exists — regardless of
    // whether a specification_reviews row was ever written for this checker
    // type. This works for any admin-configured route.
    const movedPastSpec = (req.approval_stages || []).length > 0 || !!(req.job && req.job.id);
    const specStageDone = !specActive && (!!specEnd || movedPastSpec);

    stages.push({
      key:      "spec",
      label:    checkerLabel,
      sublabel: specEnd
        ? `Completed · ${fmtDate(specEnd)}`
        : specActive
        ? `In progress${req.specification_checker_name ? " · " + req.specification_checker_name : ""}`
        : "Passed to approval",
      duration: specActive ? daysBetween(specStart, null) : dur,
      done:     specStageDone,
      active:   specActive,
    });
  }

  const approvalStages = (req.approval_stages || [])
    .filter((a) => a.approval_order > 0)
    .sort((a, b) => a.approval_order - b.approval_order);

  for (const a of approvalStages) {
    const isActive  = a.is_active && a.decision === "PENDING";
    const isDone    = a.decision === "APPROVED";
    const isRej     = a.decision === "REJECTED";
    const isClar    = a.decision === "CLARIFICATION_REQUESTED";
    const duration  = a.decided_at
      ? daysBetween(a.created_at, a.decided_at)
      : isActive
      ? daysBetween(a.created_at, null)
      : null;

    stages.push({
      key:      `approval-${a.approver_role}`,
      label:    roleLabels[a.approver_role] || a.approver_role,
      sublabel: isDone  ? `Approved · ${fmtDate(a.decided_at)}`
              : isRej   ? `Rejected · ${fmtDate(a.decided_at)}`
              : isClar  ? `Clarification · ${fmtDate(a.decided_at)}`
              : isActive ? `Waiting since ${fmtDate(a.created_at)}`
              : "Pending",
      duration,
      done:         isDone,
      active:       isActive,
      rejected:     isRej,
      clarification:isClar,
      comments:     a.comments,
    });
  }

  const job = req.job;
  const hasJob = job && job.id;
  if (isUrgentRequest(req) && AFTER_APPROVAL.includes(status) && !hasJob) {
    const done = status === "COMPLETED";
    stages.push({
      key:      "urgent",
      label:    "Urgent Purchase",
      sublabel: done ? "Completed" : urgentStatusLabel(req) || "In progress",
      duration: null,
      done,
      active:   !done,
    });
  } else if (AFTER_APPROVAL.includes(status) || hasJob) {
    const supplyDone = hasJob;
    stages.push({
      key:      "supply",
      label:    "Supply Branch",
      sublabel: hasJob
        ? `Job ${job.job_number} created · ${fmtDate(job.created_at)}`
        : status === "APPROVED"
        ? "Waiting for job creation"
        : "Pending",
      duration: hasJob ? daysBetween(job.created_at, null) : null,
      done:     supplyDone,
      active:   status === "APPROVED" && !hasJob,
    });
  }

  if (hasJob && job.assigned_clerk_id) {
    stages.push({
      key:      "clerk",
      label:    "Procurement Started",
      sublabel: "Clerk assigned · processing procurement",
      duration: null,
      done:     true,
      active:   false,
    });
  }

  const quo = req.quotation_stage;
  if (hasJob && quo?.quotation_called) {
    stages.push({
      key:      "quotation",
      label:    "Quotation Called",
      sublabel: `${quo.quotes_received}/${quo.suppliers_invited} suppliers quoted`,
      duration: null,
      done:     quo.quotes_received > 0,
      active:   quo.quotes_received === 0,
    });
  }

  if (hasJob && quo?.price_schedule_ready) {
    stages.push({
      key:      "price_schedule",
      label:    "Price Schedule Ready",
      sublabel: quo.winner_selected ? "Winner selected" : "Awaiting winner selection",
      duration: null,
      done:     quo.winner_selected,
      active:   !quo.winner_selected,
    });
  }

  const tec = req.tec_stage;
  if (tec?.status) {
    const tecActive = tec.status === "PENDING";
    const tecDone   = tec.status === "APPROVED";
    const tecRej    = tec.status === "REJECTED";
    stages.push({
      key:      "tec",
      label:    "TEC Report",
      sublabel: tecDone   ? `Approved · ${fmtDate(tec.decided_at)}`
              : tecRej    ? `Rejected · ${fmtDate(tec.decided_at)}`
              : tecActive ? `Sent · ${fmtDate(tec.sent_at)}`
              : "Pending",
      duration: tec.sent_at ? daysBetween(tec.sent_at, tec.decided_at || (tecActive ? null : tec.sent_at)) : null,
      done:     tecDone,
      active:   tecActive,
      rejected: tecRej,
    });
  }

  const committee = req.committee_stage;
  if (committee?.committee_type) {
    const cDone = committee.decision === "APPROVED";
    const cRej  = committee.decision === "REJECTED";
    const cActive = committee.status === "PENDING";
    const label = committee.committee_type === "MINOR_COMMITTEE" ? "Minor Committee" : "Major Committee";
    stages.push({
      key:      "committee",
      label,
      sublabel: cDone   ? `Approved · ${fmtDate(committee.decided_at)}`
              : cRej    ? `Rejected · ${fmtDate(committee.decided_at)}`
              : "Pending review",
      duration: null,
      done:     cDone,
      active:   cActive,
      rejected: cRej,
    });
  }

  const po = req.po_stage;
  if (po?.po_count > 0) {
    stages.push({
      key:      "po",
      label:    "Purchase Order",
      sublabel: `${po.po_accepted_count}/${po.po_count} PO(s) accepted by supplier`,
      duration: null,
      done:     po.po_accepted_count === po.po_count,
      active:   po.po_accepted_count < po.po_count,
    });
  }

  const delivery = req.delivery_stage;
  if (delivery?.delivery_count > 0) {
    const allDelivered = delivery.delivery_accepted_count === delivery.delivery_count;
    stages.push({
      key:      "delivery",
      label:    "Delivery",
      sublabel: `${delivery.delivery_accepted_count}/${delivery.delivery_count} delivered & accepted`,
      duration: null,
      done:     allDelivered,
      active:   !allDelivered,
    });
  }

  if (status === "COMPLETED") {
    stages.push({
      key:      "completed",
      label:    "Completed",
      sublabel: fmtDate(req.updated_at) || "—",
      duration: null,
      done:     true,
      active:   false,
    });
  }

  return stages;
};

const StageTimeline = ({ req, roleLabels }) => {
  const stages = buildStages(req, roleLabels);
  return (
    <div className="vc-timeline">
      {stages.map((s, idx) => (
        <div
          key={s.key}
          className={`vc-tl-step ${
            s.done          ? "vc-tl-done"          :
            s.active        ? "vc-tl-active"        :
            s.rejected      ? "vc-tl-rejected"      :
            s.clarification ? "vc-tl-clarification" :
                              "vc-tl-pending"
          }`}
        >
          <div className="vc-tl-left">
            <div className="vc-tl-dot" />
            {idx < stages.length - 1 && <div className="vc-tl-line" />}
          </div>
          <div className="vc-tl-body">
            <div className="vc-tl-top">
              <span className="vc-tl-label">{s.label}</span>
              {s.duration !== null && s.duration !== undefined && (
                <DaysBadge days={s.duration} active={s.active} />
              )}
            </div>
            <div className="vc-tl-sub">{s.sublabel}</div>
            {s.comments && (
              <div className="vc-tl-comment">"{s.comments}"</div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

const RequestRow = ({ req, roleLabels, onOpen, isSelected }) => {
  const { label, cls } = getSmartStatus(req, roleLabels);
  const totalCost = (req.items || []).reduce(
    (sum, i) => sum + parseFloat(i.estimated_cost || 0), 0
  ) || parseFloat(req.estimated_cost || 0);
  const waitDays = Math.floor(req.waiting_days || 0);
  const waitCls  = waitDays > 14 ? "vc-days-red" : waitDays > 7 ? "vc-days-orange" : "vc-days-green";

  return (
    <tr
      className={urgentRowClass(req, `vcm-row-select ${isSelected ? "is-selected" : ""}`)}
      onClick={(e) => {
        if (e.target.closest("a")) return;
        onOpen(req);
      }}
    >
      <td className="vc-id">
        {req.request_id || `#${req.id}`}
        <UrgentBadge request={req} />
      </td>
      <td>
        <div className="vc-name">{req.requester_name || "—"}</div>
        <div className="vc-sub">{roleLabels[req.requester_role] || req.requester_role || ""}</div>
      </td>
      <td>
        <div>{req.faculty || "—"}</div>
        <div className="vc-sub">{req.department || "No Department"}</div>
      </td>
      <td className="vc-items-cell">
        {(req.items || []).length > 0
          ? req.items.slice(0, 2).map((i, idx) => (
              <div key={idx} className="vc-item-line">• {i.item_name}</div>
            ))
          : <span className="vc-sub">—</span>}
        {(req.items || []).length > 2 && (
          <div className="vc-sub">+{req.items.length - 2} more</div>
        )}
      </td>
      <td><span className={`vc-tag ${cls}`}>{label}</span></td>
      <td><span className={`vc-days-badge ${waitCls}`}>{waitDays}d</span></td>
      <td className="vc-cost">Rs.&nbsp;{totalCost.toFixed(2)}</td>
      <td>
        <div className="vc-actions">
          <Link to={`/request/${req.id}`} className="vc-view-btn" title="Open full request">
            <Eye size={15} />
          </Link>
          <ChevronRight size={16} className="vc-chevron" />
        </div>
      </td>
    </tr>
  );
};

/* Journey opens in a panel beside the table instead of pushing every row
   below it down. With a hundred-plus requests an inline expansion made the
   list impossible to scan — positions shifted on every open and close. */
const JourneyDrawer = ({ req, roleLabels, onClose }) => {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!req) return null;

  const { label, cls } = getSmartStatus(req, roleLabels);
  const totalCost = (req.items || []).reduce(
    (sum, i) => sum + parseFloat(i.estimated_cost || 0), 0
  ) || parseFloat(req.estimated_cost || 0);
  const waitDays = Math.floor(req.waiting_days || 0);

  return (
    <>
      <div className="vcm-drawer-scrim" onClick={onClose} />
      <aside className="vcm-drawer" role="dialog" aria-label="Request journey">
        <header className="vcm-drawer-head">
          <div>
            <div className="vcm-drawer-id">
              {req.request_id || `#${req.id}`}
              <UrgentBadge request={req} onDark />
            </div>
            <div className="vcm-drawer-sub">{req.requester_name || "—"}</div>
          </div>
          <button className="vcm-drawer-close" onClick={onClose} aria-label="Close journey">
            <X size={17} />
          </button>
        </header>

        <div className="vcm-drawer-body">
          <div className="vcm-dstats">
            <div className="vcm-dstat">
              <span className="vcm-dstat-k">Status</span>
              <span className={`vc-tag ${cls}`}>{label}</span>
            </div>
            <div className="vcm-dstat">
              <span className="vcm-dstat-k">Waiting</span>
              <span className="vcm-dstat-v">{waitDays} days</span>
            </div>
            <div className="vcm-dstat">
              <span className="vcm-dstat-k">Faculty</span>
              <span className="vcm-dstat-v">{req.faculty || "—"}{req.department ? ` · ${req.department}` : ""}</span>
            </div>
            <div className="vcm-dstat">
              <span className="vcm-dstat-k">Est. Cost</span>
              <span className="vcm-dstat-v">Rs. {totalCost.toFixed(2)}</span>
            </div>
          </div>

          {(req.items || []).length > 0 && (
            <div className="vcm-drawer-section">
              <div className="vcm-drawer-section-title">Items ({req.items.length})</div>
              <ul className="vcm-drawer-items">
                {req.items.map((i, idx) => (
                  <li key={idx}>
                    <span>{i.item_name}</span>
                    <span className="vc-sub">×{i.quantity}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="vcm-drawer-section">
            <div className="vcm-drawer-section-title">Request Journey</div>
            <StageTimeline req={req} roleLabels={roleLabels} />
          </div>
        </div>

        <footer className="vcm-drawer-foot">
          <Link to={`/request/${req.id}`} className="vcm-drawer-open">
            Open full request
          </Link>
        </footer>
      </aside>
    </>
  );
};

export default function VCMonitor({ user }) {
  const [allRequests, setAllRequests]   = useState([]);
  const [roleLabels, setRoleLabels]     = useState({});
  const [facultiesList, setFacultiesList] = useState([]); // [{code, name, departments}]
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState("");
  const scope = getMonitorScope(user); // 'ALL' | 'FACULTY' | 'MINE'
  const [faculty, setFaculty]           = useState("ALL");
  const [department, setDepartment]     = useState("ALL");
  const [mineOnly, setMineOnly]         = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch]             = useState("");
  const [selected, setSelected]         = useState(null);
  const [monitorScope, setMonitorScope] = useState({ facultyName: null, departments: [] });

  useEffect(() => {
    api.get("/auth/my-permissions")
      .then((res) => setMonitorScope(res.data.monitorScope || { facultyName: null, departments: [] }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api.get("/requests/vc/all")
      .then((res) => {
        const data = res.data.requests || res.data.data || res.data || [];
        setAllRequests(Array.isArray(data) ? data : []);
        setRoleLabels(res.data.roleLabels || {});
        setFacultiesList(Array.isArray(res.data.facultiesList) ? res.data.facultiesList : []);
      })
      .catch((e) => setError(e.response?.data?.message || "Failed to load requests."))
      .finally(() => setLoading(false));
  }, []);

  // Faculty options: prefer the live faculties-table list from the backend
  // (so every faculty shows even with zero requests so far). Fall back to
  // whatever faculty codes actually appear in the loaded requests if the
  // backend didn't send a list (e.g. MINE-only scope). Always add a
  // "No Faculty / Other" bucket if any request has no faculty at all — this
  // covers any future role that isn't tied to a faculty.
  const facultyOptions = useMemo(() => {
    const opts = [{ code: "ALL", name: "All Faculties" }];
    if (facultiesList.length > 0) {
      facultiesList.forEach((f) => opts.push({ code: f.code, name: f.name }));
    } else {
      const set = new Set(allRequests.map((r) => r.faculty).filter(Boolean));
      Array.from(set).sort().forEach((code) => opts.push({ code, name: code }));
    }
    const hasNoFaculty = allRequests.some((r) => !r.faculty);
    if (hasNoFaculty) opts.push({ code: NO_FACULTY, name: "No Faculty / Other" });
    return opts;
  }, [facultiesList, allRequests]);

  // Department options: for a specific faculty, show all departments that
  // faculty actually has (from the faculties table) — not just ones with
  // existing requests. For "No Faculty", derive from whatever departments
  // those requests happen to use.
  const departments = useMemo(() => {
  if (faculty === NO_FACULTY) {
    const set = new Set(
      allRequests.filter((r) => !r.faculty).map((r) => r.department).filter(Boolean)
    );
    return ["ALL", ...Array.from(set).sort()];
  }
  if (faculty !== "ALL") {
    const match = facultiesList.find((f) => f.code === faculty);
    if (match && match.departments.length > 0) {
      return ["ALL", ...match.departments];
    }
  }
  if (faculty === "ALL" && facultiesList.length > 0) {
    const set = new Set();
    facultiesList.forEach((f) => f.departments.forEach((d) => set.add(d)));
    return ["ALL", ...Array.from(set).sort()];
  }
  if (scope === "FACULTY" && monitorScope.departments?.length > 0) {
    return ["ALL", ...monitorScope.departments];
  }
  const set = new Set(allRequests.map((r) => r.department).filter(Boolean));
  return ["ALL", ...Array.from(set).sort()];
}, [allRequests, facultiesList, faculty, monitorScope, scope]);

  const STATUS_GROUP_MAP = {
  COMPLETED: "COMPLETED",
  REJECTED:  "REJECTED",
};
const getStatusGroup = (status) => STATUS_GROUP_MAP[status] || "IN_PROGRESS";

const statusGroupLabels = {
  ALL:         "All Statuses",
  IN_PROGRESS: "In Progress",
  COMPLETED:   "Completed",
  REJECTED:    "Rejected",
};

  // Everything except the status filter. The stat cards count from this so
  // their numbers stay stable while you switch between them — otherwise
  // clicking "Completed" would set In Progress to 0 and the cards would
  // describe the filter rather than the workload.
  const scoped = useMemo(() => {
    return allRequests.filter((r) => {
      const matchFaculty =
        faculty === "ALL" ||
        (faculty === NO_FACULTY ? !r.faculty : r.faculty === faculty);
      const matchDept = department === "ALL" || r.department === department;
      const matchMine = !mineOnly || r.requester_id === user?.id;
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        (r.request_id || "").toLowerCase().includes(q) ||
        (r.requester_name || "").toLowerCase().includes(q) ||
        (r.department || "").toLowerCase().includes(q) ||
        (r.items || []).some((i) => (i.item_name || "").toLowerCase().includes(q));
      return matchFaculty && matchDept && matchMine && matchSearch;
    });
  }, [allRequests, faculty, department, mineOnly, search, user]);

  const filtered = useMemo(() => {
    if (statusFilter === "ALL") return scoped;
    return scoped.filter((r) => getStatusGroup(r.status) === statusFilter);
  }, [scoped, statusFilter]);

  const TERMINAL_STATUSES = ["COMPLETED"];
  const REJECTED_STATUSES = ["REJECTED"];

  const stats = useMemo(() => {
    const src = scoped; // status filter excluded on purpose — see above
    return {
      total:     src.length,
      pending:   src.filter((r) => !TERMINAL_STATUSES.includes(r.status) && !REJECTED_STATUSES.includes(r.status)).length,
      completed: src.filter((r) => TERMINAL_STATUSES.includes(r.status)).length,
      rejected:  src.filter((r) => REJECTED_STATUSES.includes(r.status)).length,
      stale:     src.filter((r) => !TERMINAL_STATUSES.includes(r.status) && Math.floor(r.waiting_days || 0) > 14).length,
    };
  }, [scoped]);

  return (
    <div className="vcm-root">
      <div className="vcm-filters">
        <div className="vcm-filter-group">
          <label>Faculty</label>
          {scope === "ALL" ? (
            <select value={faculty} onChange={(e) => { setFaculty(e.target.value); setDepartment("ALL"); }}>
              {facultyOptions.map((f) => (
                <option key={f.code} value={f.code}>{f.name}</option>
              ))}
            </select>
          ) : (
            <div className="vcm-locked-filter">{monitorScope.facultyName || "—"}</div>
          )}
        </div>
        <div className="vcm-filter-group">
          <label>Department</label>
          <select value={department} onChange={(e) => setDepartment(e.target.value)}>
            {departments.map((d) => (
              <option key={d} value={d}>{d === "ALL" ? "All Departments" : d}</option>
            ))}
            
          </select>
        </div>
               <div className="vcm-filter-group">
          <label>Requests</label>
          <select
            value={mineOnly ? "MINE" : "ALL"}
            onChange={(e) => setMineOnly(e.target.value === "MINE")}
          >
            <option value="ALL">All Requests</option>
            <option value="MINE">My Requests Only</option>
          </select>
        </div>
        <div className="vcm-filter-group">
          <label>Status</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
  {["ALL", "IN_PROGRESS", "COMPLETED", "REJECTED"].map((s) => (
    <option key={s} value={s}>{statusGroupLabels[s]}</option>
  ))}
</select>
        </div>
        <div className="vcm-filter-group vcm-search-wrap">
          <label>Search</label>
          <div className="vcm-search-field">
            <SearchIcon size={15} className="vcm-search-icon" />
            <input
              placeholder="Request ID, requester, item..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Doubles as the status filter: clicking a card is faster than
          finding the same option in the dropdown, and it makes the active
          filter visible at a glance. */}
      <div className="vcm-stats">
        {[
          { key: "ALL",         num: stats.total,     label: "Total Requests", tone: "" },
          { key: "IN_PROGRESS", num: stats.pending,   label: "In Progress",    tone: "vcm-orange" },
          { key: "COMPLETED",   num: stats.completed, label: "Completed",      tone: "vcm-green" },
        ].map((c) => (
          <button
            key={c.key}
            type="button"
            className={`vcm-stat ${statusFilter === c.key ? "is-active" : ""}`}
            onClick={() => setStatusFilter(c.key)}
          >
            <span className={`vcm-stat-num ${c.tone}`}>{c.num}</span>
            <span className="vcm-stat-label">{c.label}</span>
          </button>
        ))}
        <div className="vcm-stat vcm-stat-static">
          <span className="vcm-stat-num vcm-red">{stats.stale}</span>
          <span className="vcm-stat-label">Waiting &gt;14 Days</span>
        </div>
      </div>

      {error && <div className="vcm-error">{error}</div>}

      {loading ? (
        <div className="vcm-empty">Loading...</div>
      ) : filtered.length === 0 ? (
        <div className="vcm-empty">No requests found.</div>
      ) : (
        <div className="vcm-table-wrap">
          <div className="vcm-table-header">
            <span className="vcm-table-count">{filtered.length} request{filtered.length !== 1 ? "s" : ""}</span>
            <span className="vcm-table-hint">Select a request to see its stage-by-stage journey</span>
          </div>
          <table className="vcm-table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Requester</th>
                <th>Faculty / Dept</th>
                <th>Items</th>
                <th>Status</th>
                <th>Total Wait</th>
                <th>Est. Cost</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <RequestRow
                  key={r.id}
                  req={r}
                  roleLabels={roleLabels}
                  onOpen={setSelected}
                  isSelected={selected?.id === r.id}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <JourneyDrawer
          req={selected}
          roleLabels={roleLabels}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}