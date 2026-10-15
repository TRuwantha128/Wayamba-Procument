import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const frontendDir = path.resolve(appDir, "../Frontend");

// app-settings.json, with SERVER_URL / APP_VERSION_NAME / APP_VERSION_CODE from the environment winning.
export const readSettings = () => {
  const file = JSON.parse(fs.readFileSync(path.join(appDir, "app-settings.json"), "utf8"));
  const s = {
    ...file,
    serverUrl: process.env.SERVER_URL || file.serverUrl,
    versionName: process.env.APP_VERSION_NAME || file.versionName,
    versionCode: Number(process.env.APP_VERSION_CODE || file.versionCode),
  };
  s.serverUrl = String(s.serverUrl || "").trim().replace(/\/+$/, "").replace(/\/api$/, "");
  if (!/^https:\/\/[^/]+/.test(s.serverUrl) || /example\./.test(s.serverUrl)) {
    console.error(`\nSet "serverUrl" in SecurityApp/app-settings.json to the university server, for example https://procurement.wyb.ac.lk\n(It must start with https://. Now: "${s.serverUrl}")\n`);
    process.exit(1);
  }
  if (!Number.isInteger(s.versionCode) || s.versionCode < 1) {
    console.error("versionCode in app-settings.json must be a whole number (1, 2, 3 …). Raise it for every new release.");
    process.exit(1);
  }
  return s;
};
