import { Link, useLocation } from "react-router-dom";
import {
  Menu,
  LogOut,
  LayoutDashboard,
  FileText,
  CheckCircle,
  ClipboardList,
  Briefcase,
  X,
  PlusCircle,
  MessageSquare,
  BarChart2,
} from "lucide-react";
import { useState, useEffect } from "react";
import NotificationBell from "./NotificationBell";
import api from "../api/client";
import logo from "../assets/1.jpeg";
import "./Navigation.css";

export default function Navigation({ user, onLogout }) {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const isICTDirector =
    user?.role === "DIRECTOR_ICT_KULIYAPITIYA" ||
    user?.role === "DIRECTOR_ICT_MAKANDURA";

  const isDean = user?.role === "DEAN";

  useEffect(() => {
    const fetchUnread = async () => {
      try {
        const res = await api.get("/messages/unread-count");
        const count = res.data.data?.count ?? res.data.count ?? 0;
        setUnreadMessages(count);
      } catch {}
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 15000);
    return () => clearInterval(interval);
  }, []);

  const getRoleBasedLinks = () => {
    const links = [
      { to: "/dashboard", label: "My Work", icon: LayoutDashboard, show: true },
    ];

    if (user?.role === "REQUESTING_OFFICER") {
      links.push({
        to: "/request/new",
        label: "Submit Request",
        icon: FileText,
        show: true,
      });
    }

    if (isICTDirector) {
      links.push(
        { to: "/specification-review", label: "Spec Review", icon: CheckCircle, show: true },
        { to: "/request/new", label: "Submit Request", icon: PlusCircle, show: true },
        { to: "/my-requests", label: "My Requests", icon: FileText, show: true }
      );
    }

    if (isDean) {
      links.push(
        { to: "/approvals", label: "Approvals", icon: ClipboardList, show: true },
        { to: "/request/new", label: "Submit Request", icon: PlusCircle, show: true },
        { to: "/my-requests", label: "My Requests", icon: FileText, show: true }
      );
    }

    if (
      user?.role === "MAINTENANCE_ENGINEER" ||
      user?.role === "SPECIFICATION_CHECKER"
    ) {
      links.push({
        to: "/specification-review",
        label: "Spec Review",
        icon: CheckCircle,
        show: true,
      });
    }

    if (user?.role === "REGISTRAR") {
      links.push(
        { to: "/approvals", label: "Approvals", icon: ClipboardList, show: true },
        { to: "/request/new", label: "Submit Request", icon: PlusCircle, show: true },
        { to: "/my-requests", label: "My Requests", icon: FileText, show: true }
      );
    }

    if (["BURSAR", "VICE_CHANCELLOR"].includes(user?.role)) {
      links.push({
        to: "/approvals",
        label: "Approvals",
        icon: ClipboardList,
        show: true,
      });
    }

    if (user?.role === "VICE_CHANCELLOR") {
      links.push(
        { to: "/request/new", label: "Submit Request", icon: PlusCircle, show: true },
        { to: "/my-requests", label: "My Requests", icon: FileText, show: true }
      );
    }

    if (user?.role === "SUPPLY_BRANCH") {
      links.push(
        {
          to: "/supply-branch",
          label: "Procurement",
          icon: LayoutDashboard,
          show: true,
        },
        {
          to: "/procurement-orders",
          label: "Procurement Orders",
          icon: ClipboardList,
          show: true,
        },
        {
          to: "/reports",
          label: "Reports",
          icon: BarChart2,
          show: true,
        }
      );
    }

    if (user?.role === "SUBJECT_CLERK") {
      links.push({
        to: "/clerk-jobs",
        label: "Procurement",
        icon: Briefcase,
        show: true,
      });
    }

    if (user?.role === "TEC_BOARD_MEMBER") {
      return [
        { to: "/tec-my-work", label: "My Work", icon: LayoutDashboard, show: true },
        { to: "/tec-board", label: "TEC Board", icon: Briefcase, show: true },
      ];
    }

    if (
      user?.role === "MINOR_COMMITTEE_MEMBER" ||
      user?.role === "MAJOR_COMMITTEE_MEMBER"
    ) {
      return [
        { to: "/committee-my-work", label: "My Work", icon: LayoutDashboard, show: true },
      ];
    }

    return links;
  };

  const links = getRoleBasedLinks();

  const getInitials = (name) => {
    if (!name) return "U";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const formatRole = (role) => {
    if (!role) return "";
    return role.replace(/_/g, " ");
  };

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
          <div className="nav-links">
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
                <span className="msg-nav-badge">
                  {unreadMessages > 99 ? "99+" : unreadMessages}
                </span>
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