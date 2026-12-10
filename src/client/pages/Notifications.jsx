import { useState } from "react";
import { Bell, CheckCheck, Loader2, BellOff, Inbox } from "lucide-react";
import NotificationItem from "../components/NotificationItem";
import { useNotificationList, useUnreadCount } from "../components/useNotifications";
import { NOTIFICATION_CATEGORIES, groupByDay } from "../utils/notifications";
import "../components/NotificationBell.css";
import "./Notifications.css";

export default function Notifications() {
  const [view, setView] = useState("all");
  const [category, setCategory] = useState("all");
  const { unread, byCategory } = useUnreadCount();
  const list = useNotificationList({ unreadOnly: view === "unread", category, pageSize: 25 });

  const cats = Object.entries(NOTIFICATION_CATEGORIES).filter(
    ([key]) => (byCategory[key] || 0) > 0 || key === category
  );
  const groups = groupByDay(list.items);

  return (
    <div className="ntp-page">
      <header className="ntp-head">
        <div className="ntp-head-icon"><Bell size={22} /></div>
        <div className="ntp-head-main">
          <h1>Notifications</h1>
          <p>{unread > 0 ? `${unread} unread. Click any update to go straight to it.` : "You're all caught up. Click any update to go straight to it."}</p>
        </div>
        <button type="button" className="ntp-btn" onClick={list.markAllRead} disabled={unread === 0}>
          <CheckCheck size={16} /> Mark all as read
        </button>
      </header>

      <div className="ntp-layout">
        <aside className="ntp-side" aria-label="Filter notifications">
          <div className="ntp-seg" role="tablist">
            <button type="button" role="tab" aria-selected={view === "all"} className={view === "all" ? "active" : ""} onClick={() => setView("all")}>All</button>
            <button type="button" role="tab" aria-selected={view === "unread"} className={view === "unread" ? "active" : ""} onClick={() => setView("unread")}>
              Unread {unread > 0 && <span>{unread > 99 ? "99+" : unread}</span>}
            </button>
          </div>

          <nav className="ntp-cats">
            <button type="button" className={category === "all" ? "active" : ""} onClick={() => setCategory("all")}>
              <span className="ntp-cat-icon tone-slate"><Inbox size={15} /></span>
              <span className="ntp-cat-label">Everything</span>
              {unread > 0 && <span className="ntp-cat-count">{unread}</span>}
            </button>
            {cats.map(([key, meta]) => {
              const Icon = meta.icon;
              return (
                <button type="button" key={key} className={category === key ? "active" : ""} onClick={() => setCategory(key)}>
                  <span className={`ntp-cat-icon tone-${meta.tone}`}><Icon size={15} /></span>
                  <span className="ntp-cat-label">{meta.label}</span>
                  {(byCategory[key] || 0) > 0 && <span className="ntp-cat-count">{byCategory[key]}</span>}
                </button>
              );
            })}
          </nav>
        </aside>

        <section className="ntp-main">
          {list.loading ? (
            <div className="nt-state"><Loader2 size={20} className="nt-spin" /> Loading…</div>
          ) : list.error ? (
            <div className="nt-state">{list.error} <button type="button" className="nt-link-btn" onClick={() => list.load()}>Try again</button></div>
          ) : list.items.length === 0 ? (
            <div className="nt-empty ntp-empty">
              <span className="nt-empty-icon"><BellOff size={22} /></span>
              <strong>{view === "unread" ? "No unread notifications" : "Nothing here yet"}</strong>
              <span>{category === "all" ? "Updates about your work will appear here." : "Nothing in this category right now."}</span>
            </div>
          ) : (
            <>
              {groups.map((g) => (
                <div key={g.key} className="ntp-group">
                  <h2 className="ntp-group-label">{g.label}</h2>
                  <div className="ntp-card">
                    {g.items.map((n) => (
                      <NotificationItem
                        key={n.id}
                        n={n}
                        onOpen={(x) => list.open(x)}
                        onToggleRead={list.toggleRead}
                        onRemove={list.remove}
                      />
                    ))}
                  </div>
                </div>
              ))}
              {list.hasMore && (
                <button type="button" className="nt-more ntp-more" onClick={list.loadMore} disabled={list.loadingMore}>
                  {list.loadingMore ? <Loader2 size={14} className="nt-spin" /> : null} Load older notifications
                </button>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
