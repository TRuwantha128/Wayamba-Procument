import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Loader2 } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";
import { longDate } from "./SupplierQuotations";

export const PASS_STATE = {
  CONFIRMED: { label: "Ready to use", tone: "done" },
  EXPIRED: { label: "Expired", tone: "closed" },
  CANCELLED: { label: "Cancelled", tone: "closed" },
};

export default function SupplierDeliveries() {
  const navigate = useNavigate();
  const [passes, setPasses] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return;
    }
    supplierPortal.gatePasses()
      .then((r) => setPasses(r.data))
      .catch((err) => {
        if (err.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") navigate("/supplier", { replace: true });
        else setError(err.response?.data?.message || "Could not load your gate passes.");
      });
  }, [navigate]);

  const active = passes ? passes.filter((p) => p.state === "CONFIRMED") : [];
  const past = passes ? passes.filter((p) => p.state !== "CONFIRMED") : [];

  const row = (p) => {
    const st = PASS_STATE[p.state] || { label: p.state, tone: "closed" };
    return (
      <li key={p.id}>
        <Link to={`/supplier/deliveries/${p.id}`} className="spl-q-row">
          <span className="spl-q-main">
            <strong>{longDate(p.delivery_date)}{p.time_window ? `, ${p.time_window}` : ""}</strong>
            <span>{p.pass_number} for {p.po_number}, {p.vehicles.length} vehicle{p.vehicles.length === 1 ? "" : "s"}</span>
          </span>
          <span className={`spl-state ${st.tone}`}>{st.label}</span>
          <ChevronRight size={18} className="spl-q-chev" />
        </Link>
      </li>
    );
  };

  return (
    <SupplierShell signedIn>
      <section className="spl-welcome">
        <h1>Deliveries</h1>
        <p>Gate passes for bringing goods into the university</p>
      </section>
      {error && <div className="spl-alert error">{error}</div>}
      {!passes && !error && <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
      {passes && (
        <div className="spl-stack">
          <section className="spl-card">
            <h2 className="spl-h2">Gate passes to use</h2>
            {active.length === 0 ? (
              <p className="spl-muted">
                When the university orders from you, the supply branch issues a gate pass for the delivery. It appears here with the QR code to show at the gate.
              </p>
            ) : (
              <ul className="spl-q-list">{active.map(row)}</ul>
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
