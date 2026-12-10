import { AlertCircle, AlertTriangle, CheckCircle, Info } from "lucide-react";
import "./components.css";

export default function Alert({ type = "info", children }) {
  const icons = {
    error: <AlertCircle size={18} />,
    danger: <AlertCircle size={18} />,
    warning: <AlertTriangle size={18} />,
    success: <CheckCircle size={18} />,
    info: <Info size={18} />,
  };

  return (
    <div className={`alert alert-${type}`}>
      {icons[type] || icons.info}
      <div>{children}</div>
    </div>
  );
}
