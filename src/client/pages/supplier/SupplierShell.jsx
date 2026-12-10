import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "@/client/router";
import { LogOut, Home, FileText, Truck, MessageSquare, User, Bell } from "lucide-react";
import { universityLogo as logo } from "../../assets";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";
import { setupSupplierApp, forgetThisDevice } from "./supplierApp";
import { ConfirmHost, confirmSheet } from "./SupplierConfirm";
import "./SupplierPortal.css";

// Asks first, then signs out (also turns off this phone's alerts for this company).
export const signOutSupplier = async (navigate) => {
  const ok = await confirmSheet({
    title: "Sign out?",
    text: "You will need your email and password to sign in again. Alerts stop on this phone until you sign in.",
    confirm: "Sign out",
    tone: "danger",
    icon: "logout",
  });
  if (!ok) return;
  await forgetThisDevice();
  supplierSession.clear();
  navigate("/supplier/login", { replace: true });
};

function SignedInNav({ minimal }) {
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(0);
  const [alerts, setAlerts] = useState(0);

  useEffect(() => {
    if (minimal) return undefined;
    let alive = true;
    const load = () => {
      supplierPortal.messageSummary().then((r) => alive && setUnread(r.data.unread || 0)).catch(() => {});
      supplierPortal.quotations()
        .then((r) => alive && setOpen((r.data || []).filter((q) => q.state.can_submit && !q.state.submitted_online).length))
        .catch(() => {});
      supplierPortal.notifications().then((r) => alive && setAlerts(r.data.unread || 0)).catch(() => {});
    };
    load();
    const t = setInterval(load, 60000);
    const events = ["supplier-messages-read", "supplier-quotation-sent", "supplier-notifications-read"];
    events.forEach((e) => window.addEventListener(e, load));
    return () => {
      alive = false;
      clearInterval(t);
      events.forEach((e) => window.removeEventListener(e, load));
    };
  }, [minimal]);

  return (
    <>
      {!minimal && <nav className="spl-nav" aria-label="Supplier portal">
        <NavLink to="/supplier" end><Home size={21} className="spl-nav-icon" /><span>Home</span></NavLink>
        <NavLink to="/supplier/quotations">
          <FileText size={21} className="spl-nav-icon" /><span>Quotations</span>
          {open > 0 && <span className="spl-badge" aria-label={`${open} waiting for your prices`}>{open}</span>}
        </NavLink>
        <NavLink to="/supplier/deliveries"><Truck size={21} className="spl-nav-icon" /><span>Deliveries</span></NavLink>
        <NavLink to="/supplier/messages">
          <MessageSquare size={21} className="spl-nav-icon" /><span>Messages</span>
          {unread > 0 && <span className="spl-badge" aria-label={`${unread} unread`}>{unread}</span>}
        </NavLink>
        <NavLink to="/supplier/account"><User size={21} className="spl-nav-icon" /><span>Account</span></NavLink>
      </nav>}
      {!minimal && (
        <NavLink to="/supplier/notifications" className="spl-bell" aria-label={alerts ? `Notifications, ${alerts} new` : "Notifications"}>
          <Bell size={21} />
          {alerts > 0 && <span className="spl-bell-count">{alerts > 99 ? "99+" : alerts}</span>}
        </NavLink>
      )}
      <button type="button" className="spl-signout" onClick={() => signOutSupplier(navigate)} aria-label="Sign out">
        <LogOut size={18} /> <span>Sign out</span>
      </button>
    </>
  );
}

export default function SupplierShell({ children, signedIn = false, minimal = false, narrow = false, hero = null, auth = false }) {
  useEffect(() => { setupSupplierApp(); }, []);

  // Sign-in and registration: a full blue welcome panel with the crest, the form card rises over it.
  if (auth) {
    return (
      <div className="spl-page spl-auth">
        <section className="spl-auth-hero">
          <img src={logo} alt="Wayamba University of Sri Lanka crest" className="spl-auth-crest" />
          <p className="spl-auth-org">Wayamba University of Sri Lanka</p>
          <h1>Supplier Portal</h1>
          {hero && <p className="spl-auth-tag">{hero}</p>}
        </section>
        <main className="spl-main narrow spl-auth-main">{children}</main>
        <footer className="spl-footer">Supply Branch, Wayamba University of Sri Lanka</footer>
        <ConfirmHost />
      </div>
    );
  }

  return (
    <div className="spl-page">
      <header className="spl-appbar">
        <div className="spl-appbar-inner">
          <Link to={signedIn ? "/supplier" : "/supplier/login"} className="spl-brand">
            <img src={logo} alt="" className="spl-crest" />
            <span className="spl-brand-text">
              <strong>Supplier Portal</strong>
              <span>Wayamba University of Sri Lanka</span>
            </span>
          </Link>
          {signedIn && <div className="spl-head-actions"><SignedInNav minimal={minimal} /></div>}
        </div>
      </header>
      {hero && <section className="spl-hero"><div className="spl-hero-inner">{hero}</div></section>}
      <main className={`spl-main ${narrow ? "narrow" : ""} ${hero ? "with-hero" : ""}`}>{children}</main>
      <footer className="spl-footer">Supply Branch, Wayamba University of Sri Lanka</footer>
      <ConfirmHost />
    </div>
  );
}
