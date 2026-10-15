// Builds the Android app file (APK) into SupplierApp/dist/.
// Signed release build when android/keystore.properties exists, otherwise a debug build.
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { appDir, readSettings } from "./settings.mjs";

const s = readSettings();
const androidDir = path.join(appDir, "android");
const release = fs.existsSync(path.join(androidDir, "keystore.properties"));
const task = release ? "assembleRelease" : "assembleDebug";
const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew";

const result = spawnSync(gradlew, [task, "--no-daemon"], {
  cwd: androidDir,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, APP_VERSION_NAME: s.versionName, APP_VERSION_CODE: String(s.versionCode) },
});
if (result.status !== 0) process.exit(result.status || 1);

const kind = release ? "release" : "debug";
const from = path.join(androidDir, `app/build/outputs/apk/${kind}/app-${kind}.apk`);
const distDir = path.join(appDir, "dist");
fs.mkdirSync(distDir, { recursive: true });
const to = path.join(distDir, `wu-gate-security-${s.versionName}${release ? "" : "-test"}.apk`);
fs.copyFileSync(from, to);
console.log(`\nAndroid app ready: ${to}${release ? "" : "\n(Test build. For the gate phones, a signing key is better: see README.md)"}`);
