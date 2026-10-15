import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Eye, EyeOff, FileText, Loader2, Lock, Mail, QrCode, UserPlus } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";

export default function SupplierLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [errorTone, setErrorTone] = useState("error");
  const [busy, setBusy] = useState(false);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [lockUntil, setLockUntil] = useState(0);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (supplierSession.token()) navigate("/supplier", { replace: true });
    supplierPortal.registrationStatus().then((r) => setRegistrationOpen(!!r.data.open)).catch(() => {});
  }, [navigate]);

  useEffect(() => {
    if (!lockUntil) return undefined;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= lockUntil) setLockUntil(0);
    }, 1000);
    return () => clearInterval(t);
  }, [lockUntil]);

  const lockSeconds = lockUntil ? Math.max(0, Math.ceil((lockUntil - now) / 1000)) : 0;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await supplierPortal.login({ email: email.trim(), password });
      supplierSession.save(res.data.token);
      navigate("/supplier", { replace: true });
    } catch (err) {
      const retryAfter = Number(err.response?.data?.retryAfter);
      if (err.response?.status === 429 && retryAfter > 0) {
        setNow(Date.now());
        setLockUntil(Date.now() + retryAfter * 1000);
      }
      setErrorTone(err.response?.status === 403 ? "info" : "error");
      setError(err.response?.data?.message || "Could not reach the server. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SupplierShell auth hero="Quotation requests, messages and gate passes from the university supply branch.">
      <section className="spl-card">
        <h2 className="spl-auth-title">Welcome back</h2>
        <p className="spl-auth-sub">Sign in with the email the supply branch has for your company.</p>

        {error && <div className={`spl-alert ${errorTone}`} role="alert">{error}</div>}

        <form className="spl-form" onSubmit={submit}>
          <label className="spl-field">
            <span>Email</span>
            <div className="spl-input-icon">
              <Mail size={18} aria-hidden="true" />
              <input type="email" inputMode="email" autoComplete="username" placeholder="you@company.lk" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
          </label>
          <label className="spl-field">
            <span>Password</span>
            <div className="spl-pass spl-input-icon">
              <Lock size={18} aria-hidden="true" />
              <input type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          <button type="submit" className="spl-btn primary block" disabled={busy || lockSeconds > 0}>
            {busy ? <Loader2 size={18} className="spl-spin" /> : null}
            {lockSeconds > 0
              ? `Try again in ${Math.floor(lockSeconds / 60)}:${String(lockSeconds % 60).padStart(2, "0")}`
              : busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="spl-auth-help">Forgot your password? Ask the supply branch to reset it.</p>

        <div className="spl-auth-alt">
          {registrationOpen ? (
            <>
              <span>New supplier?</span>
              <Link to="/supplier/register" className="spl-btn ghost block"><UserPlus size={18} /> Register your company</Link>
            </>
          ) : (
            <span>Need a login? Contact the university supply branch.</span>
          )}
        </div>
      </section>

      <ul className="spl-features" aria-label="What you can do here">
        <li><span className="spl-feature-icon"><FileText size={20} /></span>Send quotations online</li>
        <li><span className="spl-feature-icon"><QrCode size={20} /></span>Gate pass QR code</li>
        <li><span className="spl-feature-icon"><Bell size={20} /></span>Alerts on your phone</li>
      </ul>
    </SupplierShell>
  );
}
