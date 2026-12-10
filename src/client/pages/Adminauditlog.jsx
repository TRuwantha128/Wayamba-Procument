import { useState, useEffect, useMemo, useRef } from "react";
import {
  Search, RefreshCw, Download, X, ChevronDown, Shield, Activity,
  LogIn, Plus, Trash2, Pencil, CheckCircle2, XCircle, Database, FileText, Settings2, Inbox,
} from "lucide-react";
import { adminEndpoints } from "../api/adminEndpoints";
import { humanize, relativeTime, toISODate, downloadCsv, printReport } from "../utils/adminFormat";
import ExportMenu from "../components/ExportMenu";
import "./Adminrequests.css";
import "./Adminauditlog.css";

const PAGE = 50;

const SOURCES = [
  { key: "admin",    label: "Admin actions",    icon: Shield,   hint: "Changes made in this control panel" },
  { key: "activity", label: "Request activity", icon: Activity, hint: "Submissions, spec reviews and approval decisions" },
];

const RANGES = [
  { key: "all",    label: "All time" },
  { key: "today",  label: "Today",   days: 0 },
  { key: "7",      label: "7 days",  days: 6 },
  { key: "30",     label: "30 days", days: 29 },
  { key: "custom", label: "Custom" },
];

const kindOf = (action = "") => {
  const a = action.toUpperCase();
  if (a.includes("LOGIN") || a.includes("LOGOUT")) return { tone: "slate", Icon: LogIn };
  if (a.includes("BACKUP") || a.includes("RESTORE")) return { tone: "violet", Icon: Database };
  if (/(REJECT|DELETE|DEACTIVATE|CANCEL|REMOVE)/.test(a)) return { tone: "red", Icon: a.includes("DELETE") || a.includes("REMOVE") ? Trash2 : XCircle };
  if (/(APPROVE|ACTIVATE|CONFIRM)/.test(a)) return { tone: "green", Icon: CheckCircle2 };
  if (/(CREATE|ADD|SUBMIT|SEED)/.test(a)) return { tone: "blue", Icon: a.includes("SUBMIT") ? FileText : Plus };
  if (/(REWORK|RETURN|CLARIFICATION)/.test(a)) return { tone: "amber", Icon: Pencil };
  if (/(UPDATE|SAVE|CHANGE|SET|TOGGLE|EDIT)/.test(a)) return { tone: "amber", Icon: a.includes("SETTING") ? Settings2 : Pencil };
  return { tone: "slate", Icon: FileText };
};

const targetLabel = (l) => {
  if (l.target_ref) return l.target_ref;
  if (!l.target_type) return null;
  return `${humanize(l.target_type)}${l.target_id ? ` #${l.target_id}` : ""}`;
};

const detailValue = (v) => {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") return Array.isArray(v) && v.every((x) => typeof x !== "object") ? v.join(", ") : JSON.stringify(v);
  return String(v);
};

const dayLabel = (date) => {
  const d = new Date(date);
  const today = new Date();
  const yest = new Date(); yest.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yest.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

export default function AdminAuditLog() {
  const [source,  setSource]  = useState("admin");
  const [search,  setSearch]  = useState("");
  const [query,   setQuery]   = useState("");
  const [action,  setAction]  = useState("");
  const [actor,   setActor]   = useState("");
  const [range,   setRange]   = useState("all");
  const [from,    setFrom]    = useState("");
  const [to,      setTo]      = useState("");
  const [log,     setLog]     = useState([]);
  const [total,   setTotal]   = useState(0);
  const [facets,  setFacets]  = useState({ actions: [], actors: [] });
  const [loading, setLoading] = useState(false);
  const [more,    setMore]    = useState(false);
  const [error,   setError]   = useState("");
  const [open,    setOpen]    = useState(null);
  const [exporting, setExporting] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const dates = useMemo(() => {
    const r = RANGES.find((x) => x.key === range);
    if (range === "custom") return { from, to };
    if (r?.days === undefined) return {};
    const start = new Date(); start.setDate(start.getDate() - r.days);
    return { from: toISODate(start), to: toISODate(new Date()) };
  }, [range, from, to]);

  const params = useMemo(
    () => ({ source, search: query, action, actor, from: dates.from, to: dates.to }),
    [source, query, action, actor, dates]
  );

  useEffect(() => { load(0); }, [params]);

  const load = async (offset) => {
    const id = ++reqId.current;
    offset ? setMore(true) : setLoading(true);
    setError("");
    try {
      const r = await adminEndpoints.getAuditLog({ ...params, limit: PAGE, offset });
      if (id !== reqId.current) return;
      setLog((prev) => (offset ? [...prev, ...r.data.log] : r.data.log || []));
      setTotal(r.data.total || 0);
      setFacets({ actions: r.data.actions || [], actors: r.data.actors || [] });
    } catch (e) {
      if (id === reqId.current) setError(e.response?.data?.message || "Could not load the audit log");
    } finally {
      if (id === reqId.current) { setLoading(false); setMore(false); }
    }
  };

  const switchSource = (key) => {
    if (key === source) return;
    setAction(""); setActor(""); setOpen(null); setLog([]);
    setSource(key);
  };

  const clearFilters = () => {
    setSearch(""); setQuery(""); setAction(""); setActor(""); setRange("all"); setFrom(""); setTo("");
  };
  const filtersOn = query || action || actor || range !== "all";

  const groups = useMemo(() => {
    const out = [];
    log.forEach((l) => {
      const key = new Date(l.created_at).toDateString();
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(l);
      else out.push({ key, label: dayLabel(l.created_at), items: [l] });
    });
    return out;
  }, [log]);

  const exportData = async (kind) => {
    const win = kind === "print" ? window.open("", "_blank") : null;
    setExporting(true);
    try {
      const r = await adminEndpoints.getAuditLog({ ...params, limit: 5000, offset: 0 });
      const headers = ["When", "User", "Email", "Action", "Target", "Details"];
      const rows = (r.data.log || []).map((l) => [
        new Date(l.created_at).toLocaleString(), l.actor_name, l.actor_email, humanize(l.action), targetLabel(l) || "",
        l.details ? Object.entries(l.details).filter(([, v]) => v !== null && v !== "").map(([k, v]) => `${humanize(k)}: ${detailValue(v)}`).join("; ") : "",
      ]);
      if (kind === "excel") {
        downloadCsv(`audit-${source}-${toISODate(new Date())}.csv`, headers, rows);
      } else {
        printReport(
          `Audit log: ${SOURCES.find((x) => x.key === source).label}`,
          `${rows.length} events, ${RANGES.find((x) => x.key === range)?.label.toLowerCase()}. Generated ${new Date().toLocaleString()}.`,
          headers.filter((_, i) => i !== 2),
          rows.map((row) => row.filter((_, i) => i !== 2)),
          win
        );
      }
    } catch {
      win?.close();
    } finally {
      setExporting(false);
    }
  };
  const current = SOURCES.find((s) => s.key === source);

  return (
    <div className="al">
      <div className="al-head">
        <div>
          <p className="ar-sub">{current.hint}</p>
        </div>
        <div className="ar-head-actions">
          <ExportMenu count={total} onExcel={() => exportData("excel")} onPrint={() => exportData("print")} disabled={!total} busy={exporting} />
          <button className="ar-btn" onClick={() => load(0)} disabled={loading}>
            <RefreshCw size={15} className={loading ? "ar-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      <div className="al-tabs" role="tablist">
        {SOURCES.map(({ key, label, icon: Icon }) => (
          <button key={key} role="tab" aria-selected={source === key} className={source === key ? "on" : ""} onClick={() => switchSource(key)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      <div className="ar-panel">
        <div className="ar-toolbar">
          <div className="ar-search">
            <Search size={16} />
            <input
              placeholder={source === "admin" ? "Search user, action, target or details…" : "Search request no, person or comment…"}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={14} /></button>}
          </div>
          <select className="ar-select" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">All actions</option>
            {facets.actions.map((a) => <option key={a.action} value={a.action}>{humanize(a.action)} ({a.count})</option>)}
          </select>
          <select className="ar-select" value={actor} onChange={(e) => setActor(e.target.value)}>
            <option value="">Everyone</option>
            {facets.actors.map((a) => <option key={a.id} value={a.id}>{a.name || `User #${a.id}`} ({a.count})</option>)}
          </select>
        </div>

        <div className="al-range">
          <div className="al-seg">
            {RANGES.map((r) => (
              <button key={r.key} className={range === r.key ? "on" : ""} onClick={() => setRange(r.key)}>{r.label}</button>
            ))}
          </div>
          {range === "custom" && (
            <div className="al-dates">
              <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
              <span>to</span>
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
            </div>
          )}
          <span className="al-count">
            {loading ? "Loading…" : `${total.toLocaleString()} ${total === 1 ? "event" : "events"}`}
            {filtersOn && <button onClick={clearFilters}>Clear filters</button>}
          </span>
        </div>

        {error ? (
          <div className="ar-empty"><XCircle size={28} /><p>{error}</p><button className="ar-btn" onClick={() => load(0)}>Try again</button></div>
        ) : loading && !log.length ? (
          <div className="ar-skeleton">{Array.from({ length: 7 }).map((_, i) => <div key={i} />)}</div>
        ) : !log.length ? (
          <div className="ar-empty"><Inbox size={28} /><p>No events for these filters</p></div>
        ) : (
          <div className={`al-feed ${loading ? "is-dim" : ""}`}>
            {groups.map((g) => (
              <section key={g.key}>
                <h4 className="al-day">{g.label}<span>{g.items.length}</span></h4>
                <ul>
                  {g.items.map((l) => {
                    const { tone, Icon } = kindOf(l.action);
                    const target = targetLabel(l);
                    const details = l.details && typeof l.details === "object" ? Object.entries(l.details) : [];
                    const hasDetails = details.some(([, v]) => v !== null && v !== "");
                    const isOpen = open === l.key;
                    return (
                      <li key={l.key} className={`al-row ${isOpen ? "open" : ""}`}>
                        <button className="al-line" onClick={() => hasDetails && setOpen(isOpen ? null : l.key)} disabled={!hasDetails}>
                          <span className={`al-icon t-${tone}`}><Icon size={14} /></span>
                          <span className="al-main">
                            <span className="al-sentence">
                              <strong>{l.actor_name || "System"}</strong>
                              <span className={`al-action t-${tone}`}>{humanize(l.action)}</span>
                              {target && <span className="al-target">{target}</span>}
                            </span>
                            {!isOpen && hasDetails && (
                              <span className="al-peek">
                                {details.filter(([, v]) => v !== null && v !== "").slice(0, 3)
                                  .map(([k, v]) => `${humanize(k)}: ${detailValue(v)}`).join("   ")}
                              </span>
                            )}
                          </span>
                          <span className="al-time" title={new Date(l.created_at).toLocaleString()}>
                            {new Date(l.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            <small>{relativeTime(l.created_at)}</small>
                          </span>
                          {hasDetails && <ChevronDown size={16} className="al-chev" />}
                        </button>
                        {isOpen && (
                          <div className="al-details">
                            <dl>
                              {details.map(([k, v]) => (
                                <div key={k}><dt>{humanize(k)}</dt><dd>{detailValue(v)}</dd></div>
                              ))}
                              {l.actor_email && <div><dt>Email</dt><dd>{l.actor_email}</dd></div>}
                              <div><dt>Exact time</dt><dd>{new Date(l.created_at).toLocaleString()}</dd></div>
                            </dl>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {log.length < total && (
              <div className="al-more">
                <button className="ar-btn" onClick={() => load(log.length)} disabled={more}>
                  {more ? "Loading…" : `Load ${Math.min(PAGE, total - log.length)} more`}
                </button>
                <span>{log.length} of {total.toLocaleString()} shown</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
