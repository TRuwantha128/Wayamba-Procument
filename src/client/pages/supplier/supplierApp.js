import { supplierApi } from "../../api/supplierPortalEndpoints";

// Supplier portal as an app:
// - Web: install to the home screen (PWA) and web push notifications.
// - Android / iPhone app (Capacitor): native push through Firebase.

const ENDPOINT_KEY = "supplierPushEndpoint";

export const isNativeApp = () => !!window.Capacitor?.isNativePlatform?.();
export const nativePlatform = () => (isNativeApp() ? window.Capacitor.getPlatform() : "web");
// Set when the app is built with the Firebase files (see SupplierApp/README.md).
const appPushBuilt = () =>
  nativePlatform() === "ios" ? process.env.NEXT_PUBLIC_APP_PUSH_IOS === "1" : process.env.NEXT_PUBLIC_APP_PUSH === "1";

export const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

const savedEndpoint = {
  get: () => { try { return localStorage.getItem(ENDPOINT_KEY); } catch { return null; } },
  set: (v) => { try { v ? localStorage.setItem(ENDPOINT_KEY, v) : localStorage.removeItem(ENDPOINT_KEY); } catch { /* storage blocked */ } },
};

// ── Install (web) ─────────────────────────────────────────────────────────────
let installEvent = null;
const installListeners = new Set();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    installListeners.forEach((fn) => fn(true));
  });
  window.addEventListener("appinstalled", () => {
    installEvent = null;
    installListeners.forEach((fn) => fn(false));
  });
}
export const canPromptInstall = () => !!installEvent;
export const onInstallChange = (fn) => {
  installListeners.add(fn);
  return () => installListeners.delete(fn);
};
export const promptInstall = async () => {
  if (!installEvent) return false;
  const e = installEvent;
  installEvent = null;
  e.prompt();
  const choice = await e.userChoice.catch(() => null);
  installListeners.forEach((fn) => fn(false));
  return choice?.outcome === "accepted";
};

// ── Page setup: manifest, icons, service worker ───────────────────────────────
let setupDone = false;
const addHead = (tag, attrs) => {
  const sel = Object.entries(attrs).filter(([k]) => k === "rel" || k === "name" || k === "href").map(([k, v]) => `[${k}="${v}"]`).join("");
  if (sel && document.head.querySelector(`${tag}${sel}`)) return;
  const el = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  document.head.appendChild(el);
};

export const setupSupplierApp = () => {
  if (setupDone || typeof document === "undefined") return;
  setupDone = true;
  addHead("link", { rel: "preconnect", href: "https://fonts.googleapis.com" });
  addHead("link", { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap" });
  if (isNativeApp()) {
    listenNativePush();
    return;
  }
  addHead("link", { rel: "manifest", href: "/supplier-app/manifest.webmanifest" });
  addHead("link", { rel: "apple-touch-icon", href: "/supplier-app/apple-touch-icon.png" });
  addHead("meta", { name: "theme-color", content: "#1e3a8a" });
  addHead("meta", { name: "apple-mobile-web-app-capable", content: "yes" });
  addHead("meta", { name: "mobile-web-app-capable", content: "yes" });
  addHead("meta", { name: "apple-mobile-web-app-title", content: "WU Supplier" });
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("/supplier-sw.js", { scope: "/supplier" }).catch(() => {});
  }
};

// ── Notifications ────────────────────────────────────────────────────────────
const b64ToBytes = (b64) => {
  const s = (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};

const webSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && window.isSecureContext;

const swRegistration = async () => {
  setupSupplierApp();
  const reg = await navigator.serviceWorker.getRegistration("/supplier");
  return reg || navigator.serviceWorker.register("/supplier-sw.js", { scope: "/supplier" });
};

// status: on | off | blocked | needs-install (iPhone browser) | unsupported | not-ready (app built without push)
export const pushStatus = async () => {
  if (isNativeApp()) {
    if (!appPushBuilt()) return "not-ready";
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const perm = await PushNotifications.checkPermissions();
    if (perm.receive === "denied") return "blocked";
    return perm.receive === "granted" && savedEndpoint.get() ? "on" : "off";
  }
  if (!webSupported()) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration("/supplier");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return sub && Notification.permission === "granted" ? "on" : "off";
};

let nativeListening = false;
let nativeTokenWaiter = null;
function listenNativePush() {
  if (nativeListening || !appPushBuilt()) return;
  nativeListening = true;
  import("@capacitor/push-notifications").then(({ PushNotifications }) => {
    PushNotifications.addListener("registration", async ({ value }) => {
      const previous = savedEndpoint.get();
      if (previous && previous !== value) await supplierApi.post("/supplier-portal/push/devices/remove", { token: previous }).catch(() => {});
      if (nativeTokenWaiter || previous) {
        await supplierApi.post("/supplier-portal/push/devices", { platform: nativePlatform(), token: value }).catch(() => {});
        savedEndpoint.set(value);
      }
      nativeTokenWaiter?.resolve(value);
      nativeTokenWaiter = null;
    });
    PushNotifications.addListener("registrationError", (err) => {
      nativeTokenWaiter?.reject(new Error(err?.error || "Could not turn on notifications."));
      nativeTokenWaiter = null;
    });
    PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
      const url = notification?.data?.url;
      if (url && url.startsWith("/supplier")) window.location.assign(url);
    });
    // Refresh the token on each start when notifications are on.
    if (savedEndpoint.get()) {
      PushNotifications.checkPermissions().then((p) => p.receive === "granted" && PushNotifications.register()).catch(() => {});
    }
  }).catch(() => {});
}

export const turnOnPush = async () => {
  if (isNativeApp()) {
    if (!appPushBuilt()) throw new Error("This copy of the app was built without notifications.");
    const { PushNotifications } = await import("@capacitor/push-notifications");
    listenNativePush();
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== "granted") perm = await PushNotifications.requestPermissions();
    if (perm.receive !== "granted") throw new Error("Notifications are blocked. Allow them in the phone's Settings for this app.");
    const token = new Promise((resolve, reject) => { nativeTokenWaiter = { resolve, reject }; });
    await PushNotifications.register();
    await Promise.race([token, new Promise((_, rej) => setTimeout(() => rej(new Error("The phone did not answer. Try again.")), 20000))]);
    return;
  }
  if (!webSupported()) throw new Error("This browser cannot show notifications.");
  const { data } = await supplierApi.get("/supplier-portal/push/config");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them in the browser settings for this site.");
  const reg = await swRegistration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const key = b64ToBytes(data.web_public_key);
  if (sub) {
    const current = sub.options?.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
    if (!current || current.length !== key.length || current.some((b, i) => b !== key[i])) {
      await sub.unsubscribe().catch(() => {});
      sub = null;
    }
  }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch {
      throw new Error("This browser could not turn on notifications. Check that notifications are allowed for this site, then try again.");
    }
  }
  await supplierApi.post("/supplier-portal/push/devices", { platform: "web", subscription: sub.toJSON() });
  savedEndpoint.set(sub.endpoint);
};

export const turnOffPush = async () => {
  if (isNativeApp()) {
    const token = savedEndpoint.get();
    if (token) await supplierApi.post("/supplier-portal/push/devices/remove", { token }).catch(() => {});
    savedEndpoint.set(null);
    if (appPushBuilt()) {
      const { PushNotifications } = await import("@capacitor/push-notifications");
      await PushNotifications.unregister().catch(() => {});
    }
    return;
  }
  const reg = webSupported() ? await navigator.serviceWorker.getRegistration("/supplier") : null;
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  const endpoint = sub?.endpoint || savedEndpoint.get();
  if (endpoint) await supplierApi.post("/supplier-portal/push/devices/remove", { endpoint }).catch(() => {});
  if (sub) await sub.unsubscribe().catch(() => {});
  savedEndpoint.set(null);
};

export const testPush = () => supplierApi.post("/supplier-portal/push/test", { endpoint: savedEndpoint.get() || "" });

// Called before sign out, so the next person on this phone does not get this company's notifications.
export const forgetThisDevice = async () => {
  const endpoint = savedEndpoint.get();
  if (!endpoint) return;
  await Promise.race([turnOffPush().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
};

// ── Files in the phone app ────────────────────────────────────────────────────
// A phone app cannot open a downloaded file in a new tab, so it saves the file
// and opens the phone's "Open with / Share" sheet.
export const openFileInApp = async (blob, name) => {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
  const data = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(new Error("The file could not be read."));
    r.readAsDataURL(blob);
  });
  const safe = String(name || "file").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 120);
  const saved = await Filesystem.writeFile({ path: `files/${Date.now()}-${safe}`, data, directory: Directory.Cache, recursive: true });
  await Share.share({ title: safe, files: [saved.uri] });
};
