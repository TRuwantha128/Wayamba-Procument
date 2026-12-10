import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Download, Loader2, Share, Smartphone, X } from "lucide-react";
import { supplierApi } from "../../api/supplierPortalEndpoints";
import { confirmSheet } from "./SupplierConfirm";
import {
  isNativeApp, isIos, isStandalone, canPromptInstall, onInstallChange, promptInstall,
  pushStatus, turnOnPush, turnOffPush, testPush,
} from "./supplierApp";

const PROMPT_HIDDEN = "supplierAppPromptHidden";
const isPhone = () => isIos() || /android/i.test(navigator.userAgent);

// Small reminder on Home: install the app, then turn on alerts. "Not now" hides it on this device.
export function SupplierAppPrompt() {
  const native = isNativeApp();
  const installed = native || isStandalone();
  const [canInstall, setCanInstall] = useState(canPromptInstall());
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(PROMPT_HIDDEN) === "1"; } catch { return false; }
  });

  useEffect(() => {
    if (!native && !window.isSecureContext) setStatus("needs-https");
    else pushStatus().then(setStatus).catch(() => setStatus("unsupported"));
    return onInstallChange(setCanInstall);
  }, []);

  const hide = () => {
    try { localStorage.setItem(PROMPT_HIDDEN, "1"); } catch { /* storage blocked */ }
    setHidden(true);
  };

  if (hidden || status === null || status === "needs-https") return null;
  const needInstall = !installed && (canInstall || isPhone());
  const needAlerts = installed && status === "off";
  if (!needInstall && !needAlerts) return null;

  const turnOn = async () => {
    setBusy(true);
    setError("");
    try {
      await turnOnPush();
      setHidden(true);
    } catch (err) {
      setError(err.message || "Could not turn on alerts.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="spl-app-prompt" aria-label="Supplier app">
      <span className="spl-app-icon">{needInstall ? <Smartphone size={20} /> : <Bell size={20} />}</span>
      <div className="spl-app-prompt-body">
        <strong>{needInstall ? "Use the portal as an app" : "Turn on alerts"}</strong>
        <p>
          {needInstall
            ? canInstall
              ? "Install it on this phone. It opens like an app, with the same login."
              : isIos()
                ? <>In Safari, tap <Share size={14} className="spl-inline-icon" aria-label="Share" /> Share, then <b>Add to Home Screen</b>.</>
                : <>In Chrome, open the <b>⋮</b> menu and choose <b>Install app</b>.</>
            : "Get an alert on this phone for new quotation requests, messages and gate passes."}
        </p>
        {error && <p className="spl-app-prompt-error">{error}</p>}
        {(needAlerts || canInstall) && (
          <button type="button" className="spl-btn primary" disabled={busy}
            onClick={needAlerts ? turnOn : () => promptInstall().then((ok) => ok && setHidden(true))}>
            {busy ? <Loader2 size={16} className="spl-spin" /> : needAlerts ? <Bell size={16} /> : <Download size={16} />}
            {needAlerts ? "Turn on alerts" : "Install app"}
          </button>
        )}
      </div>
      <button type="button" className="spl-app-prompt-close" onClick={hide} aria-label="Not now"><X size={18} /></button>
    </section>
  );
}

const STATUS_TEXT = {
  off: "Get an alert on this phone when a quotation request, message or gate pass arrives.",
  blocked: "Notifications are blocked for this portal. Allow them in the phone or browser settings, then open this page again.",
  "needs-install": "On iPhone, first add the portal to the Home Screen (above). Open it from the Home Screen icon, then turn on notifications here.",
  unsupported: "This browser cannot show notifications. Use Chrome on Android, or Safari on iPhone (iOS 16.4 or later).",
  "not-ready": "Notifications are not set up for the app yet. The supply branch will let you know when they are ready.",
  "needs-https": "Installing the app and notifications need a secure (https) address. Please tell the supply branch.",
};

export default function SupplierAppCard() {
  const native = isNativeApp();
  const installed = native || isStandalone();
  const [canInstall, setCanInstall] = useState(canPromptInstall());
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);

  const refresh = async () => {
    try {
      if (!native && !window.isSecureContext) return setStatus("needs-https");
      let s = await pushStatus();
      if (native && s !== "not-ready") {
        const { data } = await supplierApi.get("/supplier-portal/push/config").catch(() => ({ data: {} }));
        if (!data.app_push) s = "not-ready";
      }
      setStatus(s);
    } catch {
      setStatus("unsupported");
    }
  };

  useEffect(() => {
    refresh();
    return onInstallChange(setCanInstall);
  }, []);

  const run = async (key, fn, done) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      if (done) setMsg({ type: "success", text: done });
    } catch (err) {
      setMsg({ type: "error", text: err.response?.data?.message || err.message || "Something went wrong. Please try again." });
    } finally {
      setBusy("");
      refresh();
    }
  };

  return (
    <section className="spl-card">
      <h2 className="spl-h2">App and notifications</h2>

      {!installed && (
        <div className="spl-app-block">
          <span className="spl-app-icon"><Smartphone size={20} /></span>
          <div>
            <strong>Use the portal as an app</strong>
            {canInstall ? (
              <>
                <p>Add it to your phone's home screen. It opens like an app, with the same login.</p>
                <button type="button" className="spl-btn primary" onClick={() => run("install", promptInstall)} disabled={!!busy}>
                  <Download size={16} /> Install app
                </button>
              </>
            ) : isIos() ? (
              <p>In Safari, tap <Share size={14} className="spl-inline-icon" aria-label="Share" /> Share, then <b>Add to Home Screen</b>. Open the portal from the new icon, with the same login.</p>
            ) : (
              <p>In Chrome, open the <b>⋮</b> menu and choose <b>Install app</b> or <b>Add to Home screen</b>. Then open the portal from the new icon, with the same login.</p>
            )}
          </div>
        </div>
      )}

      <div className="spl-app-block">
        <span className={`spl-app-icon ${status === "on" ? "on" : ""}`}>{status === "on" ? <BellRing size={20} /> : <Bell size={20} />}</span>
        <div>
          <strong>Notifications {status === "on" ? "are on" : ""}</strong>
          {status === null ? (
            <p className="spl-loading"><Loader2 size={14} className="spl-spin" /> Checking…</p>
          ) : status === "on" ? (
            <>
              <p>This phone gets an alert for new quotation requests, messages and gate passes.</p>
              <div className="spl-app-actions">
                <button type="button" className="spl-btn ghost" onClick={() => run("test", testPush, "Test sent. It should appear in a few seconds.")} disabled={!!busy}>
                  {busy === "test" ? <Loader2 size={16} className="spl-spin" /> : <BellRing size={16} />} Send a test
                </button>
                <button type="button" className="spl-btn ghost" onClick={async () => {
                  const ok = await confirmSheet({
                    title: "Turn off notifications?",
                    text: "This phone will stop getting alerts for quotation requests, messages and gate passes. You can turn them on again here.",
                    confirm: "Turn off",
                    tone: "danger",
                    icon: "warning",
                  });
                  if (ok) run("off", turnOffPush, "Notifications turned off for this phone.");
                }} disabled={!!busy}>
                  {busy === "off" ? <Loader2 size={16} className="spl-spin" /> : <BellOff size={16} />} Turn off
                </button>
              </div>
            </>
          ) : status === "off" ? (
            <>
              <p>{STATUS_TEXT.off}</p>
              <button type="button" className="spl-btn primary" onClick={() => run("on", turnOnPush, "Notifications are on.")} disabled={!!busy}>
                {busy === "on" ? <Loader2 size={16} className="spl-spin" /> : <Bell size={16} />} Turn on notifications
              </button>
            </>
          ) : (
            <p>{STATUS_TEXT[status]}</p>
          )}
        </div>
      </div>

      {msg && <div className={`spl-alert ${msg.type}`} role="status">{msg.text}</div>}
    </section>
  );
}
