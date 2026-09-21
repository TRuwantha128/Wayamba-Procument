import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, Check, Mail, Trash2 } from "lucide-react";
import { categoryMeta, timeAgo, fullTime } from "../utils/notifications";

export default function NotificationItem({ n, onOpen, onToggleRead, onRemove, compact = false }) {
  const meta = categoryMeta(n.category);
  const Icon = meta.icon;
  const urgent = n.priority === "high" && !n.is_read;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  const handleKey = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onOpen(n);
    }
  };

  const run = (fn) => (e) => {
    e.stopPropagation();
    setMenuOpen(false);
    fn(n);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      className={`nt-item ${n.is_read ? "is-read" : "is-unread"} ${compact ? "is-compact" : ""} ${menuOpen ? "menu-open" : ""}`}
      onClick={() => onOpen(n)}
      onKeyDown={handleKey}
    >
      <span className={`nt-icon tone-${meta.tone}`}><Icon size={compact ? 16 : 18} /></span>

      <div className="nt-body">
        <div className="nt-subject">{n.subject}</div>
        <div className="nt-message">{n.message}</div>
        <div className="nt-meta">
          {urgent && <span className="nt-flag">Action needed</span>}
          <span className="nt-cat">{meta.label}</span>
          <span className="nt-dot-sep" aria-hidden="true">·</span>
          <time dateTime={n.created_at} title={fullTime(n.created_at)}>{timeAgo(n.created_at)}</time>
        </div>
      </div>

      <div className="nt-side" ref={menuRef}>
        <button
          type="button"
          className="nt-more-btn"
          aria-label="More options"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && menuOpen) {
              e.preventDefault();
              e.stopPropagation();
              setMenuOpen(false);
            }
          }}
        >
          <MoreHorizontal size={16} />
        </button>
        {!n.is_read && <span className="nt-unread" aria-label="Unread" />}

        {menuOpen && (
          <div
            className="nt-menu"
            role="menu"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setMenuOpen(false);
              }
            }}
          >
            <button type="button" role="menuitem" onClick={run(onToggleRead)}>
              {n.is_read ? <Mail size={15} /> : <Check size={15} />}
              {n.is_read ? "Mark as unread" : "Mark as read"}
            </button>
            <button type="button" role="menuitem" className="danger" onClick={run(onRemove)}>
              <Trash2 size={15} />
              Remove
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
