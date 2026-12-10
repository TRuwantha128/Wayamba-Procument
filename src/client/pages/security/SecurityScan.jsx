import { useState } from "react";
import {
  AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Keyboard, Loader2, Package,
  Phone, QrCode, ScanLine, ShieldX, Truck, XCircle,
} from "lucide-react";
import SecurityShell, { askSure, useDuty } from "./SecurityShell";
import QrScanner from "./QrScanner";
import { securityGate } from "../../api/securityEndpoints";

const day = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : "—");
const time = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

const VERDICT = {
  VALID: { title: "Valid gate pass", tone: "ok", Icon: CheckCircle2 },
  NOT_YET: { title: "Not valid today", tone: "warn", Icon: AlertTriangle },
  EXPIRED: { title: "Expired", tone: "bad", Icon: XCircle },
  CANCELLED: { title: "Cancelled", tone: "bad", Icon: ShieldX },
  NOT_APPROVED: { title: "Not approved", tone: "bad", Icon: ShieldX },
};

export default function SecurityScan() {
  const duty = useDuty();
  const [mode, setMode] = useState("home");
  const [form, setForm] = useState({ pass_number: "", verify_code: "" });
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);

  const check = async (payload) => {
    setChecking(true);
    setFailure("");
    setNotice(null);
    try {
      const res = await securityGate.check(payload);
      setResult(res.data);
      setMode("home");
      window.scrollTo({ top: 0 });
    } catch (err) {
      setFailure(err.response?.data?.message || (err.response ? "Could not check the pass." : "No connection to the server. Check the internet and try again."));
      setMode("home");
    } finally {
      setChecking(false);
    }
  };

  const typed = (e) => {
    e.preventDefault();
    check({ pass_number: form.pass_number, verify_code: form.verify_code });
  };

  const next = () => {
    setResult(null);
    setFailure("");
    setNotice(null);
    setForm({ pass_number: "", verify_code: "" });
    setMode("home");
    window.scrollTo({ top: 0 });
  };

  const move = async (v, action) => {
    const entering = action === "enter";
    const ok = await askSure(entering
      ? { title: `Let ${v.vehicle_number} in?`, text: `Check the vehicle number and the driver (${v.driver_name}${v.driver_nic ? `, NIC ${v.driver_nic}` : ""}) first.`, confirm: "Let in", tone: "go" }
      : { title: `${v.vehicle_number} going out?`, text: "Mark this vehicle as gone out of the university.", confirm: "Gone out", tone: "primary" });
    if (!ok) return;
    setBusy(v.id);
    setNotice(null);
    try {
      const res = await (entering ? securityGate.enter(result.pass.id, v.id) : securityGate.exit(result.pass.id, v.id));
      setResult(res.data);
      setNotice({ type: "success", text: `${v.vehicle_number} ${entering ? "let in" : "marked as gone out"}.` });
    } catch (err) {
      setNotice({ type: "error", text: err.response?.data?.message || "Could not save. Try again." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <SecurityShell duty={duty}>
      {result ? (
        <PassResult result={result} busy={busy} notice={notice} onMove={move} onNext={next} />
      ) : (
        <>
          {failure && (
            <section className="sec-verdict bad" role="alert">
              <XCircle size={44} />
              <div>
                <h2>Not a valid pass</h2>
                <p>{failure}</p>
              </div>
            </section>
          )}

          <section className="sec-card sec-check">
            {mode === "camera" ? (
              <QrScanner onCode={(code) => check({ code })} onClose={() => setMode("home")} />
            ) : checking ? (
              <div className="sec-checking"><Loader2 size={34} className="sec-spin" /> Checking the pass…</div>
            ) : (
              <>
                <div className="sec-check-head">
                  <span className="sec-check-icon"><QrCode size={30} /></span>
                  <div>
                    <h2>Check a gate pass</h2>
                    <p className="sec-muted">Scan the QR code on the supplier's phone or printed pass.</p>
                  </div>
                </div>
                <button type="button" className="sec-btn primary block big" onClick={() => { setFailure(""); setMode("camera"); }}>
                  <ScanLine size={22} /> Scan QR code
                </button>
                {mode !== "type" ? (
                  <button type="button" className="sec-btn ghost block" onClick={() => setMode("type")}>
                    <Keyboard size={19} /> Type pass number and code
                  </button>
                ) : (
                  <form className="sec-type" onSubmit={typed}>
                    <label className="sec-field">
                      <span>Pass number</span>
                      <div className="sec-input">
                        <input value={form.pass_number} onChange={(e) => setForm({ ...form, pass_number: e.target.value.toUpperCase() })}
                          placeholder="GP/2026/0012" autoCapitalize="characters" autoCorrect="off" required />
                      </div>
                    </label>
                    <label className="sec-field">
                      <span>Gate code (6 numbers)</span>
                      <div className="sec-input">
                        <input value={form.verify_code} onChange={(e) => setForm({ ...form, verify_code: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                          inputMode="numeric" pattern="\d{6}" placeholder="••••••" className="sec-code-input" required />
                      </div>
                    </label>
                    <div className="sec-type-actions">
                      <button type="button" className="sec-btn ghost" onClick={() => setMode("home")}>Cancel</button>
                      <button type="submit" className="sec-btn primary">Check</button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>
        </>
      )}
    </SecurityShell>
  );
}

function PassResult({ result, busy, notice, onMove, onNext }) {
  const { pass } = result;
  const v = VERDICT[result.result] || VERDICT.NOT_APPROVED;
  const valid = result.result === "VALID";
  const inside = pass.vehicles.filter((x) => x.inside).length;

  return (
    <>
      <section className={`sec-verdict ${v.tone}`} role="status">
        <v.Icon size={46} />
        <div>
          <h2>{v.title}</h2>
          <p>{result.message}</p>
        </div>
      </section>

      {notice && <div className={`sec-alert ${notice.type}`} role="status">{notice.text}</div>}

      <section className="sec-card">
        <div className="sec-pass-head">
          <div>
            <span className="sec-label">Gate pass</span>
            <strong className="sec-pass-no">{pass.pass_number}</strong>
          </div>
          {inside > 0 && <span className="sec-pill inside">{inside} inside now</span>}
        </div>
        <dl className="sec-facts">
          <dt>Supplier</dt><dd><b>{pass.supplier_name}</b></dd>
          <dt>Purchase order</dt><dd>{pass.po_number}</dd>
          <dt>Delivery day</dt><dd>{day(pass.delivery_date)}{pass.time_window ? `, ${pass.time_window}` : ""}</dd>
          <dt>Valid until</dt><dd>{day(pass.valid_until)}</dd>
          {pass.delivery_location && (<><dt>Deliver to</dt><dd>{pass.delivery_location}</dd></>)}
          {pass.notes && (<><dt>Note</dt><dd>{pass.notes}</dd></>)}
        </dl>
      </section>

      <h3 className="sec-section-title"><Truck size={18} /> Vehicles on this pass</h3>
      <div className="sec-vehicles">
        {pass.vehicles.map((x) => (
          <article key={x.id} className={`sec-vehicle ${x.inside ? "inside" : ""}`}>
            <div className="sec-vehicle-top">
              <span className="sec-plate">{x.vehicle_number}</span>
              {x.vehicle_type && <span className="sec-muted">{x.vehicle_type}</span>}
              <span className={`sec-pill ${x.inside ? "inside" : x.exited_at ? "out" : ""}`}>
                {x.inside ? "Inside" : x.exited_at ? "Gone out" : "Not entered"}
              </span>
            </div>
            <dl className="sec-facts compact">
              <dt>Driver</dt><dd><b>{x.driver_name}</b></dd>
              {x.driver_nic && (<><dt>NIC</dt><dd className="sec-mono">{x.driver_nic}</dd></>)}
              {x.driver_mobile && (<><dt>Mobile</dt><dd><a href={`tel:${x.driver_mobile}`} className="sec-tel"><Phone size={14} /> {x.driver_mobile}</a></dd></>)}
            </dl>
            {(x.entered_at || x.exited_at) && (
              <ul className="sec-moves">
                {x.entered_at && <li><ArrowDownToLine size={14} /> In {time(x.entered_at)}{x.entered_gate ? ` at ${x.entered_gate}` : ""}{x.entered_guard ? ` (${x.entered_guard})` : ""}</li>}
                {x.exited_at && <li><ArrowUpFromLine size={14} /> Out {time(x.exited_at)}{x.exited_gate ? ` at ${x.exited_gate}` : ""}{x.exited_guard ? ` (${x.exited_guard})` : ""}</li>}
              </ul>
            )}
            <div className="sec-vehicle-actions">
              {x.inside ? (
                <button type="button" className="sec-btn primary block" disabled={!!busy} onClick={() => onMove(x, "exit")}>
                  {busy === x.id ? <Loader2 size={19} className="sec-spin" /> : <ArrowUpFromLine size={19} />} Gone out
                </button>
              ) : valid ? (
                <button type="button" className="sec-btn go block" disabled={!!busy} onClick={() => onMove(x, "enter")}>
                  {busy === x.id ? <Loader2 size={19} className="sec-spin" /> : <ArrowDownToLine size={19} />} Let in
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>

      {pass.items?.length > 0 && (
        <section className="sec-card">
          <h3 className="sec-section-title flat"><Package size={18} /> Goods on this order</h3>
          <ul className="sec-items">
            {pass.items.map((i, n) => (
              <li key={n}><span>{i.name}</span><b>{i.quantity}</b></li>
            ))}
          </ul>
        </section>
      )}

      <button type="button" className="sec-btn primary block big sec-next" onClick={onNext}>
        <ScanLine size={22} /> Check next pass
      </button>
    </>
  );
}
