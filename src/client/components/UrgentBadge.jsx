import { Zap } from "lucide-react";
import { isUrgentRequest } from "../utils/urgency";
import "./UrgentBadge.css";

export default function UrgentBadge({ request, force = false, detailed = false, onDark = false, className = "" }) {
  if (!force && !isUrgentRequest(request)) return null;
  const classes = ["urgent-badge", detailed && "is-detailed", onDark && "on-dark", className]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={classes} title="Urgent — single quotation route">
      <span className="urgent-badge-icon">
        <Zap size={detailed ? 13 : 11} strokeWidth={2.5} fill="currentColor" />
      </span>
      {detailed ? "Urgent · Single Quotation" : "Urgent"}
    </span>
  );
}

export function UrgentReason({ request, className = "" }) {
  if (!isUrgentRequest(request) || !request.urgency_justification) return null;
  return (
    <div className={`urgent-reason ${className}`.trim()}>
      <span className="urgent-reason-label">
        <Zap size={13} strokeWidth={2.5} fill="currentColor" />
        Why this is urgent
      </span>
      <p>{request.urgency_justification}</p>
    </div>
  );
}
