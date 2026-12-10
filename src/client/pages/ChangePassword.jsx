import { useMemo, useState } from "react";
import { useNavigate } from "@/client/router";
import { Eye, EyeOff, KeyRound, ShieldCheck, Check, X, LogOut, Lock } from "lucide-react";
import api from "../api/client";
import { dialog } from "../utils/dialog";
import { universityLogo as logo } from "../assets";
import "./ChangePassword.css";

const STRENGTH = [
  { label: "Too weak", tone: "weak" },
  { label: "Weak", tone: "weak" },
  { label: "Fair", tone: "fair" },
  { label: "Good", tone: "good" },
  { label: "Strong", tone: "strong" },
];

function PasswordField({ id, label, value, onChange, placeholder, autoComplete, invalid }) {
  const [show, setShow] = useState(false);
  return (
    <div className="cp-field">
      <label htmlFor={id}>{label}</label>
      <div className={`cp-input-wrap${invalid ? " is-invalid" : ""}`}>
        <Lock size={16} className="cp-input-icon" />
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
        />
        <button
          type="button"
          className="cp-eye"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          tabIndex={-1}
        >
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

export default function ChangePassword({ user, setUser, forced = false }) {
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const rules = useMemo(() => [
    { label: "At least 8 characters", ok: next.length >= 8 },
    { label: "Contains a letter", ok: /[A-Za-z]/.test(next) },
    { label: "Contains a number", ok: /[0-9]/.test(next) },
    { label: "Different from current password", ok: next.length > 0 && next !== current },
    { label: "Both new passwords match", ok: confirm.length > 0 && next === confirm },
  ], [next, confirm, current]);

  const score = useMemo(() => {
    if (!next) return 0;
    let s = 0;
    if (next.length >= 8) s++;
    if (next.length >= 12) s++;
    if (/[a-z]/.test(next) && /[A-Z]/.test(next)) s++;
    if (/[^A-Za-z0-9]/.test(next)) s++;
    if (!/[0-9]/.test(next) || !/[A-Za-z]/.test(next)) s = Math.min(s, 1);
    return s;
  }, [next]);

  const allOk = rules.every((r) => r.ok) && current.length > 0;

  const submit = async (e) => {
    e.preventDefault();
    if (!allOk) return;
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/auth/change-password", {
        currentPassword: current,
        newPassword: next,
      });
      const updatedUser = { ...user, must_change_password: false };
      sessionStorage.setItem("token", res.data.token);
      sessionStorage.setItem("user", JSON.stringify(updatedUser));
      setUser(updatedUser);
      navigate("/dashboard", { replace: true });
      dialog.alert(
        "Your new password is active. Any other devices signed in with this account have been signed out.",
        { title: "Password changed", tone: "success" }
      );
    } catch (err) {
      setError(err.response?.data?.message || "Could not change your password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const signOut = () => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    setUser(null);
    navigate("/login", { replace: true });
  };

  const strength = STRENGTH[score];

  const form = (
    <form onSubmit={submit} className="cp-form" noValidate>
      {error && (
        <div className="cp-error" role="alert">
          <X size={16} /> {error}
        </div>
      )}

      <PasswordField
        id="cp-current"
        label={forced ? "Temporary password" : "Current password"}
        value={current}
        onChange={setCurrent}
        placeholder={forced ? "Password given by the administrator" : "Enter your current password"}
        autoComplete="current-password"
      />

      <PasswordField
        id="cp-new"
        label="New password"
        value={next}
        onChange={setNext}
        placeholder="Create a new password"
        autoComplete="new-password"
      />

      <div className={`cp-meter cp-meter-${next ? strength.tone : "empty"}`}>
        <div className="cp-meter-bars">
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={i <= score ? "on" : ""} />
          ))}
        </div>
        <span className="cp-meter-label">{next ? strength.label : "Password strength"}</span>
      </div>

      <PasswordField
        id="cp-confirm"
        label="Confirm new password"
        value={confirm}
        onChange={setConfirm}
        placeholder="Type the new password again"
        autoComplete="new-password"
        invalid={confirm.length > 0 && confirm !== next}
      />

      <ul className="cp-rules">
        {rules.map((r) => (
          <li key={r.label} className={r.ok ? "ok" : ""}>
            <span className="cp-rule-dot">{r.ok ? <Check size={12} strokeWidth={3} /> : null}</span>
            {r.label}
          </li>
        ))}
      </ul>

      <button type="submit" className="cp-submit" disabled={!allOk || loading}>
        {loading ? "Saving..." : forced ? "Set New Password & Continue" : "Update Password"}
      </button>
    </form>
  );

  if (forced) {
    return (
      <div className="cp-screen">
        <div className="cp-screen-card">
          <div className="cp-screen-head">
            <img src={logo} alt="University Logo" className="cp-logo" />
            <div className="cp-badge"><ShieldCheck size={26} /></div>
            <h1>Set your new password</h1>
            <p>
              Hi <strong>{user?.name || "there"}</strong>, your password was reset by the administrator.
              For your security, create your own password before continuing.
            </p>
          </div>
          <div className="cp-screen-body">
            {form}
            <button type="button" className="cp-signout" onClick={signOut}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="cp-page">
      <div className="cp-card">
        <div className="cp-card-head">
          <div className="cp-card-icon"><KeyRound size={22} /></div>
          <div>
            <h2>Change Password</h2>
            <p>{user?.email}</p>
          </div>
        </div>
        <div className="cp-card-body">
          <p className="cp-intro">
            Use a password you don't use anywhere else. After changing it, any other devices signed in with
            this account will be signed out.
          </p>
          {form}
        </div>
      </div>
    </div>
  );
}
