import { useState } from "react";
import { Navigate } from "react-router-dom";
import SupplierPortalPanel from "../components/SupplierPortalPanel";
import SupplierMessagesPanel from "../components/SupplierMessagesPanel";
import { GatePassesPanel } from "../components/GatePass";
import useSupplierCategories from "../hooks/useSupplierCategories";
import { PERM, hasPerm } from "../utils/permissions";
import "./SupplyBranchDashboard.css";
import "../components/ProcurementPanels.css";

// Supplier work for staff who have the permissions but not the whole
// supply branch page (for example a Manage Assistant).
export default function SupplierWork({ user }) {
  const categories = useSupplierCategories();
  const tabs = [
    hasPerm(user, PERM.SUPPLIER_PORTAL) && ["supplier-portal", "🔐 Supplier Portal"],
    hasPerm(user, PERM.SUPPLIER_PORTAL) && ["supplier-messages", "✉️ Supplier Messages"],
    hasPerm(user, PERM.GATE_PASS_APPROVE) && ["gate-passes", "🚚 Gate Passes"],
  ].filter(Boolean);
  const wanted = new URLSearchParams(window.location.search).get("tab");
  const [active, setActive] = useState(tabs.some(([k]) => k === wanted) ? wanted : tabs[0]?.[0]);

  if (!tabs.length) return <Navigate to="/dashboard" replace />;

  return (
    <div className="supply-branch">
      <div className="page-header">
        <h1>Supplier Work</h1>
        <p>Supplier portal logins, messages to suppliers and gate passes</p>
      </div>

      {tabs.length > 1 && (
        <div className="sb-tabs">
          {tabs.map(([key, label]) => (
            <button key={key} className={`sb-tab ${active === key ? "sb-tab-active" : ""}`} onClick={() => setActive(key)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {active === "supplier-portal" && <SupplierPortalPanel categories={categories.names} />}
      {active === "supplier-messages" && <SupplierMessagesPanel categories={categories.names} />}
      {active === "gate-passes" && <GatePassesPanel />}
    </div>
  );
}
