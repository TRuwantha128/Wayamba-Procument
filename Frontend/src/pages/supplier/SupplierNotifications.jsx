import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, FileText, Loader2, MessageSquare, Truck } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";

const iconFor = (url = "") =>
  url.includes("/quotations") ? FileText : url.includes("/deliveries") ? Truck : url.includes("/messages") ? MessageSquare : Bell;

const when = (iso) => {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export default function SupplierNotifications() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = () =>
    supplierPortal.notifications().then((r) => setData(r.data)).catch((err) => {
      if (err.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") navigate("/supplier", { replace: true });
      else setError(err.response?.data?.message || "Could not load your notifications.");
    });

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return;
    }
    load();
  }, []);

  const markRead = async (body) => {
    await supplierPortal.readNotifications(body).catch(() => {});
    window.dispatchEvent(new Event("supplier-notifications-read"));
  };

  const openItem = async (n) => {
    if (!n.read_at) await markRead({ ids: [n.id] });
    if (n.url && n.url.startsWith("/supplier")) navigate(n.url);
    else load();
  };

  const readAll = async () => {
    await markRead({ all: true });
    load();
  };

  return (
    <SupplierShell signedIn>
      <section className="spl-welcome spl-welcome-row">
        <div>
          <h1>Notifications</h1>
          <p>{data ? (data.unread ? `${data.unread} new` : "You have read everything") : " "}</p>
        </div>
        {data?.unread > 0 && (
          <button type="button" className="spl-btn ghost small" onClick={readAll}><CheckCheck size={16} /> Mark all as read</button>
        )}
      </section>
      {error && <div className="spl-alert error">{error}</div>}
      {!data && !error && <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
      {data && (
        <section className="spl-card spl-card-flush">
          {data.items.length === 0 ? (
            <div className="spl-empty">
              <Bell size={28} />
              <p>No notifications yet. Quotation requests, messages and gate passes from the university will show here.</p>
            </div>
          ) : (
            <ul className="spl-alerts">
              {data.items.map((n) => {
                const Icon = iconFor(n.url || "");
                return (
                  <li key={n.id}>
                    <button type="button" className={`spl-alert-row ${n.read_at ? "" : "unread"}`} onClick={() => openItem(n)}>
                      <span className="spl-alert-icon"><Icon size={19} /></span>
                      <span className="spl-alert-text">
                        <strong>{n.title}</strong>
                        {n.body && <span>{n.body}</span>}
                        <time dateTime={n.created_at}>{when(n.created_at)}</time>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </SupplierShell>
  );
}
