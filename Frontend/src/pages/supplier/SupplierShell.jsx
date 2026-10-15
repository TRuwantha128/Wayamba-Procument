import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { LogOut, Home, FileText, Truck, MessageSquare, User } from "lucide-react";
import logo from "../../assets/1.jpeg";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";
import { setupSupplierApp, forgetThisDevice } from "./supplierApp";
import "./SupplierPortal.css";

function SignedInNav({ minimal }) {
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    if (minimal) return undefined;
    let alive = true;
    const load = () => {
      supplierPortal.messageSummary().then((r) => alive && setUnread(r.data.unread || 0)).catch(() => {});
      supplierPortal.quotations()
        .then((r) => alive && setOpen((r.data || []).filter((q) => q.state.can_submit && !q.state.submitted_online).length))
        .catch(() => {});
    };
    load();
    const t = setInterval(load, 60000);
    window.addEventListener("supplier-messages-read", load);
    window.addEventListener("supplier-quotation-sent", load);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("supplier-messages-read", load);
      window.removeEventListener("supplier-quotation-sent", load);
    };
  }, [minimal]);

  const signOut = async () => {
    await forgetThisDevice();
    supplierSession.clear();
    navigate("/supplier/login", { replace: true });
  };

  return (
    <>
      {!minimal && <nav className="spl-nav" aria-label="Supplier portal">
        <NavLink to="/supplier" end><Home size={20} className="spl-nav-icon" /><span>Home</span></NavLink>
        <NavLink to="/supplier/quotations">
          <FileText size={20} className="spl-nav-icon" /><span>Quotations</span>
          {open > 0 && <span className="spl-badge" aria-label={`${open} waiting for your prices`}>{open}</span>}
        </NavLink>
        <NavLink to="/supplier/deliveries"><Truck size={20} className="spl-nav-icon" /><span>Deliveries</span></NavLink>
        <NavLink to="/supplier/messages">
          <MessageSquare size={20} className="spl-nav-icon" /><span>Messages</span>
          {unread > 0 && <span className="spl-badge" aria-label={`${unread} unread`}>{unread}</span>}
        </NavLink>
        <NavLink to="/supplier/account"><User size={20} className="spl-nav-icon" /><span>Account</span></NavLink>
      </nav>}
      <button type="button" className="spl-signout" onClick={signOut}>
        <LogOut size={16} /> <span>Sign out</span>
      </button>
    </>
  );
}

export default function SupplierShell({ children, signedIn = false, minimal = false, narrow = false }) {
  useEffect(() => { setupSupplierApp(); }, []);
  return (
    <div className="spl-page">
      <header className="spl-letterhead">
        <div className="spl-letterhead-inner">
          <img src={logo} alt="" className="spl-crest" />
          <div className="spl-org">
            <strong>Wayamba University of Sri Lanka</strong>
            <span>Supplier Portal</span>
          </div>
          {signedIn && <div className="spl-head-actions"><SignedInNav minimal={minimal} /></div>}
        </div>
      </header>
      <main className={`spl-main ${narrow ? "narrow" : ""}`}>{children}</main>
      <footer className="spl-footer">Supply Branch, Wayamba University of Sri Lanka</footer>
    </div>
  );
}
