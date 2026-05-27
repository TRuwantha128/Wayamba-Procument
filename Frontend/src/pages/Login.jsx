import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import api from "../api/client";
import Input from "../components/Input";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./Auth.css";
import logo from "../assets/1.jpeg";

export default function Login({ setUser }) {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [reminderSent, setReminderSent] = useState(false);
  const navigate = useNavigate();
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
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      setUser(user);
      setTimeout(() => navigate("/dashboard"), 500);
    } catch (err) {
      const message = err.response?.data?.message || "Login failed. Please try again.";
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

          {registerMessage && <Alert type="success">{registerMessage}</Alert>}
          {error && <Alert type="error">{error}</Alert>}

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
              onChange={(e) => setEmail(e.target.value)}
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
            <Button type="submit" disabled={loading} className="full-width">
              {loading ? "Signing In..." : "Sign In"}
            </Button>
          </form>

          <div className="auth-footer">
            <p>
              Don't have an account?{" "}
              <Link to="/register">Create one here</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}