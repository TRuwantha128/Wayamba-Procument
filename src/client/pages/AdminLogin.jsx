import { useEffect, useState } from "react";
import { useNavigate } from "@/client/router";
import { adminEndpoints } from "../api/adminEndpoints";
import Input from "../components/Input";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./AdminLogin.css";
import { universityLogo as logo } from "../assets";

export default function AdminLogin() {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    adminEndpoints
      .getSetupStatus()
      .then((res) => { if (res.data.needsSetup) navigate("/setup", { replace: true }); })
      .catch(() => {});
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await adminEndpoints.login({ email, password });
      const { token, user } = response.data;
      sessionStorage.setItem("adminToken", token);
      sessionStorage.setItem("adminUser", JSON.stringify(user));
      navigate("/admin/dashboard");
    } catch (err) {
      setError(err.response?.data?.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="adm-login-page">
      <div className="adm-login-bg"></div>

      <div className="adm-login-wrapper">
        <div className="adm-login-card">

          {/* Logo */}
          <div className="adm-login-logo-wrap">
            <img src={logo} alt="University Logo" className="adm-login-logo" />
          </div>

          {/* Badge */}
          <div className="adm-login-badge">ADMINISTRATOR</div>

          {/* Title */}
          <h1 className="adm-login-title">Admin Control Panel</h1>
          <p className="adm-login-sub">Wayamba University Procurement System</p>

          {/* Divider */}
          <div className="adm-login-divider" />

          {error && <Alert type="error">{error}</Alert>}

          <form onSubmit={handleSubmit} className="adm-login-form">
            <Input
              type="email"
              label="Admin Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="admin@university.edu"
            />
            <Input
              type="password"
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
            />
            <Button
              type="submit"
              disabled={loading}
              className="full-width adm-login-submit-btn"
            >
              {loading ? "Signing In..." : "Sign In to Admin Panel"}
            </Button>
          </form>

          {/* Back link */}
          <div className="adm-login-footer">
            <button
              className="adm-back-btn"
              onClick={() => navigate("/login")}
            >
              ← Back to Main Portal
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}