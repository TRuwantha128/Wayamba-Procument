import { Link, useLocation } from "@/client/router";
import {
  Menu, LogOut, LayoutDashboard, FileText, CheckCircle,
  ClipboardList, Briefcase, X, PlusCircle, MessageSquare, BarChart2,
  ChevronDown, KeyRound, Wallet, Truck, Building2,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import NotificationBell from "./NotificationBell";
import useOpenDeliveries from "../hooks/useOpenDeliveries";
import api from "../api/client";
import { universityLogo as logo } from "../assets";
import { PERM, hasPerm as hasPermUtil, hasWorkQueuePerm } from "../utils/permissions";
import "./Navigation.css";

// Same work_queue_type -> endpoint mapping Dashboard.jsx uses to build the
// "Pending Work" list, so the badge count always matches what the page shows.
const WORK_QUEUE_ENDPOINTS = {
  APPROVALS:   "/approvals/mine/pending",
  SPEC_REVIEW: "/requests/assigned/specification",
  PROCUREMENT: "/requests/approved/without-jobs",
  DELIVERY:    "/procurement/jobs/assigned",
  TEC_BOARD:   "/tec-board/schedules/all",
  COMMITTEE:   "/committee-reports/pending",
};

const SECTION_ALIASES = [
  [/^\/request\//, ["/my-requests", "/approvals", "/specification-review", "/dashboard"]],
  [/^\/committee-approval\//, ["/committee-my-work", "/committee-history"]],
];

export default function Navigation({ user, onLogout }) {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [pendingWork, setPendingWork] = useState(0);
  const [tecPending, setTecPending] = useState(0);
  const [messagingEnabled, setMessagingEnabled] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hasBudget, setHasBudget] = useState(false);
  const openDeliveries = useOpenDeliveries(user);

  useEffect(() => {
    api.get("/budgets/mine")
      .then((res) => setHasBudget((res.data?.years || []).length > 0))
      .catch(() => setHasBudget(false));
  }, [user?.id]);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const hasPerm = (p) => hasPermUtil(user, p);

  useEffect(() => {
    const fetchUnread = async () => {
      try {
        const res = await api.get("/messages/unread-count");
        setUnreadMessages(res.data.data?.count ?? res.data.count ?? 0);
      } catch {}
    };
    if (!messagingEnabled) {
      setUnreadMessages(0);
      return;
    }

    fetchUnread();
    const interval = setInterval(fetchUnread, 15000);
    return () => clearInterval(interval);
  }, [messagingEnabled]);

  useEffect(() => {
    // Feature switches are read once per page load. Default to showing
    // messaging so a failed request never hides a working feature.
    api.get("/admin/settings/public")
      .then((res) => {
        const value = res.data?.settings?.messaging_enabled;
        setMessagingEnabled(value !== "false");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const endpoint = WORK_QUEUE_ENDPOINTS[user?.work_queue_type];
    if (!endpoint || !hasWorkQueuePerm(user)) {
      setPendingWork(0);
      return;
    }

    const fetchPendingWork = async () => {
      try {
        const res = await api.get(endpoint);
        const data = res.data.data || res.data;
        let count = Array.isArray(data) ? data.length : 0;
        if (user?.work_queue_type === "COMMITTEE" && Array.isArray(data)) {
          count = data.filter((r) => !r.myDecision || r.conflict).length;
        }
        if (user?.work_queue_type === "PROCUREMENT") {
          const urgentRes = await api.get("/urgent/queue").catch(() => null);
          const urgent = urgentRes?.data?.data;
          if (Array.isArray(urgent)) count += urgent.length;
        }
        setPendingWork(count);
      } catch {
        // silent fail — the badge simply stays hidden
      }
    };

    fetchPendingWork();
    const interval = setInterval(fetchPendingWork, 30000);
    return () => clearInterval(interval);
  }, [user?.work_queue_type, user?.role]);

  useEffect(() => {
    if (!hasPermUtil(user, PERM.TEC_BOARD_ACCESS)) {
      setTecPending(0);
      return undefined;
    }
    const fetchTecPending = async () => {
      try {
        const res = await api.get("/tec-board/my/pending-count");
        setTecPending(Number(res.data?.count) || 0);
      } catch {}
    };
    fetchTecPending();
    const interval = setInterval(fetchTecPending, 30000);
    return () => clearInterval(interval);
  }, [user?.id, user?.role]);

  const getRoleBasedLinks = () => {
    const links = [];
    const seen = new Set();
    const add = (to, label, icon, badge = 0) => {
      if (seen.has(to)) return;
      seen.add(to);
      links.push({ to, label, icon, badge });
    };

    // "My Work" is only relevant for roles that actually have a work QUEUE
    // to process (approver, spec checker, delivery clerk, supply branch,
    // TEC, committee). Plain requesters use "My Requests" instead — showing
    // both was causing the duplicate/identical-list bug.
    if (hasWorkQueuePerm(user)) {
      add("/dashboard", "My Work", LayoutDashboard, pendingWork);
    }

    if (hasPerm(PERM.MANAGE_SPECIFICATIONS)) {
      add("/specification-review", "Spec Review", CheckCircle);
    }

    if (hasPerm(PERM.APPROVE_REQUESTS)) {
      add("/approvals", "Approvals", ClipboardList);
    }

    if (hasPerm(PERM.VIEW_APPROVAL_HISTORY)) {
      add("/approval-history", "Approval History", FileText);
    }

    if (hasPerm(PERM.SUBMIT_REQUESTS)) {
      add("/request/new", "Submit Request", PlusCircle);
      add("/my-requests", "My Requests", FileText);
      add("/deliveries", "Deliveries", Truck, openDeliveries);
    }

    const supplyBranchPage = hasPerm(PERM.VIEW_PROCUREMENT) || hasPerm(PERM.MANAGE_QUOTATIONS) || hasPerm(PERM.MANAGE_SUPPLIERS);
    if (supplyBranchPage) {
  add("/supply-branch", "Procurement", LayoutDashboard);
}
    if (supplyBranchPage || hasPerm(PERM.SUPPLIER_PORTAL) || hasPerm(PERM.GATE_PASS_APPROVE) || hasPerm(PERM.SECURITY_ACCOUNTS)) {
      add("/supplier-work", "Supplier Work", Building2);
    }
    if (hasPerm(PERM.MANAGE_DELIVERY)) {
      add("/clerk-jobs", "Delivery Jobs", Briefcase);
    }
if (hasPerm(PERM.MANAGE_PURCHASE_ORDERS)) {
  add("/procurement-orders", "Procurement Orders", ClipboardList);
}

    if (hasPerm(PERM.VIEW_REPORTS)) {
      add("/reports", "Reports", BarChart2);
    }

    if (hasPerm(PERM.TEC_BOARD_ACCESS)) {
      add("/tec-my-work", "TEC My Work", LayoutDashboard, tecPending);
      add("/tec-board", "TEC Board", Briefcase);
      add("/tec-history", "TEC History", FileText);
    }

    if (hasPerm(PERM.COMMITTEE_ACCESS)) {
  add("/committee-my-work", "Committee Work", ClipboardList);
}
if (hasPerm(PERM.VIEW_COMMITTEE_HISTORY)) {
  add("/committee-history", "Committee History", FileText);
}
    if (hasPerm(PERM.MANAGE_BUDGETS)) {
      add("/budgets", "Budgets", Wallet);
    }
    if (hasBudget) {
      add("/my-budget", "My Budget", Wallet);
    }

    if (hasPerm(PERM.VIEW_VC_MONITOR) || hasPerm(PERM.VIEW_OWN_MONITOR) || hasPerm(PERM.VIEW_MY_MONITOR)) {
      add("/vc/monitor", "Monitor", BarChart2);
    }

    // Fallback: if somehow nothing matched (misconfigured role with no
    // permissions at all), still give them a landing link so nav isn't empty.
    if (links.length === 0) {
      add("/dashboard", "My Work", LayoutDashboard);
    }

    // Supply branch: the menu in the order they use it.
    if (supplyBranchPage) {
      const order = ["/dashboard", "/supply-branch", "/supplier-work", "/budgets", "/request/new", "/my-requests", "/deliveries", "/reports"];
      const rank = (to) => (order.includes(to) ? order.indexOf(to) : order.length);
      return links.map((l, i) => ({ l, i })).sort((a, b) => rank(a.l.to) - rank(b.l.to) || a.i - b.i).map(({ l }) => l);
    }

    return links;
  };

  const links = getRoleBasedLinks();

  const activeTo = (() => {
    const path = location.pathname;
    const exact = links.find((l) => l.to === path);
    if (exact) return exact.to;
    const parent = links
      .filter((l) => path.startsWith(`${l.to}/`))
      .sort((a, b) => b.to.length - a.to.length)[0];
    if (parent) return parent.to;
    const from = location.state?.from;
    if (from && links.some((l) => l.to === from)) return from;
    const alias = SECTION_ALIASES.find(([re]) => re.test(path));
    if (!alias) return null;
    const owner = alias[1].find((to) => links.some((l) => l.to === to));
    return owner || null;
  })();

  const getInitials = (name) => {
    if (!name) return "U";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const formatRole = (role) => (role ? role.replace(/_/g, " ") : "");

  return (
    <nav className="navbar">
      <div className="nav-container">
        <Link to="/dashboard" className="nav-logo">
          <img src={logo} alt="Wayamba University" className="logo-img" />
          <div className="logo-text">
            <span className="logo-title">Procurement System</span>
            <span className="logo-sub">Wayamba University</span>
          </div>
        </Link>

        <div className="nav-divider" />

        <div className={`nav-menu ${isOpen ? "open" : ""}`}>
          <div
            className="nav-links"
            onWheel={(e) => {
              if (e.deltaY === 0) return;
              e.currentTarget.scrollLeft += e.deltaY;
            }}
          >
            {links.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`nav-link ${activeTo === link.to ? "active" : ""}`}
                  onClick={() => setIsOpen(false)}
                >
                  <Icon size={16} />
                  {link.label}
                  {link.badge > 0 && (
                    <span className="nav-link-badge">
                      {link.badge > 99 ? "99+" : link.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          <div className="nav-right">
            <NotificationBell />
            {messagingEnabled && (
              <Link
                to="/messages"
                className={`msg-nav-icon ${location.pathname.startsWith("/messages") ? "active" : ""}`}
                title="Messages"
              >
                <MessageSquare size={20} />
                {unreadMessages > 0 && (
                  <span className="msg-nav-badge">{unreadMessages > 99 ? "99+" : unreadMessages}</span>
                )}
              </Link>
            )}

            <div className="user-menu" ref={menuRef}>
              <button
                type="button"
                className={`user-pill user-pill-btn ${menuOpen ? "open" : ""}`}
                onClick={() => setMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <div className="user-avatar">{getInitials(user?.name)}</div>
                <div className="user-details">
                  <span className="user-name">{user?.name || "User"}</span>
                  <span className="user-role">{formatRole(user?.role)}</span>
                </div>
                <ChevronDown size={14} className="user-pill-caret" />
              </button>

              {menuOpen && (
                <div className="user-menu-dropdown" role="menu">
                  <div className="user-menu-head">
                    <div className="user-avatar user-avatar-lg">{getInitials(user?.name)}</div>
                    <div className="user-menu-id">
                      <strong>{user?.name || "User"}</strong>
                      <span>{user?.email}</span>
                    </div>
                  </div>
                  <Link
                    to="/change-password"
                    className="user-menu-item"
                    role="menuitem"
                    onClick={() => { setMenuOpen(false); setIsOpen(false); }}
                  >
                    <span className="user-menu-item-icon"><KeyRound size={15} /></span>
                    <span>
                      <span className="user-menu-item-title">Change password</span>
                      <span className="user-menu-item-sub">Update your sign-in password</span>
                    </span>
                  </Link>
                </div>
              )}
            </div>

            <button className="logout-btn" onClick={onLogout}>
              <LogOut size={15} />
              Logout
            </button>
          </div>
        </div>

        <button className="menu-toggle" onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
    </nav>
  );
}