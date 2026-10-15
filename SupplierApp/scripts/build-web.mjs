// Builds the supplier portal pages into www/ for the Android / iPhone app.
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { appDir, frontendDir, readSettings } from "./settings.mjs";

const s = readSettings();
const androidPush = fs.existsSync(path.join(appDir, "android/app/google-services.json"));
const iosPush = fs.existsSync(path.join(appDir, "ios/App/App/GoogleService-Info.plist")) && process.env.IOS_FIREBASE_READY === "1";

console.log(`Server: ${s.serverUrl}`);
console.log(`Android notifications: ${androidPush ? "yes (google-services.json found)" : "no (android/app/google-services.json missing)"}`);

if (!fs.existsSync(path.join(frontendDir, "node_modules"))) {
  const install = spawnSync("npm", ["ci"], { cwd: frontendDir, stdio: "inherit", shell: process.platform === "win32" });
  if (install.status !== 0) process.exit(install.status || 1);
}

const outDir = path.join(appDir, "www");
const result = spawnSync("npx", ["vite", "build", "--outDir", outDir, "--emptyOutDir"], {
  cwd: frontendDir,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    VITE_API_BASE_URL: `${s.serverUrl}/api`,
    VITE_SUPPLIER_APP: "1",
    VITE_APP_PUSH: androidPush ? "1" : "",
    VITE_APP_PUSH_IOS: iosPush ? "1" : "",
  },
});
if (result.status !== 0) process.exit(result.status || 1);

// The web-only files are not needed inside the app.
fs.rmSync(path.join(outDir, "supplier-sw.js"), { force: true });
console.log("Web part ready in SupplierApp/www");
