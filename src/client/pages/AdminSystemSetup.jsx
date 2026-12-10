import { useEffect, useState } from "react";
import { adminEndpoints } from "../api/adminEndpoints";
import "./AdminSystemSetup.css";

const PRESETS = {
  gmail: { label: "Gmail / Google Workspace", host: "smtp.gmail.com", port: 465, security: "ssl" },
  outlook: { label: "Outlook / Microsoft 365", host: "smtp.office365.com", port: 587, security: "starttls" },
  custom: { label: "Other (university mail server)", host: "", port: 587, security: "starttls" },
};

const EMPTY = {
  enabled: false,
  host: "",
  port: 587,
  security: "starttls",
  username: "",
  password: "",
  from_name: "",
  from_email: "",
  reply_to: "",
};

const presetFor = (s) => {
  if (s.host === PRESETS.gmail.host) return "gmail";
  if (s.host === PRESETS.outlook.host) return "outlook";
  return "custom";
};

function PushSettingsCard() {
  const [s, setS] = useState(null);
  const [file, setFile] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);

  const apply = (x) => {
    setS(x);
    setEnabled(!!x.fcm_enabled);
    setFile(null);
  };

  useEffect(() => {
    adminEndpoints.getPushSettings()
      .then((r) => apply(r.data.settings))
      .catch((err) => setMsg({ type: "error", text: err.response?.data?.message || "Could not load the notification settings." }));
  }, []);

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      setFile({ name: f.name, text: String(reader.result || "") });
      setEnabled(true);
    };
    reader.readAsText(f);
  };

  const save = async (extra = {}) => {
    setBusy("save");
    setMsg(null);
    try {
      const res = await adminEndpoints.savePushSettings({ fcm_enabled: enabled, ...(file ? { service_account: file.text } : {}), ...extra });
      apply(res.data.settings);
      setMsg({ type: "success", text: extra.remove_service_account ? "Firebase account removed." : "Notification settings saved." });
    } catch (err) {
      setMsg({ type: "error", text: err.response?.data?.message || "Could not save the notification settings." });
    } finally {
      setBusy("");
    }
  };

  const test = async () => {
    setBusy("test");
    setMsg(null);
    try {
      const res = await adminEndpoints.testPushSettings();
      setMsg({ type: "success", text: res.data.message });
    } catch (err) {
      setMsg({ type: "error", text: err.response?.data?.message || "Firebase test failed." });
    } finally {
      setBusy("");
    }
  };

  if (!s) return <div className="adm-card">{msg ? <div className={`adm-setting-msg ${msg.type}`}>{msg.text}</div> : "Loading…"}</div>;

  return (
    <div className="adm-card">
      <div className="adm-panel-header">
        <h3>Supplier App Notifications</h3>
        <span className={`sys-chip ${s.web_ready ? "on" : "off"}`}>{s.web_ready ? "Browser alerts on" : "Not ready"}</span>
      </div>
      <p className="adm-setting-intro">
        Suppliers get a phone alert for quotation requests, messages and gate passes. In the browser and the installed web app
        (Android and iPhone) this works by itself, with nothing to set up. Only the Android / iPhone app needs a free Firebase
        account, added here.
      </p>

      {msg && <div className={`adm-setting-msg ${msg.type}`}>{msg.text}</div>}
      {s.has_fcm_key && !s.fcm_key_readable && (
        <div className="adm-setting-msg error">The saved Firebase key can no longer be read because the server secret changed. Add the file again.</div>
      )}

      <dl className="sys-info">
        <dt>Phones with alerts on</dt>
        <dd>Browser / web app: {s.devices.web} · Android app: {s.devices.android} · iPhone app: {s.devices.ios}</dd>
        <dt>Firebase project</dt>
        <dd>{s.fcm_project_id ? <><span className="sys-mono">{s.fcm_project_id}</span> ({s.fcm_client_email})</> : "Not added"}</dd>
      </dl>

      <div className="sys-form">
        <label className="sys-file">
          Firebase service account file (.json)
          <input type="file" accept=".json,application/json" onChange={pickFile} />
          <span className="sys-hint">
            {file ? `Selected: ${file.name}. Press Save.` : "Firebase console → Project settings → Service accounts → Generate new private key."}
          </span>
        </label>

        <label className="sys-enable">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={!s.has_fcm_key && !file} />
          Send alerts to the Android / iPhone app
        </label>

        <div className="sys-actions">
          <button type="button" className="adm-btn adm-btn-primary" onClick={() => save()} disabled={!!busy}>
            {busy === "save" ? "Saving…" : "Save"}
          </button>
          {s.has_fcm_key && (
            <>
              <button type="button" className="adm-btn adm-btn-gray" onClick={test} disabled={!!busy}>
                {busy === "test" ? "Checking…" : "Test Firebase"}
              </button>
              <button type="button" className="adm-btn adm-btn-gray" onClick={() => save({ remove_service_account: true, fcm_enabled: false })} disabled={!!busy}>
                Remove
              </button>
            </>
          )}
        </div>
        <p className="sys-hint">The steps to build the Android app are in SupplierApp/README.md.</p>
      </div>
    </div>
  );
}

export default function AdminSystemSetup() {
  const [form, setForm] = useState(EMPTY);
  const [meta, setMeta] = useState({ has_password: false, password_readable: true, updated_at: null });
  const [preset, setPreset] = useState("custom");
  const [clearPassword, setClearPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [testing, setTesting] = useState(false);
  const [mailMsg, setMailMsg] = useState(null);

  const [info, setInfo] = useState(null);
  const [storageBusy, setStorageBusy] = useState(false);
  const [storageMsg, setStorageMsg] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [mail, sys] = await Promise.all([adminEndpoints.getMailSettings(), adminEndpoints.getSystemInfo()]);
        applySettings(mail.data.settings);
        setInfo(sys.data);
      } catch (err) {
        setMailMsg({ type: "error", text: err.response?.data?.message || "Could not load the settings." });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const applySettings = (s) => {
    setForm({
      enabled: !!s.enabled,
      host: s.host || "",
      port: s.port || 587,
      security: s.security || "starttls",
      username: s.username || "",
      password: "",
      from_name: s.from_name || "",
      from_email: s.from_email || "",
      reply_to: s.reply_to || "",
    });
    setMeta({ has_password: s.has_password, password_readable: s.password_readable, updated_at: s.updated_at });
    setPreset(presetFor(s));
    setClearPassword(false);
  };

  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const choosePreset = (key) => {
    setPreset(key);
    const p = PRESETS[key];
    setForm((f) => ({ ...f, host: key === "custom" ? f.host : p.host, port: p.port, security: p.security }));
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMailMsg(null);
    try {
      const res = await adminEndpoints.saveMailSettings({ ...form, clear_password: clearPassword });
      applySettings(res.data.settings);
      setMailMsg({ type: "success", text: "Email settings saved." });
    } catch (err) {
      setMailMsg({ type: "error", text: err.response?.data?.message || "Could not save the email settings." });
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    setMailMsg(null);
    try {
      await adminEndpoints.sendTestMail(testTo);
      setMailMsg({ type: "success", text: `Test email sent to ${testTo}. Check the inbox (and spam folder).` });
    } catch (err) {
      setMailMsg({ type: "error", text: err.response?.data?.message || "The test email could not be sent." });
    } finally {
      setTesting(false);
    }
  };

  const checkStorage = async () => {
    setStorageBusy(true);
    setStorageMsg(null);
    try {
      const res = await adminEndpoints.testStorage();
      setStorageMsg({ type: "success", text: `Storage is working (${res.data.driver === "s3" ? "cloud bucket" : "server folder"}).` });
    } catch (err) {
      setStorageMsg({ type: "error", text: err.response?.data?.message || "Storage test failed." });
    } finally {
      setStorageBusy(false);
    }
  };

  if (loading) return <div className="adm-card">Loading settings…</div>;

  const isS3 = info?.storage?.driver === "s3";

  return (
    <div className="sys-setup">
      <div className="adm-card">
        <div className="adm-panel-header">
          <h3>Email Account</h3>
          <span className={`sys-chip ${form.enabled ? "on" : "off"}`}>{form.enabled ? "Sending on" : "Sending off"}</span>
        </div>
        <p className="adm-setting-intro">
          The account the system sends emails from. Use an office account (for example procurement@your-university), not a
          personal one. When a staff member sends something, replies go back to that staff member's own email.
        </p>

        {mailMsg && <div className={`adm-setting-msg ${mailMsg.type}`}>{mailMsg.text}</div>}
        {meta.has_password && !meta.password_readable && (
          <div className="adm-setting-msg error">
            The saved password can no longer be read because the server secret changed. Enter the password again and save.
          </div>
        )}

        <form className="sys-form" onSubmit={save}>
          <div className="sys-presets">
            {Object.entries(PRESETS).map(([key, p]) => (
              <button
                type="button"
                key={key}
                className={`sys-preset ${preset === key ? "active" : ""}`}
                onClick={() => choosePreset(key)}
              >
                {p.label}
              </button>
            ))}
          </div>

          {preset === "gmail" && (
            <p className="sys-hint">
              Gmail needs an <strong>App Password</strong>: turn on 2-Step Verification in the Google account, then create an
              App Password under Security and paste it below. The normal Gmail password will not work.
            </p>
          )}

          <div className="sys-grid">
            <label>
              Mail server (SMTP host)
              <input value={form.host} onChange={set("host")} placeholder="smtp.example.com" />
            </label>
            <label>
              Port
              <input type="number" min="1" max="65535" value={form.port} onChange={set("port")} />
            </label>
            <label>
              Security
              <select value={form.security} onChange={set("security")}>
                <option value="ssl">SSL (usually port 465)</option>
                <option value="starttls">STARTTLS (usually port 587)</option>
                <option value="none">None (internal server only)</option>
              </select>
            </label>
            <label>
              Username
              <input value={form.username} onChange={set("username")} placeholder="Usually the full email address" autoComplete="off" />
            </label>
            <label>
              <span className="sys-label-row">
                Password {meta.has_password && !clearPassword && <span className="sys-saved">saved</span>}
              </span>
              <input
                type="password"
                value={form.password}
                onChange={set("password")}
                placeholder={meta.has_password ? "Leave blank to keep the saved password" : "Password or App Password"}
                autoComplete="new-password"
                disabled={clearPassword}
              />
              {meta.has_password && (
                <span className="sys-inline-check">
                  <input type="checkbox" checked={clearPassword} onChange={(e) => setClearPassword(e.target.checked)} />
                  Remove saved password
                </span>
              )}
            </label>
            <label>
              Sender name
              <input value={form.from_name} onChange={set("from_name")} placeholder="University Procurement" />
            </label>
            <label>
              Sender email
              <input type="email" value={form.from_email} onChange={set("from_email")} placeholder="procurement@university.ac.lk" />
            </label>
            <label>
              Default reply-to (optional)
              <input type="email" value={form.reply_to} onChange={set("reply_to")} placeholder="Supply branch office email" />
            </label>
          </div>

          <label className="sys-enable">
            <input type="checkbox" checked={form.enabled} onChange={set("enabled")} />
            Send emails from the system
          </label>

          <div className="sys-actions">
            <button type="submit" className="adm-btn adm-btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
            <div className="sys-test">
              <input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Send a test to…" />
              <button type="button" className="adm-btn adm-btn-gray" onClick={sendTest} disabled={testing || !testTo}>
                {testing ? "Sending…" : "Send test"}
              </button>
            </div>
          </div>
          <p className="sys-hint">The test uses the saved settings, so save first.</p>
        </form>
      </div>

      <div className="adm-card">
        <div className="adm-panel-header">
          <h3>File Storage</h3>
          <span className="sys-chip on">{isS3 ? "Cloud bucket" : "Server folder"}</span>
        </div>
        <p className="adm-setting-intro">
          Where quotations, attachments, invoices and photos are kept. This is set in the server's .env file
          (STORAGE_DRIVER) by whoever installs the system.
        </p>
        {storageMsg && <div className={`adm-setting-msg ${storageMsg.type}`}>{storageMsg.text}</div>}
        <dl className="sys-info">
          <dt>Type</dt>
          <dd>{isS3 ? "S3-compatible bucket (Supabase Storage, MinIO, AWS S3…)" : "Folder on this server"}</dd>
          <dt>Location</dt>
          <dd className="sys-mono">{info?.storage?.location || "—"}</dd>
          <dt>Server time zone</dt>
          <dd>{info?.timezone || "—"}</dd>
          <dt>Node.js</dt>
          <dd>{info?.node || "—"}</dd>
        </dl>
        {!isS3 && (
          <p className="sys-hint">
            Make sure this folder is on a permanent disk and is included in backups (Backup &amp; Recovery).
          </p>
        )}
        <button type="button" className="adm-btn adm-btn-gray" onClick={checkStorage} disabled={storageBusy}>
          {storageBusy ? "Checking…" : "Test storage"}
        </button>
      </div>

      <PushSettingsCard />
    </div>
  );
}
