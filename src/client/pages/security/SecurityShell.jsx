import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "@/client/router";
import { AlertTriangle, HelpCircle, History, LogOut, ScanLine, User } from "lucide-react";
import { universityLogo as logo } from "../../assets";
import { securityGate, securitySession } from "../../api/securityEndpoints";
import "./Security.css";

const FONT = "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap";
const addFont = () => {
  if (document.head.querySelector(`link[href="${FONT}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = FONT;
  document.head.appendChild(l);
};

// ── "Are you sure?" sheet ────────────────────────────────────────────────────
let showSheet = null;
export const askSure = (opts) =>
  new Promise((resolve) => {
    if (showSheet) showSheet({ ...opts, resolve });
    else resolve(window.confirm(opts.text || opts.title));
  });

function SheetHost() {
  const [item, setItem] = useState(null);
  const cancelRef = useRef(null);
  useEffect(() => {
    showSheet = setItem;
    return () => { if (showSheet === setItem) showSheet = null; };
  }, []);
  useEffect(() => { if (item) cancelRef.current?.focus(); }, [item]);
  const close = (answer) => setItem((cur) => { cur?.resolve(answer); return null; });
  if (!item) return null;
  const Icon = item.icon === "logout" ? LogOut : item.tone === "danger" ? AlertTriangle : HelpCircle;
  return (
    <div className="sec-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && close(false)}>
      <div className={`sec-sheet ${item.tone || ""}`} role="alertdialog" aria-modal="true" aria-labelledby="sec-sheet-title">
        <span className="sec-sheet-icon"><Icon size={24} /></span>
        <h2 id="sec-sheet-title">{item.title}</h2>
        {item.text && <p>{item.text}</p>}
        <div className="sec-sheet-actions">
          <button type="button" ref={cancelRef} className="sec-btn ghost" onClick={() => close(false)}>{item.cancel || "Cancel"}</button>
          <button type="button" className={`sec-btn ${item.tone === "danger" ? "danger" : item.tone === "go" ? "go" : "primary"}`} onClick={() => close(true)}>
            {item.confirm || "Yes"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Signed-in officer ────────────────────────────────────────────────────────
let cached = null;
export const useDuty = () => {
  const navigate = useNavigate();
  const [duty, setDuty] = useState(cached);
  useEffect(() => {
    if (!securitySession.token()) {
      navigate("/security/login", { replace: true });
      return;
    }
    securityGate.me().then((r) => { cached = r.data; setDuty(r.data); }).catch(() => {});
  }, [navigate]);
  return duty;
};
export const forgetDuty = () => { cached = null; };

export const endDuty = async (navigate) => {
  const ok = await askSure({
    title: "End your duty?",
    text: "You will be signed out. The next officer signs in with the gate password and their own name.",
    confirm: "Sign out",
    tone: "danger",
    icon: "logout",
  });
  if (!ok) return;
  await securityGate.logout().catch(() => {});
  securitySession.clear();
  forgetDuty();
  navigate("/security/login", { replace: true });
};

export default function SecurityShell({ children, duty = null, auth = false }) {
  const navigate = useNavigate();
  useEffect(() => { addFont(); }, []);

  if (auth) {
    return (
      <div className="sec-page sec-auth">
        <section className="sec-auth-hero">
          <img src={logo} alt="Wayamba University of Sri Lanka crest" className="sec-auth-crest" />
          <p className="sec-auth-org">Wayamba University of Sri Lanka</p>
          <h1>Gate Security</h1>
          <p className="sec-auth-tag">Check supplier gate passes at the university gates</p>
        </section>
        <main className="sec-main sec-auth-main">{children}</main>
        <SheetHost />
      </div>
    );
  }

  return (
    <div className="sec-page">
      <header className="sec-appbar">
        <div className="sec-appbar-inner">
          <div className="sec-brand">
            <img src={logo} alt="" className="sec-crest" />
            <span className="sec-brand-text">
              <strong>{duty?.account?.gate_name || "Gate Security"}</strong>
              <span>Wayamba University of Sri Lanka</span>
            </span>
          </div>
          <nav className="sec-nav" aria-label="Gate app">
            <NavLink to="/security" end><ScanLine size={22} /><span>Scan</span></NavLink>
            <NavLink to="/security/today"><History size={22} /><span>Today</span></NavLink>
          </nav>
          <button type="button" className="sec-signout" onClick={() => endDuty(navigate)} aria-label="Sign out">
            <LogOut size={19} /><span>Sign out</span>
          </button>
        </div>
        {duty && (
          <div className="sec-duty">
            <User size={15} /> On duty: <strong>{duty.guard_name}</strong>
          </div>
        )}
      </header>
      <main className="sec-main">{children}</main>
      <SheetHost />
    </div>
  );
}
