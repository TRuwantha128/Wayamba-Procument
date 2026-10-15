import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, ChevronRight } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";

export const longDate = (iso) =>
  iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "—";

export const daysLeft = (iso) => {
  if (!iso) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  return Math.round((end - today) / 86400000);
};

export const closesText = (iso) => {
  const d = daysLeft(iso);
  if (d === null) return "";
  if (d <= 0) return "Closes today";
  if (d === 1) return "Closes tomorrow";
  return `Closes in ${d} days`;
};

export const stateTone = (state) =>
  state.can_submit ? (state.submitted_online ? "done" : "open") : state.key === "closed" ? "closed" : "done";

export const rs = (n) => `Rs. ${Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function SupplierQuotations() {
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return;
    }
    supplierPortal.quotations()
      .then((r) => setList(r.data))
      .catch((err) => {
        if (err.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") navigate("/supplier", { replace: true });
        else setError(err.response?.data?.message || "Could not load your quotation requests.");
      });
  }, [navigate]);

  const open = list ? list.filter((q) => q.state.can_submit) : [];
  const past = list ? list.filter((q) => !q.state.can_submit) : [];

  const row = (q) => (
    <li key={q.job_id}>
      <Link to={`/supplier/quotations/${q.job_id}`} className="spl-q-row">
        <span className="spl-q-main">
          <strong>{q.job_number}</strong>
          <span>
            {q.item_count} item{q.item_count === 1 ? "" : "s"}
            {q.last_submitted_at && q.quoted_price ? `, your total ${rs(q.quoted_price)}` : ""}
          </span>
        </span>
        <span className="spl-q-side">
          <span className={`spl-state ${stateTone(q.state)}`}>{q.state.label}</span>
          {q.state.can_submit && <small>{closesText(q.state.closes_on)}</small>}
        </span>
        <ChevronRight size={18} className="spl-q-chev" />
      </Link>
    </li>
  );

  return (
    <SupplierShell signedIn>
      <section className="spl-welcome">
        <h1>Quotation requests</h1>
        <p>{list ? (open.length ? `${open.length} open` : "Nothing open right now") : " "}</p>
      </section>
      {error && <div className="spl-alert error">{error}</div>}
      {!list && !error && <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
      {list && (
        <div className="spl-stack">
          <section className="spl-card">
            <h2 className="spl-h2">Open</h2>
            {open.length === 0 ? (
              <p className="spl-muted">When the university invites you to quote, the request appears here with the items and the closing date.</p>
            ) : (
              <ul className="spl-q-list">{open.map(row)}</ul>
            )}
          </section>
          {past.length > 0 && (
            <section className="spl-card">
              <h2 className="spl-h2">Earlier</h2>
              <ul className="spl-q-list">{past.map(row)}</ul>
            </section>
          )}
        </div>
      )}
    </SupplierShell>
  );
}
