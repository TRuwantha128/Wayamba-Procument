// SendReminderButton.jsx
// Add this component anywhere a user needs to see their account is pending.
// For example, render it in your Dashboard.jsx when user.status === 'pending'

import { useState } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

export default function SendReminderButton() {
  const [sent,    setSent]    = useState(false);
  const [loading, setLoading] = useState(false);

  const send = async () => {
    setLoading(true);
    try {
      await adminEndpoints.sendReminder("Please approve my account");
      setSent(true);
    } catch {
      alert("Could not send reminder. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div style={{ background: "#e8f8f0", border: "1px solid #a9dfbf", borderRadius: 8, padding: "12px 16px", fontSize: 14, color: "#1e8449", marginTop: 16 }}>
        ✅ Your reminder has been sent to the administrator. Please wait for approval.
      </div>
    );
  }

  return (
    <div style={{ background: "#fff8e1", border: "1px solid #ffe082", borderRadius: 8, padding: "14px 18px", marginTop: 16 }}>
      <p style={{ fontSize: 14, color: "#795548", margin: "0 0 10px" }}>
        ⏳ Your account is pending administrator approval. You cannot access full system features until approved.
      </p>
      <button
        onClick={send}
        disabled={loading}
        style={{ background: "#0f3460", color: "#fff", border: "none", borderRadius: 7, padding: "8px 18px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
      >
        {loading ? "Sending..." : "📨 Send Reminder to Admin"}
      </button>
    </div>
  );
}
