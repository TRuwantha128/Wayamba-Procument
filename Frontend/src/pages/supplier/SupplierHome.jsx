import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Truck, Loader2, KeyRound, Check, Paperclip, ChevronRight } from "lucide-react";
import { closesText, stateTone, longDate } from "./SupplierQuotations";
import SupplierShell from "./SupplierShell";
import SupplierAppCard from "./SupplierAppCard";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";

const UPCOMING = [
  { icon: Truck, title: "Invoices and delivery photos", text: "After delivering, upload the invoice and photos so the supply branch can check and accept the delivery." },
];

const shortDate = (d) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

function PasswordForm({ forced, onDone }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (next !== confirm) {
      setError("The two new passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await supplierPortal.changePassword({ current_password: current, new_password: next });
      supplierSession.save(res.data.token);
      setCurrent(""); setNext(""); setConfirm("");
      onDone();
    } catch (err) {
      setError(err.response?.data?.message || "Could not change the password. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="spl-form" onSubmit={submit}>
      {error && <div className="spl-alert error" role="alert">{error}</div>}
      <label className="spl-field">
        <span>{forced ? "Temporary password (from the supply branch)" : "Current password"}</span>
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
      </label>
      <label className="spl-field">
        <span>New password</span>
        <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
        <small>At least 8 characters, with letters and numbers.</small>
      </label>
      <label className="spl-field">
        <span>Type the new password again</span>
        <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
      </label>
      <button type="submit" className="spl-btn primary block" disabled={busy}>
        {busy && <Loader2 size={18} className="spl-spin" />} {busy ? "Saving…" : forced ? "Save password and continue" : "Change password"}
      </button>
    </form>
  );
}

export default function SupplierHome() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [contact, setContact] = useState({ contact_person: "", mobile_no: "", whatsapp_no: "", address: "" });
  const [savingContact, setSavingContact] = useState(false);
  const [contactMsg, setContactMsg] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [inbox, setInbox] = useState(null);
  const [requests, setRequests] = useState(null);
  const [passes, setPasses] = useState(null);

  const apply = (d) => {
    setData(d);
    setContact({
      contact_person: d.account.contact_person || "",
      mobile_no: d.supplier?.mobile_no || "",
      whatsapp_no: d.supplier?.whatsapp_no || "",
      address: d.supplier?.address || "",
    });
  };

  const load = () =>
    supplierPortal.me().then((r) => apply(r.data)).catch((err) => {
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

  const saveContact = async (e) => {
    e.preventDefault();
    setSavingContact(true);
    setContactMsg(null);
    try {
      const res = await supplierPortal.updateContact(contact);
      apply(res.data);
      setContactMsg({ type: "success", text: "Contact details saved." });
    } catch (err) {
      setContactMsg({ type: "error", text: err.response?.data?.message || "Could not save the contact details." });
    } finally {
      setSavingContact(false);
    }
  };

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

  return (
    <SupplierShell signedIn>
      <section className="spl-welcome">
        <h1>{supplier?.name || account.company_name}</h1>
        <p>Signed in as {account.email}</p>
      </section>

      <div className="spl-grid">
        <div className="spl-stack">
        <section className="spl-card">
          <div className="spl-card-head">
            <h2 className="spl-h2">Quotation requests</h2>
            <Link to="/supplier/quotations" className="spl-link">See all <ChevronRight size={16} /></Link>
          </div>
          {!requests ? (
            <p className="spl-loading"><Loader2 size={16} className="spl-spin" /> Loading…</p>
          ) : requests.filter((q) => q.state.can_submit).length === 0 ? (
            <p className="spl-muted">Nothing open right now. When the university invites you to quote, it appears here.</p>
          ) : (
            <ul className="spl-q-list">
              {requests.filter((q) => q.state.can_submit).slice(0, 3).map((q) => (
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

        <section className="spl-card">
          <h2 className="spl-h2">Coming to this portal</h2>
          <ul className="spl-upcoming">
            {UPCOMING.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span className="spl-upcoming-icon"><Icon size={20} /></span>
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
                <span className="spl-soon">Coming soon</span>
              </li>
            ))}
          </ul>
        </section>
        </div>

        <div className="spl-stack">
        <SupplierAppCard />

        <section className="spl-card">
          <h2 className="spl-h2">Your company</h2>
          <dl className="spl-facts">
            <dt>Company</dt><dd>{supplier?.name}</dd>
            <dt>Supplies</dt><dd>{supplier?.category}</dd>
            <dt>Email</dt><dd>{supplier?.email}</dd>
          </dl>
          <p className="spl-muted spl-note">To change the company name, category or email, contact the supply branch.</p>

          <form className="spl-form" onSubmit={saveContact}>
            {contactMsg && <div className={`spl-alert ${contactMsg.type}`}>{contactMsg.text}</div>}
            <label className="spl-field">
              <span>Contact person</span>
              <input value={contact.contact_person} onChange={(e) => setContact({ ...contact, contact_person: e.target.value })} />
            </label>
            <div className="spl-two">
              <label className="spl-field">
                <span>Mobile</span>
                <input type="tel" inputMode="tel" value={contact.mobile_no} onChange={(e) => setContact({ ...contact, mobile_no: e.target.value })} required />
              </label>
              <label className="spl-field">
                <span>WhatsApp</span>
                <input type="tel" inputMode="tel" value={contact.whatsapp_no} onChange={(e) => setContact({ ...contact, whatsapp_no: e.target.value })} />
              </label>
            </div>
            <label className="spl-field">
              <span>Address</span>
              <input value={contact.address} onChange={(e) => setContact({ ...contact, address: e.target.value })} />
            </label>
            <button type="submit" className="spl-btn ghost" disabled={savingContact}>
              {savingContact ? <Loader2 size={16} className="spl-spin" /> : <Check size={16} />} Save contact details
            </button>
          </form>
        </section>

        <section className="spl-card">
          <h2 className="spl-h2">Password</h2>
          {passwordSaved && <div className="spl-alert success">Password changed.</div>}
          {showPassword ? (
            <PasswordForm onDone={() => { setShowPassword(false); setPasswordSaved(true); }} />
          ) : (
            <button type="button" className="spl-btn ghost" onClick={() => { setShowPassword(true); setPasswordSaved(false); }}>
              <KeyRound size={16} /> Change password
            </button>
          )}
        </section>
        </div>
      </div>
    </SupplierShell>
  );
}
