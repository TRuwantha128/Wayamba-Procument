import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import AdminOverview    from "./AdminOverview";
import AdminAccounts    from "./AdminAccounts";
import AdminFaculties   from "./AdminFaculties";
import AdminRoles       from "./AdminRoles";
import AdminWorkflows   from "./AdminWorkflows";
import AdminRequests    from "./AdminRequests";
import AdminAuditLog    from "./AdminAuditLog";
import AdminItemCatalog        from "./AdminItemCatalog";
import AdminItemTypeApprovers   from "./AdminItemTypeApprovers";
import logo from "../assets/1.jpeg";
import "./AdminDashboard.css";

const NAV = [
  { key: "overview",   icon: "⊞",  label: "Overview"           },
  { key: "accounts",   icon: "👥",  label: "User Accounts"      },
  { key: "faculties",  icon: "🏛",  label: "Faculties"          },
  { key: "roles",      icon: "🔑",  label: "Roles & Permissions" },
  { key: "workflows",  icon: "🔀",  label: "Workflow Routing"   },
  { key: "catalog",    icon: "📦",  label: "Item Catalog"       },
  { key: "routing",    icon: "🔀",  label: "Item Type Routing"  },
  { key: "requests",   icon: "📋",  label: "All Requests"       },
  { key: "audit",      icon: "📜",  label: "Audit Log"          },
];

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [active, setActive] = useState("overview");
  const [admin,  setAdmin]  = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("adminToken");
    const user  = localStorage.getItem("adminUser");
    if (!token) { navigate("/admin/login"); return; }
    if (user)   setAdmin(JSON.parse(user));
  }, []);

  const logout = () => {
    localStorage.removeItem("adminToken");
    localStorage.removeItem("adminUser");
    navigate("/admin/login");
  };

  const panels = {
    overview:  <AdminOverview  setActive={setActive} />,
    accounts:  <AdminAccounts />,
    faculties: <AdminFaculties />,
    roles:     <AdminRoles />,
    workflows: <AdminWorkflows />,
    catalog:   <AdminItemCatalog />,
    routing:   <AdminItemTypeApprovers />,
    requests:  <AdminRequests />,
    audit:     <AdminAuditLog />,
  };

  return (
    <div className="adm-layout">
      <aside className="adm-sidebar">
        <div className="adm-sidebar-head">
          <span className="adm-badge">ADMIN</span>
          <div className="adm-sidebar-title">Control Panel</div>
          <div className="adm-sidebar-sub">Procurement System</div>
        </div>

        <nav className="adm-nav">
          {NAV.map((n) => (
            <button
              key={n.key}
              className={`adm-nav-item ${active === n.key ? "active" : ""}`}
              onClick={() => setActive(n.key)}
            >
              <span className="adm-nav-icon">{n.icon}</span>
              <span>{n.label}</span>
            </button>
          ))}
        </nav>

        <div className="adm-sidebar-foot">
          <div className="adm-user-row">
            <div className="adm-avatar">A</div>
            <div>
              <div className="adm-user-name">{admin?.name || "Admin"}</div>
              <div className="adm-user-role">System Administrator</div>
            </div>
          </div>
          <button className="adm-logout" onClick={logout}>Sign Out</button>
        </div>
      </aside>

      <main className="adm-main">
        <div className="adm-topbar">
          <div className="adm-topbar-title">
            {NAV.find((n) => n.key === active)?.label}
          </div>
          <div className="adm-topbar-uni">
            <img src={logo} alt="Wayamba University" className="adm-uni-logo" />
            <span className="adm-topbar-tag">Wayamba University</span>
          </div>
        </div>
        <div className="adm-content">{panels[active]}</div>
      </main>
    </div>
  );
}