import logo from "../../assets/1.jpeg";
import "./SupplierPortal.css";

export default function SupplierShell({ children, actions, narrow = false }) {
  return (
    <div className="spl-page">
      <header className="spl-letterhead">
        <div className="spl-letterhead-inner">
          <img src={logo} alt="" className="spl-crest" />
          <div className="spl-org">
            <strong>Wayamba University of Sri Lanka</strong>
            <span>Supplier Portal</span>
          </div>
          {actions && <div className="spl-head-actions">{actions}</div>}
        </div>
      </header>
      <main className={`spl-main ${narrow ? "narrow" : ""}`}>{children}</main>
      <footer className="spl-footer">Supply Branch, Wayamba University of Sri Lanka</footer>
    </div>
  );
}
