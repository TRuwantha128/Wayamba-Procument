import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, KeyRound, Loader2, LogOut } from "lucide-react";
import SupplierShell from "./SupplierShell";
import SupplierAppCard from "./SupplierAppCard";
import PasswordForm from "./SupplierPasswordForm";
import { forgetThisDevice } from "./supplierApp";
import { supplierPortal, supplierSession } from "../../api/supplierPortalEndpoints";

export default function SupplierAccount() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [contact, setContact] = useState({ contact_person: "", mobile_no: "", whatsapp_no: "", address: "" });
  const [savingContact, setSavingContact] = useState(false);
  const [contactMsg, setContactMsg] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);

  const apply = (d) => {
    setData(d);
    setContact({
      contact_person: d.account.contact_person || "",
      mobile_no: d.supplier?.mobile_no || "",
      whatsapp_no: d.supplier?.whatsapp_no || "",
      address: d.supplier?.address || "",
    });
  };

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return;
    }
    supplierPortal.me()
      .then((r) => (r.data.account.must_change_password ? navigate("/supplier", { replace: true }) : apply(r.data)))
      .catch((err) => {
        if (err.response?.status !== 401) setError(err.response?.data?.message || "Could not load your account.");
      });
  }, []);

  const saveContact = async (e) => {
    e.preventDefault();
    setSavingContact(true);
    setContactMsg(null);
    try {
      const res = await supplierPortal.updateContact(contact);
      apply(res.data);
      setContactMsg({ type: "success", text: "Contact details saved." });
    } catch (err) {
      setContactMsg({ type: "error", text: err.response?.data?.message || "Could not save the contact details." });
    } finally {
      setSavingContact(false);
    }
  };

  const signOut = async () => {
    await forgetThisDevice();
    supplierSession.clear();
    navigate("/supplier/login", { replace: true });
  };

  if (!data) {
    return (
      <SupplierShell signedIn>
        {error ? <div className="spl-alert error">{error}</div> : <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
      </SupplierShell>
    );
  }

  const { account, supplier } = data;

  return (
    <SupplierShell signedIn>
      <section className="spl-welcome">
        <h1>Account</h1>
        <p>Signed in as {account.email}</p>
      </section>

      <div className="spl-grid">
        <div className="spl-stack">
          <section className="spl-card">
            <h2 className="spl-h2">Your company</h2>
            <dl className="spl-facts">
              <dt>Company</dt><dd>{supplier?.name}</dd>
              <dt>Supplies</dt><dd>{supplier?.category}</dd>
              <dt>Email</dt><dd>{supplier?.email}</dd>
            </dl>
            <p className="spl-muted spl-note">To change the company name, category or email, contact the supply branch.</p>

            <form className="spl-form" onSubmit={saveContact}>
              {contactMsg && <div className={`spl-alert ${contactMsg.type}`}>{contactMsg.text}</div>}
              <label className="spl-field">
                <span>Contact person</span>
                <input value={contact.contact_person} onChange={(e) => setContact({ ...contact, contact_person: e.target.value })} />
              </label>
              <div className="spl-two">
                <label className="spl-field">
                  <span>Mobile</span>
                  <input type="tel" inputMode="tel" value={contact.mobile_no} onChange={(e) => setContact({ ...contact, mobile_no: e.target.value })} required />
                </label>
                <label className="spl-field">
                  <span>WhatsApp</span>
                  <input type="tel" inputMode="tel" value={contact.whatsapp_no} onChange={(e) => setContact({ ...contact, whatsapp_no: e.target.value })} />
                </label>
              </div>
              <label className="spl-field">
                <span>Address</span>
                <input value={contact.address} onChange={(e) => setContact({ ...contact, address: e.target.value })} />
              </label>
              <button type="submit" className="spl-btn ghost" disabled={savingContact}>
                {savingContact ? <Loader2 size={16} className="spl-spin" /> : <Check size={16} />} Save contact details
              </button>
            </form>
          </section>
        </div>

        <div className="spl-stack">
          <SupplierAppCard />

          <section className="spl-card">
            <h2 className="spl-h2">Password</h2>
            {passwordSaved && <div className="spl-alert success">Password changed.</div>}
            {showPassword ? (
              <PasswordForm onDone={() => { setShowPassword(false); setPasswordSaved(true); }} />
            ) : (
              <button type="button" className="spl-btn ghost" onClick={() => { setShowPassword(true); setPasswordSaved(false); }}>
                <KeyRound size={16} /> Change password
              </button>
            )}
          </section>

          <button type="button" className="spl-btn ghost block spl-account-signout" onClick={signOut}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </div>
    </SupplierShell>
  );
}
