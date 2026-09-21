import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Loader2, BellOff, ArrowRight } from "lucide-react";
import NotificationItem from "./NotificationItem";
import { useNotificationList, useUnreadCount } from "./useNotifications";
import { groupByDay } from "../utils/notifications";
import "./NotificationBell.css";

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("all");
  const [ring, setRing] = useState(false);
  const wrapRef = useRef(null);
  const lastUnread = useRef(null);
  const navigate = useNavigate();

  const { unread } = useUnreadCount();
  const list = useNotificationList({ unreadOnly: tab === "unread", pageSize: 15, enabled: open });

  useEffect(() => {
    const grew = lastUnread.current !== null && unread > lastUnread.current;
    lastUnread.current = unread;
    if (!grew) return undefined;
    setRing(true);
    const t = setTimeout(() => setRing(false), 1200);
    return () => clearTimeout(t);
  }, [unread]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const groups = groupByDay(list.items);
  const close = () => setOpen(false);

  return (
    <div className="nt-bell" ref={wrapRef}>
      <button
        type="button"
        className={`nt-bell-btn ${open ? "is-open" : ""} ${ring ? "is-ringing" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell size={21} />
        {unread > 0 && <span className="nt-bell-count">{unread > 99 ? "99+" : unread}</span>}
      </button>

      {open && (
        <div className="nt-panel" role="dialog" aria-label="Notifications">
          <div className="nt-panel-head">
            <div className="nt-panel-title">
              <h2>Notifications</h2>
              {unread > 0 && <span className="nt-pill">{unread} new</span>}
            </div>
            <button
              type="button"
              className="nt-link-btn"
              onClick={list.markAllRead}
              disabled={unread === 0}
            >
              <CheckCheck size={15} /> Mark all as read
            </button>
          </div>

          <div className="nt-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "all"} className={tab === "all" ? "active" : ""} onClick={() => setTab("all")}>
              All
            </button>
            <button type="button" role="tab" aria-selected={tab === "unread"} className={tab === "unread" ? "active" : ""} onClick={() => setTab("unread")}>
              Unread {unread > 0 && <span className="nt-tab-count">{unread > 99 ? "99+" : unread}</span>}
            </button>
          </div>

          <div className="nt-panel-list">
            {list.loading ? (
              <div className="nt-state"><Loader2 size={20} className="nt-spin" /> Loading…</div>
            ) : list.error ? (
              <div className="nt-state">{list.error} <button type="button" className="nt-link-btn" onClick={() => list.load()}>Try again</button></div>
            ) : list.items.length === 0 ? (
              <div className="nt-empty">
                <span className="nt-empty-icon"><BellOff size={22} /></span>
                <strong>{tab === "unread" ? "You're all caught up" : "No notifications yet"}</strong>
                <span>{tab === "unread" ? "New updates will show up here." : "Updates about your work will appear here."}</span>
              </div>
            ) : (
              <>
                {groups.map((g) => (
                  <section key={g.key} className="nt-group">
                    <h3 className="nt-group-label">{g.label}</h3>
                    {g.items.map((n) => (
                      <NotificationItem
                        key={n.id}
                        n={n}
                        compact
                        onOpen={(x) => list.open(x, close)}
                        onToggleRead={list.toggleRead}
                        onRemove={list.remove}
                      />
                    ))}
                  </section>
                ))}
                {list.hasMore && (
                  <button type="button" className="nt-more" onClick={list.loadMore} disabled={list.loadingMore}>
                    {list.loadingMore ? <Loader2 size={14} className="nt-spin" /> : null} Show older
                  </button>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            className="nt-panel-foot"
            onClick={() => { close(); navigate("/notifications"); }}
          >
            View all notifications <ArrowRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
