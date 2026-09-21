// SendReminderButton.jsx
// Add this component anywhere a user needs to see their account is pending.
// For example, render it in your Dashboard.jsx when user.status === 'pending'

import { useState } from "react";
import { adminEndpoints } from "../api/adminEndpoints";
import { dialog } from "../utils/dialog";

export default function SendReminderButton() {
  const [sent,    setSent]    = useState(false);
  const [loading, setLoading] = useState(false);

  const send = async () => {
    setLoading(true);
    try {
      await adminEndpoints.sendReminder("Please approve my account");
      setSent(true);
    } catch {
      dialog.alert("Could not send reminder. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div style={{ background: "var(--success-bg)", border: "1px solid var(--success-border)", borderRadius: 8, padding: "12px 16px", fontSize: 14, color: "var(--success)", marginTop: 16 }}>
        ✅ Your reminder has been sent to the administrator. Please wait for approval.
      </div>
    );
  }

  return (
    <div style={{ background: "var(--warning-bg)", border: "1px solid var(--warning-border)", borderRadius: 8, padding: "14px 18px", marginTop: 16 }}>
      <p style={{ fontSize: 14, color: "var(--gray-600)", margin: "0 0 10px" }}>
        ⏳ Your account is pending administrator approval. You cannot access full system features until approved.
      </p>
      <button
        onClick={send}
        disabled={loading}
        style={{ background: "var(--navy-700)", color: "var(--white)", border: "none", borderRadius: 7, padding: "8px 18px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
      >
        {loading ? "Sending..." : "📨 Send Reminder to Admin"}
      </button>
    </div>
  );
}
