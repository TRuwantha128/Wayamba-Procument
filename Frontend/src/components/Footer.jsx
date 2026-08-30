export default function Footer() {
  return (
    <footer className="app-footer">
      <div className="app-footer-inner">
        <div className="app-footer-brand">
          <span className="app-footer-title">Procurement System</span>
          <span className="app-footer-sub">Wayamba University of Sri Lanka</span>
        </div>
        <span className="app-footer-copy">
  &copy;&nbsp;{new Date().getFullYear()}&nbsp;All rights reserved
</span>
      </div>
    </footer>
  );
}