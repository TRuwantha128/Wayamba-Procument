import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Paperclip } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";

const shortDate = (d) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export default function SupplierMessages() {
  const navigate = useNavigate();
  const [inbox, setInbox] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return;
    }
    supplierPortal.messages()
      .then((r) => setInbox(r.data))
      .catch((err) => {
        if (err.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") navigate("/supplier", { replace: true });
        else setError(err.response?.data?.message || "Could not load your messages.");
      });
  }, [navigate]);

  const unread = inbox ? inbox.filter((m) => !m.read_at).length : 0;

  return (
    <SupplierShell signedIn>
      <section className="spl-welcome">
        <h1>Messages</h1>
        <p>{inbox ? (unread ? `${unread} unread` : "All read") : " "}</p>
      </section>
      <section className="spl-card">
        {error && <div className="spl-alert error">{error}</div>}
        {!inbox && !error && <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
        {inbox && inbox.length === 0 && (
          <p className="spl-muted">No messages yet. Notices and documents from the university supply branch will appear here.</p>
        )}
        {inbox && inbox.length > 0 && (
          <ul className="spl-inbox">
            {inbox.map((m) => (
              <li key={m.id}>
                <Link to={`/supplier/messages/${m.id}`} className={m.read_at ? "" : "unread"}>
                  <span className="spl-inbox-top">
                    <strong>{m.subject}</strong>
                    <time>{shortDate(m.created_at)}</time>
                  </span>
                  <span className="spl-inbox-preview">
                    {m.files > 0 && <Paperclip size={13} />} {m.preview}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </SupplierShell>
  );
}
