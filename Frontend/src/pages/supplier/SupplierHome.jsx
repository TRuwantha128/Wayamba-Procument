import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Paperclip, ChevronRight } from "lucide-react";
import { closesText, stateTone, longDate } from "./SupplierQuotations";
import SupplierShell from "./SupplierShell";
import PasswordForm from "./SupplierPasswordForm";
import { SupplierAppPrompt } from "./SupplierAppCard";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";

const greeting = () => {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Colombo" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// One plain sentence about what needs the supplier's attention.
const summaryOf = (requests, passes, inbox) => {
  if (!requests || !passes || !inbox) return " ";
  const toPrice = requests.filter((q) => q.state.can_submit && !q.state.submitted_online).length;
  const unread = inbox.filter((m) => !m.read_at).length;
  const parts = [];
  if (toPrice) parts.push(`${plural(toPrice, "quotation request is", "quotation requests are")} waiting for your prices`);
  if (passes.length) parts.push(`${plural(passes.length, "delivery has", "deliveries have")} a gate pass`);
  if (unread) parts.push(`${plural(unread, "message is", "messages are")} unread`);
  if (!parts.length) return "Nothing needs your attention right now.";
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
};

const shortDate = (d) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export default function SupplierHome() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [inbox, setInbox] = useState(null);
  const [requests, setRequests] = useState(null);
  const [passes, setPasses] = useState(null);

  const load = () =>
    supplierPortal.me().then((r) => setData(r.data)).catch((err) => {
      if (err.response?.status !== 401) setError(err.response?.data?.message || "Could not load your account.");
    });

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return;
    }
    load();
  }, []);

  useEffect(() => {
    if (data && !data.account.must_change_password) {
      supplierPortal.messages().then((r) => setInbox(r.data)).catch(() => setInbox([]));
      supplierPortal.quotations().then((r) => setRequests(r.data)).catch(() => setRequests([]));
      supplierPortal.gatePasses().then((r) => setPasses(r.data.filter((p) => p.state === "CONFIRMED"))).catch(() => setPasses([]));
    }
  }, [data]);

  if (!data) {
    return (
      <SupplierShell signedIn minimal>
        {error ? <div className="spl-alert error">{error}</div> : <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
      </SupplierShell>
    );
  }

  const { account, supplier } = data;

  if (account.must_change_password) {
    return (
      <SupplierShell signedIn minimal narrow>
        <section className="spl-card">
          <h1 className="spl-title">Choose your password</h1>
          <p className="spl-lead">You signed in with a temporary password. Choose your own password to continue.</p>
          <PasswordForm forced onDone={load} />
        </section>
      </SupplierShell>
    );
  }

  const open = requests ? requests.filter((q) => q.state.can_submit) : [];

  return (
    <SupplierShell
      signedIn
      hero={
        <>
          <p className="spl-hero-greet">{greeting()}</p>
          <h1>{supplier?.name || account.company_name}</h1>
          <p className="spl-hero-sum">{summaryOf(requests, passes, inbox)}</p>
        </>
      }
    >
      <SupplierAppPrompt />

      <div className="spl-grid">
        <div className="spl-stack">
          <section className="spl-card">
            <div className="spl-card-head">
              <h2 className="spl-h2">Quotation requests</h2>
              <Link to="/supplier/quotations" className="spl-link">See all <ChevronRight size={16} /></Link>
            </div>
            {!requests ? (
              <p className="spl-loading"><Loader2 size={16} className="spl-spin" /> Loading…</p>
            ) : open.length === 0 ? (
              <p className="spl-muted">Nothing open right now. When the university invites you to quote, it appears here.</p>
            ) : (
              <ul className="spl-q-list">
                {open.slice(0, 3).map((q) => (
                  <li key={q.job_id}>
                    <Link to={`/supplier/quotations/${q.job_id}`} className="spl-q-row">
                      <span className="spl-q-main">
                        <strong>{q.job_number}</strong>
                        <span>{closesText(q.state.closes_on)}</span>
                      </span>
                      <span className={`spl-state ${stateTone(q.state)}`}>{q.state.submitted_online ? "Sent" : "Waiting for your prices"}</span>
                      <ChevronRight size={18} className="spl-q-chev" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {passes && passes.length > 0 && (
            <section className="spl-card">
              <div className="spl-card-head">
                <h2 className="spl-h2">Gate passes</h2>
                <Link to="/supplier/deliveries" className="spl-link">See all <ChevronRight size={16} /></Link>
              </div>
              <ul className="spl-q-list">
                {passes.slice(0, 3).map((p) => (
                  <li key={p.id}>
                    <Link to={`/supplier/deliveries/${p.id}`} className="spl-q-row">
                      <span className="spl-q-main">
                        <strong>{longDate(p.delivery_date)}</strong>
                        <span>{p.pass_number}, {p.vehicles.map((v) => v.vehicle_number).join(", ")}</span>
                      </span>
                      <span className="spl-state done">Show QR</span>
                      <ChevronRight size={18} className="spl-q-chev" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="spl-stack">
          <section className="spl-card">
            <div className="spl-card-head">
              <h2 className="spl-h2">Messages</h2>
              <Link to="/supplier/messages" className="spl-link">See all <ChevronRight size={16} /></Link>
            </div>
            {!inbox ? (
              <p className="spl-loading"><Loader2 size={16} className="spl-spin" /> Loading…</p>
            ) : inbox.length === 0 ? (
              <p className="spl-muted">No messages yet. Notices and documents from the supply branch will appear here.</p>
            ) : (
              <ul className="spl-inbox compact">
                {inbox.slice(0, 3).map((m) => (
                  <li key={m.id}>
                    <Link to={`/supplier/messages/${m.id}`} className={m.read_at ? "" : "unread"}>
                      <span className="spl-inbox-top">
                        <strong>{m.subject}</strong>
                        <time>{shortDate(m.created_at)}</time>
                      </span>
                      <span className="spl-inbox-preview">{m.files > 0 && <Paperclip size={13} />} {m.preview}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </SupplierShell>
  );
}
