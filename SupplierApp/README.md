# Supplier App (Android and iPhone)

Suppliers can use the portal in three ways, all with the **same login**:

| Way | How the supplier gets it | Notifications | Cost |
|---|---|---|---|
| Website | Open `https://<server>/supplier` in any browser | Android Chrome, computers | Free |
| Installed web app | On that page: **Install app** (Android) or **Share → Add to Home Screen** (iPhone) | Android, and iPhone with iOS 16.4 or later | Free |
| Android app (APK) | Built from this folder, shared as a file or put on Google Play | Yes, after Firebase is added (step 3) | Free (Google Play: USD 25 once) |
| iPhone app | Built from this folder on a Mac | Needs the extra iPhone steps (step 6) | Apple Developer USD 99 per year |

The installed web app is enough for most suppliers, on both Android and iPhone. The apps below are optional.

**The server must have HTTPS** (`https://…`). Installing, notifications and the apps do not work on plain `http://`.
See section 6 of `INSTALL.md`.

---

## How the app works now

The system is one Next.js application, so the app no longer carries a copy of
the supplier pages inside it. It opens `https://<server>/supplier` directly.

What this means for you:

- Suppliers always see the current version. A change to a page is live for the
  app as soon as the server is updated — no new APK, no new release.
- The app needs the phone to be online. It already did, because every screen
  reads live data from the university server.
- `npm run build:web` no longer builds pages. It writes the server address
  into `capacitor.config.json` and prepares the small "cannot reach the
  server" screen the app shows when the phone is offline.
- **For notifications**, start the server with `NEXT_PUBLIC_APP_PUSH=1` (and
  `NEXT_PUBLIC_APP_PUSH_IOS=1` once the iPhone Firebase steps are done), so the
  supplier pages know they are running inside the app. Without it the app
  reports "this copy of the app was built without notifications".


---

## 1. Set the server address

Edit `SupplierApp/app-settings.json`:

```json
{
  "serverUrl": "https://procurement.wyb.ac.lk",
  "versionName": "1.0.0",
  "versionCode": 1
}
```

For every new release, raise `versionCode` (2, 3, …) and change `versionName`. Phones will not install an update with the same or a lower `versionCode`.

---

## 2. Build the Android app

### Option A: GitHub builds it (no Android Studio needed)

1. On GitHub, open the repository → **Settings → Secrets and variables → Actions → Variables** → **New repository variable**:
   `SUPPLIER_APP_SERVER_URL` = `https://procurement.wyb.ac.lk`
2. Open **Actions → Supplier app (Android) → Run workflow**.
3. After about 10 minutes, open the finished run. The APK is under **Artifacts** (`wu-supplier-android`).

Optional secrets (same page, **Secrets** tab):

| Secret | What it is |
|---|---|
| `GOOGLE_SERVICES_JSON` | The whole text of `google-services.json` (step 3), for notifications |
| `ANDROID_KEYSTORE_BASE64` | The signing key file (step 4) as base64 |
| `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Its passwords and alias |

Without a signing key, GitHub builds a **test** APK (fine for trying it, but not for Google Play, and each build has a different key).
On GitHub Actions, the app's `versionCode` is the run number, so each run is a newer version.

### Option B: on a computer with Android Studio

Install [Node.js 22](https://nodejs.org) and [Android Studio](https://developer.android.com/studio) (it brings Java and the Android SDK).
Open the `SupplierApp/android` folder in Android Studio once, so it sets up the SDK. Then:

```bash
cd SupplierApp
npm install
npm run apk
```

The APK is written to `SupplierApp/dist/`. `npm run android` opens the project in Android Studio instead (to run it on a phone with a USB cable).

### Giving the APK to suppliers

- Put it on Google Play (one-time USD 25 developer account), or
- send the file (email, WhatsApp, or a download link). On the phone they allow **Install unknown apps** for the browser or file manager once.

---

## 3. Notifications for the Android app (Firebase, free)

The installed web app needs none of this. Only the Android / iPhone app uses Google Firebase.

1. Go to <https://console.firebase.google.com> with a university Google account → **Add project** (Analytics can be turned off).
2. **Add app → Android**, package name: `lk.ac.wyb.supplier`. Download **google-services.json**.
   - Building on a computer: put it in `SupplierApp/android/app/google-services.json`.
   - Building on GitHub: paste its text into the `GOOGLE_SERVICES_JSON` secret.
3. In Firebase: **Project settings → Service accounts → Generate new private key**. A `.json` file downloads.
4. In the procurement system: **Admin → Email & Storage → Supplier App Notifications**: choose that file, tick
   **Send alerts to the Android / iPhone app**, **Save**, then **Test Firebase**.
5. Build the APK again (step 2). In the app, the supplier opens **Home → App and notifications → Turn on notifications**.

Keep the service account file private. It is stored encrypted in the database.

---

## 4. Signing key (for real releases)

Make it once and **keep it safe** (with its passwords). Every update must be signed with the same key, or phones will not update the app.

```bash
keytool -genkeypair -v -keystore release.jks -alias wu-supplier -keyalg RSA -keysize 2048 -validity 10000
```

Building on a computer: put `release.jks` in `SupplierApp/android/` and create `SupplierApp/android/keystore.properties`:

```
storeFile=release.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=wu-supplier
keyPassword=YOUR_KEY_PASSWORD
```

Building on GitHub: convert it to base64 (`base64 -w0 release.jks` on Linux, or
`[Convert]::ToBase64String([IO.File]::ReadAllBytes("release.jks"))` in PowerShell) and save it in the `ANDROID_KEYSTORE_BASE64` secret,
with the passwords and alias in the other three secrets.

These files are in `.gitignore`. Never commit them.

---

## 5. Changing the app

The app shows the same supplier pages as the website (`Frontend/src/pages/supplier`). After changing those pages, build the app again.
Name and icon: `android/app/src/main/res` (Android) and `ios/App/App/Assets.xcassets` (iPhone).

---

## 6. iPhone app (when the university has an Apple Developer account)

Needs a Mac with Xcode and an Apple Developer account (USD 99 per year). Until then, iPhone users use the installed web app,
which works the same and gets notifications on iOS 16.4 or later.

```bash
cd SupplierApp
npm install
npm run ios
```

In Xcode: choose the team under **Signing & Capabilities**, add the **Push Notifications** capability, then **Product → Archive** to send it to the App Store.

iPhone app notifications need Firebase on iPhone as well: in Firebase add an **iOS app** (bundle ID `lk.ac.wyb.supplier`),
upload the Apple **APNs key** in Firebase (Project settings → Cloud Messaging), put `GoogleService-Info.plist` in `ios/App/App/`,
add the Firebase Messaging package in Xcode and send the Firebase token to the app (see the Capacitor guide
"Push Notifications – Firebase"). Then build with `IOS_FIREBASE_READY=1 npm run ios`.
