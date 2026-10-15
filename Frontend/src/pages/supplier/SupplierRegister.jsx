import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, CheckCircle2, KeyRound, Loader2, User } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal } from "../../api/supplierPortalEndpoints";

const EMPTY = {
  company_name: "",
  business_reg_no: "",
  category: "",
  contact_person: "",
  email: "",
  mobile_no: "",
  address: "",
  password: "",
  confirm: "",
};

export default function SupplierRegister() {
  const [status, setStatus] = useState({ loading: true, open: false, categories: [] });
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    supplierPortal
      .registrationStatus()
      .then((r) => setStatus({ loading: false, open: !!r.data.open, categories: r.data.categories || [] }))
      .catch(() => setStatus({ loading: false, open: false, categories: [], failed: true }));
  }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { confirm, ...payload } = form;
      await supplierPortal.register(payload);
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err.response?.data?.message || "Could not reach the server. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (status.loading) {
    return <SupplierShell auth><section className="spl-card"><p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p></section></SupplierShell>;
  }

  if (done) {
    return (
      <SupplierShell auth>
        <section className="spl-card spl-done">
          <CheckCircle2 size={44} className="spl-done-icon" />
          <h2 className="spl-auth-title">Registration sent</h2>
          <p className="spl-lead">
            The supply branch will check your details. You will get an email at <strong>{form.email}</strong> when your
            account is approved, then you can sign in with the password you chose.
          </p>
          <Link to="/supplier/login" className="spl-btn ghost block">Go to sign in</Link>
        </section>
      </SupplierShell>
    );
  }

  if (!status.open) {
    return (
      <SupplierShell auth>
        <section className="spl-card">
          <h2 className="spl-auth-title">Registration is closed</h2>
          <p className="spl-lead">
            {status.failed
              ? "The server could not be reached. Check your internet connection and try again."
              : "New supplier accounts are created by the university supply branch. Please contact them to get a login."}
          </p>
          <Link to="/supplier/login" className="spl-btn ghost block">Go to sign in</Link>
        </section>
      </SupplierShell>
    );
  }

  return (
    <SupplierShell auth hero="Register your company to get quotation requests from the university.">
      <section className="spl-card">
        <h2 className="spl-auth-title">Register your company</h2>
        <p className="spl-auth-sub">The supply branch checks every registration before you can sign in.</p>

        {error && <div className="spl-alert error" role="alert">{error}</div>}

        <form className="spl-form" onSubmit={submit}>
          <fieldset className="spl-group">
            <legend><span className="spl-section-icon"><Building2 size={18} /></span> Company</legend>
            <label className="spl-field">
              <span>Company name</span>
              <input value={form.company_name} onChange={set("company_name")} autoComplete="organization" required />
            </label>
            <label className="spl-field">
              <span>Business registration number <em>optional</em></span>
              <input value={form.business_reg_no} onChange={set("business_reg_no")} placeholder="e.g. PV 12345" />
            </label>
            <label className="spl-field">
              <span>What do you supply?</span>
              <select value={form.category} onChange={set("category")} required>
                <option value="">Choose…</option>
                {status.categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="spl-field">
              <span>Address <em>optional</em></span>
              <input value={form.address} onChange={set("address")} autoComplete="street-address" />
            </label>
          </fieldset>

          <fieldset className="spl-group">
            <legend><span className="spl-section-icon"><User size={18} /></span> Contact</legend>
            <label className="spl-field">
              <span>Contact person</span>
              <input value={form.contact_person} onChange={set("contact_person")} autoComplete="name" required />
            </label>
            <label className="spl-field">
              <span>Email</span>
              <input type="email" inputMode="email" value={form.email} onChange={set("email")} autoComplete="email" required />
            </label>
            <label className="spl-field">
              <span>Mobile</span>
              <input type="tel" inputMode="tel" value={form.mobile_no} onChange={set("mobile_no")} autoComplete="tel" placeholder="07X XXX XXXX" required />
            </label>
          </fieldset>

          <fieldset className="spl-group">
            <legend><span className="spl-section-icon"><KeyRound size={18} /></span> Password</legend>
            <label className="spl-field">
              <span>Password</span>
              <input type="password" value={form.password} onChange={set("password")} autoComplete="new-password" required />
              <small>At least 8 characters, with letters and numbers.</small>
            </label>
            <label className="spl-field">
              <span>Type the password again</span>
              <input type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" required />
            </label>
          </fieldset>

          <button type="submit" className="spl-btn primary block" disabled={busy}>
            {busy && <Loader2 size={18} className="spl-spin" />} {busy ? "Sending…" : "Send registration"}
          </button>
        </form>

        <div className="spl-auth-alt">
          <span>Already registered?</span>
          <Link to="/supplier/login" className="spl-btn ghost block">Sign in</Link>
        </div>
      </section>
    </SupplierShell>
  );
}
