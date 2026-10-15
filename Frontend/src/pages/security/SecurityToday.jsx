import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, History, Loader2, RefreshCw, ScanLine } from "lucide-react";
import SecurityShell, { useDuty } from "./SecurityShell";
import { securityGate } from "../../api/securityEndpoints";

const RESULT = {
  VALID: ["Valid", "ok"],
  OK: ["Done", "ok"],
  NOT_YET: ["Too early", "warn"],
  EXPIRED: ["Expired", "bad"],
  CANCELLED: ["Cancelled", "bad"],
  NOT_APPROVED: ["Not approved", "bad"],
  NOT_FOUND: ["Wrong pass", "bad"],
};
const ACTION = {
  CHECK: ["Checked", ScanLine],
  ENTER: ["Let in", ArrowDownToLine],
  EXIT: ["Gone out", ArrowUpFromLine],
};
const clock = (d) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export default function SecurityToday() {
  const duty = useDuty();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    securityGate.history()
      .then((r) => setRows(r.data || []))
      .catch((err) => setError(err.response?.data?.message || "Could not load today's checks."));
  };
  useEffect(load, []);

  const entered = (rows || []).filter((r) => r.action === "ENTER").length;
  const left = (rows || []).filter((r) => r.action === "EXIT").length;

  return (
    <SecurityShell duty={duty}>
      <div className="sec-today-head">
        <div>
          <h2>Today at this gate</h2>
          <p className="sec-muted">All officers on this gate login</p>
        </div>
        <button type="button" className="sec-round light" onClick={load} aria-label="Refresh"><RefreshCw size={20} /></button>
      </div>

      {rows && (
        <div className="sec-stats">
          <div><strong>{rows.filter((r) => r.action === "CHECK").length}</strong><span>Checks</span></div>
          <div><strong>{entered}</strong><span>Let in</span></div>
          <div><strong>{left}</strong><span>Gone out</span></div>
        </div>
      )}

      {error && <div className="sec-alert error">{error}</div>}
      {!rows && !error && <div className="sec-checking"><Loader2 size={28} className="sec-spin" /> Loading…</div>}
      {rows && rows.length === 0 && (
        <div className="sec-card sec-empty"><History size={30} /><p>No checks yet today.</p></div>
      )}
      {rows && rows.length > 0 && (
        <ul className="sec-log">
          {rows.map((r) => {
            const [label, tone] = RESULT[r.result] || [r.result, "bad"];
            const [what, Icon] = ACTION[r.action] || [r.action, ScanLine];
            return (
              <li key={r.id}>
                <span className={`sec-log-icon ${tone}`}><Icon size={18} /></span>
                <div className="sec-log-body">
                  <strong>{r.vehicle_number ? `${what}: ${r.vehicle_number}` : `${what} ${r.pass_number || (r.entered_code === "QR" ? "unknown QR" : r.entered_code || "")}`}</strong>
                  <span>{r.supplier_name ? `${r.supplier_name} · ` : ""}{r.guard_name}</span>
                </div>
                <div className="sec-log-side">
                  <span className={`sec-tag ${tone}`}>{label}</span>
                  <time>{clock(r.created_at)}</time>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SecurityShell>
  );
}
