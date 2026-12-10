import { useEffect, useRef, useState } from "react";
import { AlertTriangle, HelpCircle, LogOut } from "lucide-react";

// "Are you sure?" for the supplier portal. A sheet from the bottom on phones,
// a small dialog on larger screens.
//   const ok = await confirmSheet({ title, text, confirm: "Sign out", tone: "danger", icon: "logout" });

let show = null;

export const confirmSheet = (opts) =>
  new Promise((resolve) => {
    if (show) show({ ...opts, resolve });
    else resolve(window.confirm(opts.text || opts.title));
  });

const ICONS = { logout: LogOut, warning: AlertTriangle, question: HelpCircle };

export function ConfirmHost() {
  const [item, setItem] = useState(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    show = setItem;
    return () => {
      if (show === setItem) show = null;
    };
  }, []);

  useEffect(() => {
    if (!item) return undefined;
    cancelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [item]);

  const close = (answer) => {
    setItem((current) => {
      current?.resolve(answer);
      return null;
    });
  };

  if (!item) return null;
  const Icon = ICONS[item.icon] || (item.tone === "danger" ? AlertTriangle : HelpCircle);

  return (
    <div className="spl-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && close(false)}>
      <div className={`spl-sheet ${item.tone || ""}`} role="alertdialog" aria-modal="true" aria-labelledby="spl-sheet-title" aria-describedby="spl-sheet-text">
        <span className="spl-sheet-icon"><Icon size={22} /></span>
        <h2 id="spl-sheet-title">{item.title}</h2>
        {item.text && <p id="spl-sheet-text">{item.text}</p>}
        <div className="spl-sheet-actions">
          <button type="button" ref={cancelRef} className="spl-btn ghost" onClick={() => close(false)}>
            {item.cancel || "Cancel"}
          </button>
          <button type="button" className={`spl-btn ${item.tone === "danger" ? "danger" : "primary"}`} onClick={() => close(true)}>
            {item.confirm || "Yes"}
          </button>
        </div>
      </div>
    </div>
  );
}
