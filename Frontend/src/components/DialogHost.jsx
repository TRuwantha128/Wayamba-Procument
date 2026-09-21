import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Info, XCircle } from "lucide-react";
import { dialog } from "../utils/dialog";
import "./DialogHost.css";

const ICONS = {
  danger: XCircle,
  warning: AlertTriangle,
  success: CheckCircle2,
  info: Info,
  primary: HelpCircle,
};

const DEFAULT_TITLES = {
  confirm: { danger: "Are you sure?", warning: "Please confirm", success: "Please confirm", primary: "Please confirm", info: "Please confirm" },
  alert: { danger: "Something went wrong", warning: "Heads up", success: "Done", primary: "Notice", info: "Notice" },
};

export default function DialogHost() {
  const [queue, setQueue] = useState([]);
  const confirmRef = useRef(null);
  const current = queue[0];

  useEffect(() => dialog.subscribe((item) => setQueue((q) => [...q, item])), []);

  useEffect(() => {
    if (!current) return undefined;
    confirmRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") close(current.kind === "alert");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  if (!current) return null;

  function close(result) {
    current.resolve(current.kind === "confirm" ? result : undefined);
    setQueue((q) => q.slice(1));
  }

  const isConfirm = current.kind === "confirm";
  const tone = current.tone || (isConfirm ? "primary" : "info");
  const Icon = current.icon || ICONS[tone] || Info;
  const title = current.title || DEFAULT_TITLES[current.kind][tone];

  return (
    <div className="dlg-overlay" onMouseDown={() => close(false)}>
      <div
        className={`dlg dlg-${tone}${current.className ? ` ${current.className}` : ""}`}
        role={isConfirm ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={`dlg-title-${current.id}`}
        aria-describedby={`dlg-msg-${current.id}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="dlg-icon"><Icon size={24} /></div>
        <div className="dlg-body">
          <h3 id={`dlg-title-${current.id}`}>{title}</h3>
          <p id={`dlg-msg-${current.id}`}>{current.message}</p>
        </div>
        <div className="dlg-actions">
          {isConfirm && (
            <button type="button" className="dlg-btn dlg-btn-ghost" onClick={() => close(false)}>
              {current.cancelText || "Cancel"}
            </button>
          )}
          <button
            type="button"
            ref={confirmRef}
            className={`dlg-btn dlg-btn-${tone}`}
            onClick={() => close(true)}
          >
            {isConfirm ? current.confirmText || "Confirm" : current.confirmText || "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
