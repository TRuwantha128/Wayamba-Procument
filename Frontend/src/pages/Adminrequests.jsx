import { useState, useEffect, useMemo } from "react";
import {
  Search, RefreshCw, Download, X, AlertTriangle, Clock, ChevronLeft, ChevronRight,
  CheckCircle2, XCircle, Circle, MessageSquare, Paperclip, Briefcase, Inbox,
  FolderOpen, Wallet, Zap, User, Building2, CalendarDays, CalendarClock, Package, ScrollText, ListChecks, History,
} from "lucide-react";
import ExportMenu from "../components/ExportMenu";
import { adminEndpoints } from "../api/adminEndpoints";
import UrgentBadge, { UrgentReason } from "../components/UrgentBadge";
import { isUrgentRequest, urgentStatusLabel } from "../utils/urgency";
import {
  humanize, money, daysSince, shortDate, relativeTime, downloadCsv,
  compactMoney, initials, avatarHue, printReport,
  STAGES, stageOf, stageMeta, OPEN_STAGES, STALL_DAYS,
} from "../utils/adminFormat";
import "./Adminrequests.css";

const PAGE_SIZE = 15;

const FUNDING = { MPP: "MPP", SELF_FUND: "Self fund", SPECIAL_FUND: "Special fund" };
const fundingLabel = (v) => FUNDING[v] || humanize(v);

const SORTS = {
  newest:  { label: "Newest first",      fn: (a, b) => new Date(b.created_at) - new Date(a.created_at) },
  oldest:  { label: "Oldest first",      fn: (a, b) => new Date(a.created_at) - new Date(b.created_at) },
  waiting: { label: "Longest waiting",   fn: (a, b) => (b._age ?? -1) - (a._age ?? -1) },
  value:   { label: "Highest value",     fn: (a, b) => Number(b.total_cost || 0) - Number(a.total_cost || 0) },
};

const holderOf = (r) => {
  if (r.current_approver_name || r.current_approver_role)
    return { name: r.current_approver_name || humanize(r.current_approver_role), role: humanize(r.current_approver_role) };
  switch (r._stage) {
    case "spec":        return { name: "Specification checker", role: "" };
    case "requester":   return { name: r.requester_name || "Requester", role: "Requester" };
    case "procurement": return r.clerk_name ? { name: r.clerk_name, role: "Supply clerk" } : { name: "Supply Branch", role: "" };
    case "delivery":    return { name: r.clerk_name || "Supply Branch", role: "Delivery" };
    default:            return null;
  }
};

export default function AdminRequests() {
  const [requests, setRequests] = useState([]);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState("");
  const [search,   setSearch]   = useState("");
  const [stage,    setStage]    = useState("all");
  const [flag,     setFlag]     = useState("");
  const [track,    setTrack]    = useState("all");
  const [faculty,  setFaculty]  = useState("all");
  const [sort,     setSort]     = useState("newest");
  const [page,     setPage]     = useState(1);
  const [openId,   setOpenId]   = useState(null);

  useEffect(() => { fetch_(); }, []);
  useEffect(() => { setPage(1); }, [search, stage, flag, track, faculty, sort]);

  const fetch_ = async () => {
    setLoading(true);
    setError("");
    try {
      const r = await adminEndpoints.getAllRequests();
      setRequests(r.data.requests || []);
    } catch (e) {
      setError(e.response?.data?.message || "Could not load requests");
    } finally {
      setLoading(false);
    }
  };

  const rows = useMemo(() => requests.map((r) => {
    const _stage = stageOf(r.status, r.procurement_method);
    const open = OPEN_STAGES.includes(_stage);
    const _age = open ? daysSince(r.updated_at || r.created_at) : null;
    return { ...r, _stage, _open: open, _age, _stalled: open && _age >= STALL_DAYS, _urgent: isUrgentRequest(r) };
  }), [requests]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(STAGES.map((s) => [s.key, 0]));
    rows.forEach((r) => { c[r._stage] += 1; });
    return c;
  }, [rows]);

  const openCount    = rows.filter((r) => r._open).length;
  const stalledCount = rows.filter((r) => r._stalled).length;
  const urgentCount  = rows.filter((r) => r._urgent && r._open).length;
  const openValue    = rows.filter((r) => r._open).reduce((s, r) => s + Number(r.total_cost || 0), 0);

  const faculties = useMemo(
    () => [...new Set(rows.map((r) => r.faculty).filter(Boolean))].sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => stage === "all" || r._stage === stage)
      .filter((r) => flag !== "stalled" || r._stalled)
      .filter((r) => flag !== "urgent" || (r._urgent && r._open))
      .filter((r) => track === "all" || (track === "urgent" ? r._urgent : !r._urgent))
      .filter((r) => faculty === "all" || (faculty === "none" ? !r.faculty : r.faculty === faculty))
      .filter((r) => !q || [r.request_id, `#${r.id}`, r.item_name, r.requester_name, r.department, r.faculty, r.job_number, r.status]
        .some((v) => String(v || "").toLowerCase().includes(q)))
      .sort(SORTS[sort].fn);
  }, [rows, search, stage, flag, track, faculty, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtersOn = search || stage !== "all" || flag || track !== "all" || faculty !== "all";

  const clearFilters = () => {
    setSearch(""); setStage("all"); setFlag(""); setTrack("all"); setFaculty("all");
  };

  const exportHeaders = ["Request No", "Item", "Items", "Requester", "Faculty", "Department", "Track", "Funding", "Value (LKR)", "Stage", "Status", "Currently with", "Days in stage", "Job No", "Submitted"];
  const exportRows = () => filtered.map((r) => [
    r.request_id || `#${r.id}`, r.item_name, r.item_count, r.requester_name, r.faculty, r.department,
    r._urgent ? "Urgent" : "Standard", fundingLabel(r.funding_source), Number(r.total_cost || 0),
    stageMeta(r._stage).label, r.status, holderOf(r)?.name || "", r._age ?? "", r.job_number || "",
    r.created_at ? new Date(r.created_at).toLocaleString() : "",
  ]);

  const exportCsv = () =>
    downloadCsv(`requests-${new Date().toISOString().slice(0, 10)}.csv`, exportHeaders, exportRows());

  const exportPrint = () => {
    const pick = [0, 1, 3, 4, 6, 8, 9, 11, 12, 14];
    const scope = [
      stage !== "all" && stageMeta(stage).label,
      flag === "stalled" && "Stalled only",
      flag === "urgent" && "Open urgent only",
      track !== "all" && `${humanize(track)} track`,
      faculty !== "all" && (faculty === "none" ? "No faculty" : faculty),
      search && `Search "${search}"`,
    ].filter(Boolean).join(", ");
    printReport(
      "Procurement requests",
      `${filtered.length} requests${scope ? ` (${scope})` : ""}. Generated ${new Date().toLocaleString()}.`,
      pick.map((i) => exportHeaders[i]),
      exportRows().map((r) => pick.map((i) => (i === 8 ? money(r[i]) : r[i])))
    );
  };

  return (
    <div className="ar">
      <div className="ar-hero">
        <div className="ar-hero-metrics">
          <div className="ar-metric">
            <span className="ar-metric-ic blue"><FolderOpen size={18} /></span>
            <div><strong>{openCount}</strong><small>Open requests</small></div>
          </div>
          <div className="ar-metric" title={money(openValue)}>
            <span className="ar-metric-ic teal"><Wallet size={18} /></span>
            <div><strong>{compactMoney(openValue)}</strong><small>Value in progress</small></div>
          </div>
          <div className="ar-metric">
            <span className="ar-metric-ic green"><CheckCircle2 size={18} /></span>
            <div><strong>{counts.done}</strong><small>Completed of {rows.length}</small></div>
          </div>
          <button
            className={`ar-metric act warn ${flag === "stalled" ? "on" : ""}`}
            onClick={() => setFlag(flag === "stalled" ? "" : "stalled")}
            disabled={!stalledCount}
          >
            <span className="ar-metric-ic amber"><Clock size={18} /></span>
            <div><strong>{stalledCount}</strong><small>Stuck {STALL_DAYS}+ days</small></div>
          </button>
          <button
            className={`ar-metric act urgent ${flag === "urgent" ? "on" : ""}`}
            onClick={() => setFlag(flag === "urgent" ? "" : "urgent")}
            disabled={!urgentCount}
          >
            <span className="ar-metric-ic rose"><Zap size={18} /></span>
            <div><strong>{urgentCount}</strong><small>Urgent open</small></div>
          </button>
        </div>
        <div className="ar-head-actions">
          <ExportMenu count={filtered.length} onExcel={exportCsv} onPrint={exportPrint} disabled={!filtered.length} />
          <button className="ar-btn icon" onClick={fetch_} disabled={loading} title="Refresh" aria-label="Refresh">
            <RefreshCw size={15} className={loading ? "ar-spin" : ""} />
          </button>
        </div>
      </div>

      <div className="ar-stages">
        <button className={`ar-stage-card all ${stage === "all" ? "on" : ""}`} onClick={() => setStage("all")}>
          <span className="ar-sc-num">{rows.length}</span>
          <span className="ar-sc-lbl">All requests</span>
          <span className="ar-sc-bar"><i style={{ width: "100%" }} /></span>
        </button>
        {STAGES.map((s) => (
          <button
            key={s.key}
            className={`ar-stage-card tone-${s.tone} ${stage === s.key ? "on" : ""} ${counts[s.key] ? "" : "empty"}`}
            onClick={() => setStage(stage === s.key ? "all" : s.key)}
            title={`${s.label}: ${counts[s.key]}`}
          >
            <span className="ar-sc-num">{counts[s.key]}</span>
            <span className="ar-sc-lbl">{s.label}</span>
            <span className="ar-sc-bar"><i style={{ width: `${rows.length ? (counts[s.key] / rows.length) * 100 : 0}%` }} /></span>
          </button>
        ))}
      </div>

      <div className="ar-panel">
        <div className="ar-toolbar">
          <div className="ar-search">
            <Search size={16} />
            <input
              placeholder="Search request no, item, requester, department, job no…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={14} /></button>}
          </div>
          <select className="ar-select" value={track} onChange={(e) => setTrack(e.target.value)}>
            <option value="all">All tracks</option>
            <option value="standard">Standard</option>
            <option value="urgent">Urgent</option>
          </select>
          <select className="ar-select" value={faculty} onChange={(e) => setFaculty(e.target.value)}>
            <option value="all">All faculties</option>
            {faculties.map((f) => <option key={f} value={f}>{f}</option>)}
            <option value="none">No faculty set</option>
          </select>
          <select className="ar-select" value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>

        {filtersOn && (
          <div className="ar-resultline">
            Showing {filtered.length} of {rows.length}
            <button onClick={clearFilters}>Clear filters</button>
          </div>
        )}

        {error ? (
          <div className="ar-empty"><XCircle size={28} /><p>{error}</p><button className="ar-btn" onClick={fetch_}>Try again</button></div>
        ) : loading && !rows.length ? (
          <div className="ar-skeleton">{Array.from({ length: 6 }).map((_, i) => <div key={i} />)}</div>
        ) : filtered.length === 0 ? (
          <div className="ar-empty"><Inbox size={28} /><p>No requests match these filters</p></div>
        ) : (
          <div className="ar-table-wrap">
            <table className="ar-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Requester</th>
                  <th className="num">Value</th>
                  <th>Stage</th>
                  <th>Currently with</th>
                  <th className="num">Waiting</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => {
                  const meta = stageMeta(r._stage);
                  const holder = holderOf(r);
                  return (
                    <tr
                      key={r.id}
                      className={`${r._urgent && r._open ? "is-urgent" : ""} ${openId === r.id ? "is-open" : ""}`}
                      onClick={() => setOpenId(r.id)}
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && setOpenId(r.id)}
                    >
                      <td>
                        <div className="ar-req-no">
                          {r.request_id || `#${r.id}`}
                          <UrgentBadge request={r} />
                        </div>
                        <div className="ar-req-item">
                          {r.item_name || "—"}
                          {r.item_count > 1 && <span className="ar-more">+{r.item_count - 1} more</span>}
                        </div>
                      </td>
                      <td>
                        <div className="ar-person">
                          <span className="ar-avatar" style={{ "--h": avatarHue(r.requester_name) }}>{initials(r.requester_name)}</span>
                          <div>
                            <div className="ar-strong">{r.requester_name || "—"}</div>
                            <div className="ar-muted">{[r.department, r.faculty].filter(Boolean).join(", ") || "No department"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num ar-strong">{money(r.total_cost)}</td>
                      <td>
                        <span className={`ar-stage tone-${meta.tone}`}><i />{meta.label}</span>
                        <div className="ar-muted ar-status">{urgentStatusLabel(r) || humanize(r.status)}</div>
                        {r.step_count > 0 && r._stage === "approval" && (
                          <div className="ar-steps" title={`${r.approved_count} of ${r.step_count} approvals`}>
                            {Array.from({ length: r.step_count }).map((_, i) => (
                              <span key={i} className={i < r.approved_count ? "done" : i === r.approved_count ? "now" : ""} />
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        {holder ? (
                          <>
                            <div className="ar-strong">{holder.name}</div>
                            {holder.role && <div className="ar-muted">{holder.role}</div>}
                          </>
                        ) : <span className="ar-muted">—</span>}
                      </td>
                      <td className="num">
                        {r._age === null ? (
                          <span className="ar-closed">{r._stage === "done" ? "Done" : "Closed"}<small>{shortDate(r.updated_at)}</small></span>
                        ) : (
                          <span className={`ar-age ${r._stalled ? "late" : r._age >= 3 ? "slow" : ""}`}>
                            {r._age === 0 ? "Today" : `${r._age}d`}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <div className="ar-pager">
            <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
            <div>
              <button onClick={() => setPage(page - 1)} disabled={page === 1} aria-label="Previous page"><ChevronLeft size={16} /></button>
              <span>Page {page} / {pages}</span>
              <button onClick={() => setPage(page + 1)} disabled={page === pages} aria-label="Next page"><ChevronRight size={16} /></button>
            </div>
          </div>
        )}
      </div>

      {openId && <RequestDrawer id={openId} summary={rows.find((r) => r.id === openId)} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function RequestDrawer({ id, summary, onClose }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    adminEndpoints.getRequestDetail(id)
      .then((r) => live && setData(r.data.request))
      .catch((e) => live && setError(e.response?.data?.message || "Could not load details"))
      .finally(() => live && setLoading(false));
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { live = false; window.removeEventListener("keydown", onKey); };
  }, [id]);

  const r = data || summary || {};
  const stageKey = stageOf(r.status, r.procurement_method);
  const meta = stageMeta(stageKey);
  const flow = ["spec", "approval", "procurement", "delivery", "done"];
  const flowIdx = stageKey === "requester" ? -1 : flow.indexOf(stageKey);

  const events = data ? [
    { at: data.created_at, icon: "start", title: "Submitted", who: data.requester_name },
    ...data.spec_reviews.map((s) => ({
      at: s.created_at, icon: "note", title: humanize(s.decision), who: s.checker_name, note: s.review_notes,
    })),
    ...data.approvals.filter((a) => a.decided_at).map((a) => ({
      at: a.decided_at,
      icon: a.decision === "APPROVED" ? "ok" : a.decision === "REJECTED" ? "no" : "note",
      title: `${humanize(a.decision)} by ${humanize(a.approver_role)}`,
      who: a.approver_name, note: a.comments,
    })),
    ...(data.job ? [{ at: data.job.created_at, icon: "job", title: `Job ${data.job.job_number} created`, who: data.job.clerk_name }] : []),
  ].sort((a, b) => new Date(a.at) - new Date(b.at)) : [];

  const pending = data ? data.approvals.filter((a) => !a.decided_at) : [];

  return (
    <div className="ar-drawer-bg" onClick={onClose}>
      <aside className="ar-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Request details">
        <header className="ar-dr-head">
          <div>
            <div className="ar-dr-no">{r.request_id || `#${id}`} <UrgentBadge request={r} onDark /></div>
            <h3>{r.item_name || "Request"}</h3>
            <span className={`ar-stage tone-${meta.tone}`}><i />{meta.label}</span>
            <span className="ar-dr-status">{urgentStatusLabel(r) || humanize(r.status)}</span>
          </div>
          <button className="ar-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>

        <div className="ar-flow">
          {flow.map((k, i) => (
            <div key={k} className={`ar-flow-step ${stageKey === "closed" ? "" : i < flowIdx ? "past" : i === flowIdx ? "now" : ""}`}>
              <span />{stageMeta(k).label}
            </div>
          ))}
        </div>
        {stageKey === "requester" && <p className="ar-flow-note">Waiting on the requester before it can move forward.</p>}
        {stageKey === "closed" && <p className="ar-flow-note bad">This request was closed without completing.</p>}

        {loading ? (
          <div className="ar-skeleton pad">{Array.from({ length: 5 }).map((_, i) => <div key={i} />)}</div>
        ) : error ? (
          <div className="ar-empty"><p>{error}</p></div>
        ) : (
          <div className="ar-dr-body">
            <UrgentReason request={data} />

            <div className="ar-value-card">
              <span className="ar-vc-ic"><Wallet size={20} /></span>
              <div>
                <small>Total estimated value</small>
                <strong>{money(data.items.length ? data.items.reduce((s, i) => s + Number(i.estimated_cost || 0), 0) : data.estimated_cost)}</strong>
              </div>
              <span className="ar-vc-tag">{fundingLabel(data.funding_source)} · {data.item_type === "IT" ? "IT" : "Non-IT"}</span>
            </div>

            <dl className="ar-facts">
              <div className="c-blue"><span className="ar-f-ic"><User size={15} /></span><dt>Requester</dt><dd>{data.requester_name}<small>{data.requester_email}</small></dd></div>
              <div className="c-violet"><span className="ar-f-ic"><Building2 size={15} /></span><dt>Department</dt><dd>{data.department || "—"}<small>{data.faculty || "No faculty"}</small></dd></div>
              <div className="c-teal"><span className="ar-f-ic"><CalendarDays size={15} /></span><dt>Submitted</dt><dd>{shortDate(data.created_at)}{daysSince(data.created_at) < 7 && <small>{relativeTime(data.created_at)}</small>}</dd></div>
              <div className="c-amber"><span className="ar-f-ic"><CalendarClock size={15} /></span><dt>Required by</dt><dd>{shortDate(data.required_date)}</dd></div>
              {data.job && <div className="c-green"><span className="ar-f-ic"><Briefcase size={15} /></span><dt>Job</dt><dd>{data.job.job_number}<small>{humanize(data.job.status)}</small></dd></div>}
              <div className="c-slate"><span className="ar-f-ic"><Paperclip size={15} /></span><dt>Attachments</dt><dd>{data.attachment_count} {data.attachment_count === 1 ? "file" : "files"}</dd></div>
            </dl>

            {data.items.length > 0 && (
              <section className="s-teal">
                <h4><Package size={15} />Items ({data.items.length})</h4>
                <table className="ar-items">
                  <tbody>
                    {data.items.map((i) => (
                      <tr key={i.id}>
                        <td>{i.item_name}</td>
                        <td className="num ar-muted">× {i.quantity}</td>
                        <td className="num">{money(i.estimated_cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {data.justification && (
              <section className="s-amber">
                <h4><ScrollText size={15} />Justification</h4>
                <p className="ar-quote">{data.justification}</p>
              </section>
            )}

            {pending.length > 0 && (
              <section className="s-blue">
                <h4><ListChecks size={15} />Approval chain</h4>
                <ol className="ar-chain">
                  {data.approvals.map((a) => (
                    <li key={a.id} className={a.decided_at ? a.decision.toLowerCase() : a.is_active ? "active" : ""}>
                      <span className="ar-chain-dot" />
                      <div>
                        <strong>{humanize(a.approver_role)}</strong>
                        <small>{a.approver_name}</small>
                      </div>
                      <em>{a.decided_at ? humanize(a.decision) : a.is_active ? `Waiting ${daysSince(a.created_at)}d` : "Queued"}</em>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section className="s-violet">
              <h4><History size={15} />History</h4>
              <ol className="ar-timeline">
                {events.map((ev, i) => (
                  <li key={i} className={`ev-${ev.icon}`}>
                    <span className="ar-tl-icon">
                      {ev.icon === "ok" ? <CheckCircle2 size={14} /> : ev.icon === "no" ? <XCircle size={14} />
                        : ev.icon === "note" ? <MessageSquare size={13} /> : ev.icon === "job" ? <Briefcase size={13} /> : <Circle size={10} />}
                    </span>
                    <div>
                      <div className="ar-tl-title">{ev.title}</div>
                      <div className="ar-muted">{ev.who || "—"} · {new Date(ev.at).toLocaleString()}</div>
                      {ev.note && <p className="ar-tl-note">{ev.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </aside>
    </div>
  );
}
