# Gate Security App (Android and iPhone)

The security officers at the university gates use this app to check supplier gate passes.

- The **supply branch** makes one login for each gate: **Supplier Work → Security Gates → New gate login**.
  Only roles with the **SECURITY_ACCOUNTS** permission can do this (Admin → Roles).
- Several officers can share one gate login. Each officer **types their own name** every time they sign in,
  and every check, entry and exit is saved with that name and the gate.
- The officer scans the QR code on the supplier's gate pass (or types the pass number and the 6-digit gate code),
  sees whether it is valid, then taps **Let in** for each vehicle, and **Gone out** when it leaves.
- The supply branch sees all of this under **Security Gates → Gate activity** and **Officer sign-ins**.

The same pages also work in a phone browser, with no app: `https://<staff website>/security`.

**The server must use HTTPS** (`https://…`). The camera does not work on plain `http://`.


---

## How the app works now

The system is one Next.js application, so the app no longer carries a copy of
the gate screens inside it. It opens `https://<server>/security` directly.

- Guards always see the current version; a change on the server is live for the
  app straight away, with no new APK.
- The app needs the phone to be online, which it already did — every scan is
  checked against the university server.
- `npm run build:web` no longer builds pages. It writes the server address into
  `capacitor.config.json` and prepares the small "cannot reach the server"
  screen shown when the phone is offline.

---

## 1. Build the Android app on GitHub (no Android Studio needed)

1. The server address: the workflow uses, in this order,
   the address typed when you run it, the repository variable `SECURITY_APP_SERVER_URL`,
   or the supplier app's variable `SUPPLIER_APP_SERVER_URL`.
   (GitHub → repository → **Settings → Secrets and variables → Actions → Variables**.)
2. Open **Actions → Security gate app (Android) → Run workflow**.
3. After about 10 minutes, open the finished run. The APK is under **Artifacts** (`wu-gate-security-android`).
4. Send the APK to the gate phones (WhatsApp, email or a download link). On the phone, allow
   **Install unknown apps** once, install it, and allow the **camera** when the app asks.

The same optional signing-key secrets as the supplier app are used (`ANDROID_KEYSTORE_BASE64`, …).
Without them GitHub builds a **test** APK, which is fine for the gate phones.
Each run is a newer version (the version number is the run number).

## 2. On a computer with Android Studio (optional)

Set `serverUrl` in `SecurityApp/app-settings.json`, then:

```bash
cd SecurityApp
npm install
npm run apk
```

The APK is written to `SecurityApp/dist/`.

## 3. iPhone (optional)

On a Mac with Xcode: `npm install`, then `npm run ios`. An Apple Developer account (USD 99 per year) is needed to install it on phones.
For iPhones, the browser address `https://<staff website>/security` (Safari → Share → **Add to Home Screen**) is usually enough.
