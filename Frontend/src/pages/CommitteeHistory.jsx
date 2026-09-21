import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { History, Search, Loader2, ChevronRight, Users, Download } from "lucide-react";
import Alert from "../components/Alert";
import { getCommitteeHistory, downloadCommitteeReport } from "../api/committeeReportEndpoints";
import "./TecEvaluation.css";
import "./Committee.css";

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export const committeeStatusPill = (status) => {
  switch (status) {
    case "APPROVED": return { label: "Approved", cls: "green" };
    case "REJECTED": return { label: "Rejected", cls: "red" };
    case "CLARIFICATION_REQUESTED": return { label: "Clarification requested", cls: "amber" };
    case "RECOMMEND_AMENDMENT": return { label: "Amendment recommended", cls: "purple" };
    case "PENDING": return { label: "Pending review", cls: "blue" };
    default: return { label: String(status || "—").replace(/_/g, " "), cls: "gray" };
  }
};

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "APPROVED", label: "Approved" },
  { key: "RETURNED", label: "Returned" },
  { key: "REJECTED", label: "Rejected" },
];

export default function CommitteeHistory({ user }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [downloading, setDownloading] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await getCommitteeHistory();
        const data = res.data.data || res.data;
        setRows(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load committee history");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const committeeType = rows[0]?.committeeType
    || (String(user?.role || "").toUpperCase().includes("MAJOR") ? "MAJOR" : "MINOR");

  const handleDownload = async (e, r) => {
    e.stopPropagation();
    setDownloading(r.approvalId);
    try {
      const res = await downloadCommitteeReport(r.scheduleId);
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Committee-Report-${String(r.jobNumber).replace(/[^\w-]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      setError("Failed to download the committee report");
    } finally {
      setDownloading(null);
    }
  };

  const bucketOf = (status) => {
    if (status === "APPROVED") return "APPROVED";
    if (status === "REJECTED") return "REJECTED";
    return "RETURNED";
  };

  const visible = useMemo(
    () =>
      rows.filter(
        (r) =>
          (filter === "ALL" || bucketOf(r.status) === filter) &&
          (!search || String(r.jobNumber).toLowerCase().includes(search.toLowerCase()))
      ),
    [rows, filter, search]
  );

  const counts = useMemo(() => {
    const c = { ALL: rows.length, APPROVED: 0, RETURNED: 0, REJECTED: 0 };
    rows.forEach((r) => { c[bucketOf(r.status)] += 1; });
    return c;
  }, [rows]);

  return (
    <div className="tev-page">
      <div className="tev-hero">
        <div className="tev-hero-icon"><History size={26} /></div>
        <div className="tev-hero-main">
          <h1>Committee History</h1>
          <p>Reports the {committeeType} Procurement Committee has finished deciding</p>
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}

      <div className="tev-card">
        <div className="tev-card-head">
          <div className="tev-tabs">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" className={`tev-tab ${filter === f.key ? "active" : ""}`} onClick={() => setFilter(f.key)}>
                {f.label} <span className="tev-tab-count">{counts[f.key]}</span>
              </button>
            ))}
          </div>
          <div style={{ position: "relative", minWidth: 220 }}>
            <Search size={15} style={{ position: "absolute", left: 10, top: 10, color: "var(--s)" }} />
            <input
              className="tev-input"
              style={{ paddingLeft: 32 }}
              placeholder="Search job number…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading…</div>
        ) : visible.length === 0 ? (
          <div className="tev-empty">
            <History size={34} color="var(--s)" />
            <strong>No finished reports</strong>
            <span>A report appears here once every committee member agrees.</span>
          </div>
        ) : (
          <div className="tev-table-wrap">
            <table className="tev-table">
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Result</th>
                  <th className="tev-num">Recommended total</th>
                  <th>Your decision</th>
                  <th>Panel</th>
                  <th>Decided</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const pill = committeeStatusPill(r.status);
                  const mine = r.myDecision ? committeeStatusPill(r.myDecision) : null;
                  return (
                    <tr
                      key={r.approvalId}
                      className={`tev-hist-row hist-${pill.cls}`}
                      style={{ cursor: "pointer" }}
                      onClick={() => navigate(`/committee-approval/${r.approvalId}`)}
                    >
                      <td>
                        <strong>{r.jobNumber}</strong>
                        <div className="tev-muted">
                          {r.procurementMethod || "—"} · {r.itemCount} item{r.itemCount !== 1 ? "s" : ""}
                        </div>
                      </td>
                      <td><span className={`tev-pill ${pill.cls}`}>{pill.label}</span></td>
                      <td className="tev-num">{money(r.totalAmountJob)}</td>
                      <td>
                        {mine
                          ? <span className={`tev-pill ${mine.cls}`}>{mine.label}</span>
                          : <span className="tev-muted">—</span>}
                      </td>
                      <td>
                        <span className="tev-pill gray"><Users size={11} /> {r.memberCount} member{r.memberCount !== 1 ? "s" : ""}</span>
                      </td>
                      <td>{fmtDate(r.decidedAt)}</td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          className="tev-btn tev-btn-outline tev-btn-sm"
                          onClick={(e) => handleDownload(e, r)}
                          disabled={downloading === r.approvalId}
                        >
                          {downloading === r.approvalId ? <Loader2 size={13} className="tev-spin" /> : <Download size={13} />}
                          {r.committeeType === "MAJOR" ? "Major" : "Minor"} report
                        </button>{" "}
                        <ChevronRight size={16} color="var(--s)" style={{ verticalAlign: "middle" }} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
