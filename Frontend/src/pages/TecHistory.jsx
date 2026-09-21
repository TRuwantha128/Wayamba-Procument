import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { History, Search, Loader2, FileSpreadsheet, Award, ChevronRight } from "lucide-react";
import Alert from "../components/Alert";
import { getMyTecHistory, downloadTecReport, downloadCommitteeReport } from "../api/tecBoardEndpoints";
import { tecStatusPill } from "./Tecboarddashboard";
import "./TecEvaluation.css";

const money = (v) =>
  `Rs. ${Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "APPROVED", label: "Recommended" },
  { key: "RETURNED", label: "Returned" },
  { key: "REJECTED", label: "Rejected" },
];

export default function TecHistory() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [downloading, setDownloading] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        const res = await getMyTecHistory();
        setRows(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load TEC history");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const visible = useMemo(
    () =>
      rows.filter(
        (r) =>
          (filter === "ALL" || r.status === filter || (filter === "RETURNED" && r.status === "CLARIFICATION_REQUESTED")) &&
          (!search || String(r.jobNumber).toLowerCase().includes(search.toLowerCase()))
      ),
    [rows, filter, search]
  );

  const counts = useMemo(() => {
    const c = { ALL: rows.length, APPROVED: 0, RETURNED: 0, REJECTED: 0 };
    rows.forEach((r) => {
      if (r.status === "APPROVED") c.APPROVED++;
      else if (r.status === "REJECTED") c.REJECTED++;
      else c.RETURNED++;
    });
    return c;
  }, [rows]);

  const saveBlob = (res, filename) => {
    const blob = new Blob([res.data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const handleDownload = async (e, r, kind = "tec") => {
    e.stopPropagation();
    setDownloading(`${kind}-${r.scheduleId}`);
    try {
      const safe = String(r.jobNumber).replace(/[^\w-]+/g, "_");
      if (kind === "committee") {
        saveBlob(await downloadCommitteeReport(r.scheduleId), `Committee-Report-${safe}.xlsx`);
      } else {
        saveBlob(await downloadTecReport(r.scheduleId), `TEC-Report-${safe}.xlsx`);
      }
    } catch {
      setError(kind === "committee" ? "Failed to download the committee report" : "Failed to download TEC report");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="tev-page">
      <div className="tev-hero">
        <div className="tev-hero-icon"><History size={26} /></div>
        <div className="tev-hero-main">
          <h1>TEC History</h1>
          <p>Evaluations you took part in that the panel has finalized</p>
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
            <Search size={15} style={{ position: "absolute", left: 10, top: 10, color: "var(--gray-400)" }} />
            <input className="tev-input" style={{ paddingLeft: 32 }} placeholder="Search job number…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <div className="tev-loading"><Loader2 size={18} className="tev-spin" /> Loading…</div>
        ) : visible.length === 0 ? (
          <div className="tev-empty">
            <History size={34} color="var(--gray-400)" />
            <strong>No finalized evaluations</strong>
            <span>Schedules appear here once every TEC member agrees.</span>
          </div>
        ) : (
          <div className="tev-table-wrap">
            <table className="tev-table">
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Result</th>
                  <th className="tev-num">Recommended total</th>
                  <th>Committee</th>
                  <th>You submitted</th>
                  <th>Finalized</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const pill = tecStatusPill(r.status);
                  return (
                    <tr key={r.scheduleId} className={`tev-hist-row hist-${pill.cls}`} style={{ cursor: "pointer" }} onClick={() => navigate(`/tec-board?scheduleId=${r.scheduleId}`)}>
                      <td>
                        <strong>{r.jobNumber}</strong>
                        <div className="tev-muted">{r.procurementMethod || "—"}{r.round > 1 ? ` · round ${r.round}` : ""} · {r.itemCount} item{r.itemCount !== 1 ? "s" : ""}</div>
                      </td>
                      <td><span className={`tev-pill ${pill.cls}`}>{pill.label}</span></td>
                      <td className="tev-num">{r.outcome?.totalRecommended ? money(r.outcome.totalRecommended) : "—"}</td>
                      <td>
                        {r.committee ? (
                          <span className={`tev-pill ${/APPROV/.test(String(r.committee.status).toUpperCase()) ? "green" : /REJECT/.test(String(r.committee.status).toUpperCase()) ? "red" : "amber"}`}><Award size={11} /> {r.committee.type} · {String(r.committee.status || "").replace(/_/g, " ").toLowerCase()}</span>
                        ) : <span className="tev-muted">—</span>}
                      </td>
                      <td>{fmtDate(r.mySubmittedAt)}</td>
                      <td>{fmtDate(r.decidedAt)}</td>
                      <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                        <button type="button" className="tev-btn tev-btn-outline tev-btn-sm" onClick={(e) => handleDownload(e, r, "tec")} disabled={downloading === `tec-${r.scheduleId}`}>
                          {downloading === `tec-${r.scheduleId}` ? <Loader2 size={13} className="tev-spin" /> : <FileSpreadsheet size={13} />} TEC report
                        </button>{" "}
                        {r.committee && (
                          <>
                            <button type="button" className="tev-btn tev-btn-outline tev-btn-sm" onClick={(e) => handleDownload(e, r, "committee")} disabled={downloading === `committee-${r.scheduleId}`}>
                              {downloading === `committee-${r.scheduleId}` ? <Loader2 size={13} className="tev-spin" /> : <Award size={13} />} {r.committee.type === "MAJOR" ? "Major" : "Minor"} report
                            </button>{" "}
                          </>
                        )}
                        <ChevronRight size={16} color="var(--gray-400)" style={{ verticalAlign: "middle" }} />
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
