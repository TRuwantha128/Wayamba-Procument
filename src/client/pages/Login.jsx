import { useEffect, useState } from "react";
import { useNavigate, Link, useLocation } from "@/client/router";
import api from "../api/client";
import Input from "../components/Input";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./Auth.css";
import { universityLogo as logo } from "../assets";
import { KeyRound, ArrowLeft, MailCheck } from "lucide-react";

export default function Login({ setUser }) {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [reminderSent, setReminderSent] = useState(false);
  const [view, setView]         = useState("login");
  const [resetEmail, setResetEmail] = useState("");
  const [resetNote, setResetNote]   = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError]     = useState("");
  const [lockUntil, setLockUntil]       = useState(0);
  const [now, setNow]                   = useState(Date.now());
  const navigate = useNavigate();

  const lockSeconds = lockUntil ? Math.max(0, Math.ceil((lockUntil - now) / 1000)) : 0;
  const lockClock = `${Math.floor(lockSeconds / 60)}:${String(lockSeconds % 60).padStart(2, "0")}`;

  useEffect(() => {
    if (!lockUntil) return undefined;
    const t = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= lockUntil) {
        setLockUntil(0);
        setError("");
      }
    }, 1000);
    return () => clearInterval(t);
  }, [lockUntil]);
  const location = useLocation();

  const registerMessage = location.state?.message || "";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setIsPending(false);
    setLoading(true);
    try {
      const response = await api.post("/auth/login", { email, password });
      const { token, user } = response.data;
      sessionStorage.setItem("token", token);
      sessionStorage.setItem("user", JSON.stringify(user));
      setUser(user);
      setTimeout(() => navigate(user.must_change_password ? "/change-password" : "/dashboard"), 500);
    } catch (err) {
      const message = err.response?.data?.message || "Login failed. Please try again.";
      const retryAfter = Number(err.response?.data?.retryAfter || err.response?.headers?.["retry-after"]);
      if (err.response?.status === 429 && retryAfter > 0) {
        setNow(Date.now());
        setLockUntil(Date.now() + retryAfter * 1000);
        setError("");
        return;
      }
      if (err.response?.status === 403 && message.includes("pending")) {
        setIsPending(true);
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const sendReminder = async () => {
    try {
      await api.post("/admin/reminders", {
        message: `Please approve my account. Email: ${email}`,
      });
      setReminderSent(true);
    } catch {
      setReminderSent(true);
    }
  };

  const openForgot = () => {
    setResetEmail(email);
    setResetNote("");
    setResetError("");
    setView("forgot");
  };

  const submitForgot = async (e) => {
    e.preventDefault();
    setResetError("");
    setResetLoading(true);
    try {
      await api.post("/auth/forgot-password", { email: resetEmail, note: resetNote });
      setView("forgot-sent");
    } catch (err) {
      setResetError(err.response?.data?.message || "Could not send your request. Please try again.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-background"></div>

      <button
        className="admin-panel-entry-btn"
        onClick={() => navigate("/admin/login")}
      >
        ⚙ Admin Panel
      </button>

      <div className="auth-content">
        <div className="auth-card">
          <div className="auth-header">
            <div className="header-icon">
              <img src={logo} alt="University Logo" className="auth-logo" />
            </div>
            <h1>Procurement Portal</h1>
            <p>Wayamba University Purchase Management System</p>
          </div>

          {view === "forgot" && (
            <div className="fp-panel">
              <div className="fp-icon"><KeyRound size={22} /></div>
              <h2 className="fp-title">Forgot your password?</h2>
              <p className="fp-text">
                Enter your account email. The system administrator will verify your request and give you a
                temporary password. You will set your own password after signing in with it.
              </p>
              {resetError && <Alert type="error">{resetError}</Alert>}
              <form onSubmit={submitForgot}>
                <Input
                  type="email"
                  label="Email Address"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  required
                  placeholder="your.email@university.edu"
                />
                <div className="form-group">
                  <label>Message to administrator (optional)</label>
                  <textarea
                    value={resetNote}
                    onChange={(e) => setResetNote(e.target.value)}
                    maxLength={300}
                    rows={3}
                    placeholder="e.g. I am the new Head of Department and took over this account"
                  />
                </div>
                <Button type="submit" disabled={resetLoading} className="full-width">
                  {resetLoading ? "Sending..." : "Send Request"}
                </Button>
              </form>
              <button type="button" className="fp-back" onClick={() => setView("login")}>
                <ArrowLeft size={15} /> Back to sign in
              </button>
            </div>
          )}

          {view === "forgot-sent" && (
            <div className="fp-panel fp-sent">
              <div className="fp-icon fp-icon-success"><MailCheck size={24} /></div>
              <h2 className="fp-title">Request sent</h2>
              <p className="fp-text">
                If <strong>{resetEmail}</strong> belongs to an account, the administrator has been notified.
                They will contact you with a temporary password.
              </p>
              <ol className="fp-steps">
                <li>Get your temporary password from the administrator.</li>
                <li>Sign in with it.</li>
                <li>Create your own new password.</li>
              </ol>
              <button type="button" className="fp-back" onClick={() => setView("login")}>
                <ArrowLeft size={15} /> Back to sign in
              </button>
            </div>
          )}

          {view === "login" && (<>
          {registerMessage && <Alert type="success">{registerMessage}</Alert>}
          {error && <Alert type="error">{error}</Alert>}
          {lockSeconds > 0 && (
            <Alert type="error">
              Too many failed sign-in attempts. You can try again in <strong>{lockClock}</strong>.
            </Alert>
          )}

          {isPending && (
            <div className="pending-reminder-box">
              {reminderSent ? (
                <p className="reminder-sent">✅ Reminder sent to admin successfully.</p>
              ) : (
                <button className="reminder-btn" onClick={sendReminder}>
                  📩 Send reminder to Admin
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <Input
              type="email"
              label="Email Address"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (lockUntil) setLockUntil(0); }}
              required
              placeholder="your.email@university.edu"
            />
            <Input
              type="password"
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
            />
            <div className="fp-link-row">
              <button type="button" className="fp-link" onClick={openForgot}>Forgot password?</button>
            </div>
            <Button type="submit" disabled={loading || lockSeconds > 0} className="full-width">
              {loading ? "Signing In..." : lockSeconds > 0 ? `Try again in ${lockClock}` : "Sign In"}
            </Button>
          </form>

          <div className="auth-footer">
            <p>
              Don't have an account?{" "}
              <Link to="/register">Create one here</Link>
            </p>
          </div>
          </>)}
        </div>
      </div>
    </div>
  );
}