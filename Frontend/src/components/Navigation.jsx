import { Link, useLocation } from "react-router-dom";
import {
  Menu, LogOut, LayoutDashboard, FileText, CheckCircle,
  ClipboardList, Briefcase, X, PlusCircle, MessageSquare, BarChart2,
} from "lucide-react";
import { useState, useEffect } from "react";
import NotificationBell from "./NotificationBell";
import api from "../api/client";
import logo from "../assets/1.jpeg";
import { PERM, hasPerm as hasPermUtil, hasWorkQueuePerm } from "../utils/permissions";
import "./Navigation.css";

export default function Navigation({ user, onLogout }) {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const hasPerm = (p) => hasPermUtil(user, p);

  useEffect(() => {
    const fetchUnread = async () => {
      try {
        const res = await api.get("/messages/unread-count");
        setUnreadMessages(res.data.data?.count ?? res.data.count ?? 0);
      } catch {}
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 15000);
    return () => clearInterval(interval);
  }, []);

  const getRoleBasedLinks = () => {
    const links = [];
    const seen = new Set();
    const add = (to, label, icon) => {
      if (seen.has(to)) return;
      seen.add(to);
      links.push({ to, label, icon });
    };

    // "My Work" is only relevant for roles that actually have a work QUEUE
    // to process (approver, spec checker, delivery clerk, supply branch,
    // TEC, committee). Plain requesters use "My Requests" instead — showing
    // both was causing the duplicate/identical-list bug.
    if (hasWorkQueuePerm(user)) {
      add("/dashboard", "My Work", LayoutDashboard);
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
    }

    if (hasPerm(PERM.VIEW_PROCUREMENT) || hasPerm(PERM.MANAGE_QUOTATIONS) || hasPerm(PERM.MANAGE_SUPPLIERS)) {
  add("/supply-branch", "Procurement", LayoutDashboard);
}
if (hasPerm(PERM.MANAGE_PURCHASE_ORDERS)) {
  add("/procurement-orders", "Procurement Orders", ClipboardList);
}

    if (hasPerm(PERM.MANAGE_DELIVERY)) {
      add("/clerk-jobs", "Delivery Jobs", Briefcase);
    }

    if (hasPerm(PERM.VIEW_REPORTS)) {
      add("/reports", "Reports", BarChart2);
    }

    if (hasPerm(PERM.TEC_BOARD_ACCESS)) {
      add("/tec-my-work", "TEC My Work", LayoutDashboard);
      add("/tec-board", "TEC Board", Briefcase);
    }

    if (hasPerm(PERM.COMMITTEE_ACCESS)) {
  add("/committee-my-work", "Committee Work", ClipboardList);
}
if (hasPerm(PERM.VIEW_COMMITTEE_HISTORY)) {
  add("/committee-history", "Committee History", FileText);
}
    if (hasPerm(PERM.MPP_VERIFICATION_CHECKS)) {
  add("/mpp-allocation", "MPP Allocation", ClipboardList);
}

    if (hasPerm(PERM.VIEW_VC_MONITOR) || hasPerm(PERM.VIEW_OWN_MONITOR) || hasPerm(PERM.VIEW_MY_MONITOR)) {
      add("/vc/monitor", "Monitor", BarChart2);
    }

    // Fallback: if somehow nothing matched (misconfigured role with no
    // permissions at all), still give them a landing link so nav isn't empty.
    if (links.length === 0) {
      add("/dashboard", "My Work", LayoutDashboard);
    }

    return links;
  };

  const links = getRoleBasedLinks();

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
                  className={`nav-link ${location.pathname === link.to ? "active" : ""}`}
                  onClick={() => setIsOpen(false)}
                >
                  <Icon size={16} />
                  {link.label}
                </Link>
              );
            })}
          </div>

          <div className="nav-right">
            <NotificationBell />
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

            <div className="user-pill">
              <div className="user-avatar">{getInitials(user?.name)}</div>
              <div className="user-details">
                <span className="user-name">{user?.name || "User"}</span>
                <span className="user-role">{formatRole(user?.role)}</span>
              </div>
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