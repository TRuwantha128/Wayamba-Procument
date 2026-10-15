import { useState } from "react";
import { Loader2 } from "lucide-react";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";

export default function PasswordForm({ forced, onDone }) {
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
