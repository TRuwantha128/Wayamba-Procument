import { useState } from "react";
import { Navigate } from "react-router-dom";
import SupplierPortalPanel from "../components/SupplierPortalPanel";
import SupplierMessagesPanel from "../components/SupplierMessagesPanel";
import { GatePassesPanel } from "../components/GatePass";
import SuppliersTab from "../components/SuppliersTab";
import SecurityGatesPanel from "../components/SecurityGatesPanel";
import useSupplierCategories from "../hooks/useSupplierCategories";
import { PERM, hasPerm } from "../utils/permissions";
import "./SupplyBranchDashboard.css";
import "../components/ProcurementPanels.css";

// Everything about suppliers in one place. Each tab shows only with its permission,
// so a Manage Assistant can be given part of this work (Admin → Roles).
export const canManageSupplierDirectory = (user) =>
  [PERM.VIEW_PROCUREMENT, PERM.MANAGE_QUOTATIONS, PERM.MANAGE_SUPPLIERS].some((p) => hasPerm(user, p));
export default function SupplierWork({ user }) {
  const categories = useSupplierCategories();
  const tabs = [
    canManageSupplierDirectory(user) && ["suppliers", "🏢 Suppliers"],
    hasPerm(user, PERM.SUPPLIER_PORTAL) && ["supplier-portal", "🔐 Supplier Portal"],
    hasPerm(user, PERM.SUPPLIER_PORTAL) && ["supplier-messages", "✉️ Supplier Messages"],
    hasPerm(user, PERM.GATE_PASS_APPROVE) && ["gate-passes", "🚚 Gate Passes"],
    hasPerm(user, PERM.SECURITY_ACCOUNTS) && ["security-gates", "🛡️ Security Gates"],
  ].filter(Boolean);
  const wanted = new URLSearchParams(window.location.search).get("tab");
  const [active, setActive] = useState(tabs.some(([k]) => k === wanted) ? wanted : tabs[0]?.[0]);

  if (!tabs.length) return <Navigate to="/dashboard" replace />;

  return (
    <div className="supply-branch">
      <div className="page-header">
        <h1>Supplier Work</h1>
        <p>Suppliers, supplier portal logins, messages to suppliers, gate passes and security gates</p>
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

      {active === "suppliers" && <SuppliersTab />}
      {active === "supplier-portal" && <SupplierPortalPanel categories={categories.names} />}
      {active === "supplier-messages" && <SupplierMessagesPanel categories={categories.names} />}
      {active === "gate-passes" && <GatePassesPanel />}
      {active === "security-gates" && <SecurityGatesPanel />}
    </div>
  );
}
