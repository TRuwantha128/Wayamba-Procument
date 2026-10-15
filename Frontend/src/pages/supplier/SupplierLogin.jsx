import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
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
    <SupplierShell narrow>
      <section className="spl-card">
        <h1 className="spl-title">Sign in</h1>
        <p className="spl-lead">Quotation requests, messages and delivery details from the university supply branch.</p>

        {error && <div className={`spl-alert ${errorTone}`} role="alert">{error}</div>}

        <form className="spl-form" onSubmit={submit}>
          <label className="spl-field">
            <span>Email</span>
            <input type="email" inputMode="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="spl-field">
            <span>Password</span>
            <div className="spl-pass">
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

        <div className="spl-after">
          {registrationOpen ? (
            <p>New supplier? <Link to="/supplier/register">Register your company</Link></p>
          ) : (
            <p>Need a login? Contact the university supply branch.</p>
          )}
          <p className="spl-muted">Forgot your password? Ask the supply branch to reset it.</p>
        </div>
      </section>
    </SupplierShell>
  );
}
