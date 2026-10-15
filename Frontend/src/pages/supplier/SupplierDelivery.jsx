import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";
import { longDate } from "./SupplierQuotations";
import { PASS_STATE } from "./SupplierDeliveries";
import { isNativeApp } from "./supplierApp";

export default function SupplierDelivery() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [pass, setPass] = useState(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return undefined;
    }
    let url = "";
    supplierPortal.gatePass(id)
      .then(async (r) => {
        setPass(r.data);
        if (r.data.state === "CONFIRMED") {
          const res = await supplierPortal.gatePassQr(id);
          url = URL.createObjectURL(res.data);
          setQr(url);
        }
      })
      .catch((err) => {
        if (err.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") navigate("/supplier", { replace: true });
        else setError(err.response?.data?.message || "Could not open this gate pass.");
      });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id]);

  const st = pass ? PASS_STATE[pass.state] || { label: pass.state, tone: "closed" } : null;
  const usable = pass?.state === "CONFIRMED";

  return (
    <SupplierShell signedIn>
      <Link to="/supplier/deliveries" className="spl-back spl-noprint"><ArrowLeft size={16} /> Deliveries</Link>
      {error && <div className="spl-alert error">{error}</div>}
      {!pass && !error && <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
      {pass && (
        <div className="spl-pass-wrap">
          <article className={`spl-gatepass ${usable ? "" : "void"}`}>
            <header className="spl-pass-head">
              <span>Delivery gate pass</span>
              <span className={`spl-state ${st.tone}`}>{st.label}</span>
            </header>

            {usable ? (
              <div className="spl-pass-qr">
                {qr ? <img src={qr} alt={`QR code for gate pass ${pass.pass_number}`} /> : <Loader2 size={24} className="spl-spin" />}
              </div>
            ) : (
              <div className="spl-pass-void">
                {pass.state === "CANCELLED"
                  ? `This gate pass was cancelled${pass.cancel_reason ? `: ${pass.cancel_reason}` : "."} Contact the supply branch before delivering.`
                  : "This gate pass has expired. Contact the supply branch for a new one."}
              </div>
            )}

            <div className="spl-pass-number">{pass.pass_number}</div>
            {usable && pass.verify_code && (
              <div className="spl-pass-code">
                <span>Gate code</span>
                <strong>{pass.verify_code.split("").join(" ")}</strong>
              </div>
            )}

            <dl className="spl-pass-facts">
              <dt>Date</dt>
              <dd>{longDate(pass.delivery_date)}{pass.time_window ? `, ${pass.time_window}` : ""}</dd>
              {pass.valid_until !== pass.delivery_date && (<><dt>Valid until</dt><dd>{longDate(pass.valid_until)}</dd></>)}
              <dt>Deliver to</dt>
              <dd>{pass.delivery_location || "—"}</dd>
              <dt>Order</dt>
              <dd>{pass.po_number}</dd>
            </dl>

            <div className="spl-pass-section">
              <h2>Vehicles allowed</h2>
              <ul className="spl-pass-vehicles">
                {pass.vehicles.map((v) => (
                  <li key={v.id}>
                    <span className="spl-plate">{v.vehicle_number}</span>
                    <span>{v.driver_name}{v.driver_nic ? `, NIC ${v.driver_nic}` : ""}</span>
                  </li>
                ))}
              </ul>
            </div>

            {pass.items?.length > 0 && (
              <div className="spl-pass-section">
                <h2>Goods</h2>
                <ul className="spl-pass-items">
                  {pass.items.map((it, i) => <li key={i}><span>{it.name}</span><span>{it.quantity}</span></li>)}
                </ul>
              </div>
            )}

            {pass.notes && <p className="spl-pass-notes">{pass.notes}</p>}
          </article>

          {usable && (
            <div className="spl-pass-help spl-noprint">
              <p>Show the QR code to the security officer at the main gate. If it cannot be scanned, give the pass number and the gate code.</p>
              <p>Only the vehicles listed can enter, and only until {longDate(pass.valid_until)}. To change a vehicle or driver, contact the supply branch.</p>
              {!isNativeApp() && <button type="button" className="spl-btn ghost" onClick={() => window.print()}><Printer size={16} /> Print the pass</button>}
            </div>
          )}
        </div>
      )}
    </SupplierShell>
  );
}
