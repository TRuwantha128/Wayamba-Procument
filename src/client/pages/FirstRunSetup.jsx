import { useEffect, useState } from "react";
import { useNavigate } from "@/client/router";
import { adminEndpoints } from "../api/adminEndpoints";
import Input from "../components/Input";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./AdminLogin.css";
import { universityLogo as logo } from "../assets";

export default function FirstRunSetup() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("checking");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminEndpoints
      .getSetupStatus()
      .then((res) => setStatus(res.data.needsSetup ? "needed" : "done"))
      .catch(() => setStatus("error"));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      await adminEndpoints.createFirstAdmin({ full_name: fullName, email, password });
      setStatus("created");
    } catch (err) {
      if (err.response?.status === 409) setStatus("done");
      setError(err.response?.data?.message || "Could not create the administrator.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="adm-login-page">
      <div className="adm-login-bg"></div>
      <div className="adm-login-wrapper">
        <div className="adm-login-card">
          <div className="adm-login-logo-wrap">
            <img src={logo} alt="University Logo" className="adm-login-logo" />
          </div>
          <div className="adm-login-badge">FIRST-TIME SETUP</div>
          <h1 className="adm-login-title">Welcome</h1>
          <p className="adm-login-sub">Create the first administrator account for the Procurement System.</p>
          <div className="adm-login-divider" />

          {status === "checking" && <p className="adm-login-sub">Checking the system…</p>}

          {status === "error" && (
            <Alert type="error">The server could not be reached. Check that the backend is running, then reload this page.</Alert>
          )}

          {(status === "done" || status === "created") && (
            <>
              <Alert type="success">
                {status === "created"
                  ? "Administrator created. Sign in to set up faculties, roles, users and email."
                  : "This system is already set up."}
              </Alert>
              <Button className="full-width adm-login-submit-btn" onClick={() => navigate("/admin/login")}>
                Go to Admin Sign In
              </Button>
            </>
          )}

          {status === "needed" && (
            <>
              {error && <Alert type="error">{error}</Alert>}
              <form onSubmit={submit} className="adm-login-form">
                <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="System Administrator" />
                <Input type="email" label="Admin email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="admin@university.ac.lk" />
                <Input type="password" label="Password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="At least 8 characters, letters and numbers" />
                <Input type="password" label="Confirm password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required placeholder="Type the password again" />
                <Button type="submit" disabled={saving} className="full-width adm-login-submit-btn">
                  {saving ? "Creating…" : "Create Administrator"}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
