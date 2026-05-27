import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import "./NotificationBell.css";

const EVENT_ICONS = {
  REQUEST_SUBMITTED: "📋",
  SPEC_REVIEWED: "🔍",
  SPEC_APPROVED: "✅",
  SPEC_FEEDBACK_SUBMITTED: "📝",
  SPEC_REWORK_REQUESTED: "🔄",
  SPEC_CONFIRMED: "✅",
  APPROVAL_UPDATED: "🏛️",
  REQUEST_READY_FOR_APPROVAL: "⏳",
  REQUEST_APPROVED_FOR_PROCUREMENT: "🎉",
  NEW_PROCUREMENT_REQUEST: "📦",
  REQUEST_RESUBMITTED: "🔁",
  DELIVERY_CONFIRMATION_REQUESTED: "🚚",
  DELIVERY_CONFIRMED: "✅",
  DELIVERY_LINK_GENERATED: "🔗",
  ALL_DELIVERIES_ACCEPTED: "🎉",
  DEFAULT: "🔔",
};

function timeAgo(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const diff = Math.floor((now - date) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// Extract delivery token from message text
function extractDeliveryToken(message) {
  const match = message?.match(/\/delivery-confirm\/([a-f0-9]{64})/);
  return match ? match[1] : null;
}

export default function NotificationBell() {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const fetchNotifications = async () => {
    try {
      const res = await api.get("/notifications");
      const data = res.data.data || res.data;
      setNotifications(Array.isArray(data) ? data : []);
    } catch {
      // silent fail
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleOpen = () => setOpen((prev) => !prev);

  const handleMarkRead = async (id, e) => {
    e.stopPropagation();
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch {
      // silent fail
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch("/notifications/read-all");
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // silent fail
    }
  };

  const handleDeliveryConfirm = async (n, e) => {
    e.stopPropagation();
    // Mark read first
    if (!n.is_read) {
      try {
        await api.patch(`/notifications/${n.id}/read`);
        setNotifications((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))
        );
      } catch {
        // silent fail
      }
    }
    const token = extractDeliveryToken(n.message);
    if (token) {
      setOpen(false);
      navigate(`/delivery-confirm/${token}`);
    }
  };

  return (
    <div className="notif-bell-wrapper" ref={dropdownRef}>
      <button className="notif-bell-btn" onClick={handleOpen} aria-label="Notifications">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div className="notif-header">
            <span className="notif-title">Notifications</span>
            {unreadCount > 0 && (
              <button className="notif-mark-all" onClick={handleMarkAllRead}>
                Mark all read
              </button>
            )}
          </div>

          <div className="notif-list">
            {notifications.length === 0 ? (
              <div className="notif-empty">
                <span className="notif-empty-icon">🔔</span>
                <p>No notifications yet</p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`notif-item ${!n.is_read ? "unread" : ""}`}
                  onClick={(e) => !n.is_read && handleMarkRead(n.id, e)}
                >
                  <div className="notif-item-icon">
                    {EVENT_ICONS[n.event_type] || EVENT_ICONS.DEFAULT}
                  </div>
                  <div className="notif-item-body">
                    <p className="notif-item-subject">{n.subject}</p>
                    <p className="notif-item-message">
                      {n.event_type === "DELIVERY_CONFIRMATION_REQUESTED"
                        ? `Delivery confirmation required for ${n.subject.split("— ")[1] || "your order"}.`
                        : n.message}
                    </p>
                    {n.event_type === "DELIVERY_CONFIRMATION_REQUESTED" &&
                      extractDeliveryToken(n.message) && (
                        <button
                          className="notif-action-btn"
                          onClick={(e) => handleDeliveryConfirm(n, e)}
                        >
                          🚚 Confirm Delivery
                        </button>
                      )}
                    <span className="notif-item-time">{timeAgo(n.created_at)}</span>
                  </div>
                  {!n.is_read && <div className="notif-unread-dot" />}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}