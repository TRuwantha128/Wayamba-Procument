// Prepares the supplier app to open the Next.js system.
//
// The pages are not copied into the app any more. The app opens the supplier
// portal on the university server, so suppliers always see the current
// version and the app never has to be rebuilt when a page changes.
import fs from "fs";
import path from "path";
import { appDir, readSettings, offlinePage } from "./settings.mjs";

const s = readSettings();
const startUrl = `${s.serverUrl}/supplier`;
const host = new URL(s.serverUrl).hostname;

const androidPush = fs.existsSync(path.join(appDir, "android/app/google-services.json"));
const iosPush =
  fs.existsSync(path.join(appDir, "ios/App/App/GoogleService-Info.plist")) && process.env.IOS_FIREBASE_READY === "1";

console.log(`Server: ${s.serverUrl}`);
console.log(`Opens:  ${startUrl}`);
console.log(`Android notifications: ${androidPush ? "yes (google-services.json found)" : "no (android/app/google-services.json missing)"}`);
console.log(`iPhone notifications:  ${iosPush ? "yes" : "no"}`);
if (androidPush || iosPush) {
  console.log(
    "\nFor notifications to work, the server must be started with\n" +
      `  NEXT_PUBLIC_APP_PUSH=1${iosPush ? " NEXT_PUBLIC_APP_PUSH_IOS=1" : ""}\n` +
      "so the supplier pages know this app can receive them.\n",
  );
}

// Tell Capacitor which address to open.
const configFile = path.join(appDir, "capacitor.config.json");
const config = JSON.parse(fs.readFileSync(configFile, "utf8"));
config.server = {
  url: startUrl,
  cleartext: false,
  allowNavigation: [host],
  // Shown instead of a browser error page when the server cannot be reached.
  errorPath: "index.html",
};
fs.writeFileSync(configFile, `${JSON.stringify(config, null, 2)}\n`);

// Capacitor still copies a web folder into the native project, so keep a
// small page there for the moments the server is unreachable.
const outDir = path.join(appDir, "www");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "index.html"), offlinePage("Supplier Portal"));

console.log("Web part ready in SupplierApp/www");
