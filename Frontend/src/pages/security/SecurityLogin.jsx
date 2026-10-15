import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DoorOpen, Eye, EyeOff, Loader2, Lock, LogIn, User } from "lucide-react";
import SecurityShell, { forgetDuty } from "./SecurityShell";
import { securityGate, securitySession } from "../../api/securityEndpoints";

const LAST_GATE = "securityLastUsername";

export default function SecurityLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState(() => {
    try { return localStorage.getItem(LAST_GATE) || ""; } catch { return ""; }
  });
  const [password, setPassword] = useState("");
  const [guardName, setGuardName] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (securitySession.token()) navigate("/security", { replace: true });
  }, [navigate]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await securityGate.login({ username: username.trim().toLowerCase(), password, guard_name: guardName });
      securitySession.save(res.data.token);
      try { localStorage.setItem(LAST_GATE, username.trim().toLowerCase()); } catch { /* storage blocked */ }
      forgetDuty();
      navigate("/security", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || (err.response ? "Could not sign in." : "No connection to the server. Check the internet and try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SecurityShell auth>
      <form className="sec-card sec-login" onSubmit={submit}>
        <h2>Start duty</h2>
        <p className="sec-muted">Use the gate login from the supply branch, then type <b>your own name</b>.</p>
        {error && <div className="sec-alert error" role="alert">{error}</div>}

        <label className="sec-field">
          <span>Gate username</span>
          <div className="sec-input">
            <DoorOpen size={19} />
            <input value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
              autoCapitalize="none" autoCorrect="off" autoComplete="username" placeholder="maingate" required />
          </div>
        </label>

        <label className="sec-field">
          <span>Password</span>
          <div className="sec-input">
            <Lock size={19} />
            <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password" required />
            <button type="button" className="sec-eye" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </label>

        <label className="sec-field sec-field-name">
          <span>Your name (officer on duty now)</span>
          <div className="sec-input">
            <User size={19} />
            <input value={guardName} onChange={(e) => setGuardName(e.target.value)} autoComplete="off"
              autoCapitalize="words" placeholder="e.g. K. M. Perera" maxLength={80} required />
          </div>
          <small>Every gate check is saved with this name.</small>
        </label>

        <button type="submit" className="sec-btn primary block big" disabled={busy}>
          {busy ? <Loader2 size={20} className="sec-spin" /> : <LogIn size={20} />} Sign in
        </button>
      </form>
    </SecurityShell>
  );
}
