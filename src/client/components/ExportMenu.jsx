import { useState, useEffect, useRef } from "react";
import { Download, FileSpreadsheet, Printer, ChevronDown } from "lucide-react";

export default function ExportMenu({ count, onExcel, onPrint, disabled, busy }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const run = (fn) => { setOpen(false); fn(); };

  return (
    <div className="xm" ref={ref}>
      <button className="ar-btn" onClick={() => setOpen(!open)} disabled={disabled || busy} aria-haspopup="menu" aria-expanded={open}>
        <Download size={15} /> {busy ? "Preparing…" : "Export"} <ChevronDown size={14} />
      </button>
      {open && (
        <div className="xm-menu" role="menu">
          <div className="xm-note">{count} {count === 1 ? "row" : "rows"} with the current filters</div>
          <button role="menuitem" onClick={() => run(onExcel)}>
            <span className="xm-ic excel"><FileSpreadsheet size={16} /></span>
            <span><strong>Excel spreadsheet</strong><small>Opens in Excel or Google Sheets (.csv)</small></span>
          </button>
          <button role="menuitem" onClick={() => run(onPrint)}>
            <span className="xm-ic print"><Printer size={16} /></span>
            <span><strong>Print or save as PDF</strong><small>Clean A4 report for meetings and files</small></span>
          </button>
        </div>
      )}
    </div>
  );
}
