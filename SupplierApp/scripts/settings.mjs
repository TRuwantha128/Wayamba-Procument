import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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
    console.error(`\nSet "serverUrl" in ${path.basename(appDir)}/app-settings.json to the university server, for example https://procurement.wyb.ac.lk\n(It must start with https://. Now: "${s.serverUrl}")\n`);
    process.exit(1);
  }
  if (!Number.isInteger(s.versionCode) || s.versionCode < 1) {
    console.error("versionCode in app-settings.json must be a whole number (1, 2, 3 …). Raise it for every new release.");
    process.exit(1);
  }
  return s;
};

// The small page the app shows when the university server cannot be reached.
export const offlinePage = (title) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${title}</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
             font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
             background: #16286b; color: #fff; text-align: center; }
      h1 { font-size: 20px; margin: 0 0 10px; }
      p { margin: 0 0 22px; opacity: .85; line-height: 1.5; font-size: 15px; }
      button { font: inherit; font-weight: 600; border: 0; border-radius: 10px;
               padding: 12px 22px; background: #f5c042; color: #16286b; }
    </style>
  </head>
  <body>
    <div>
      <h1>Cannot reach the university server</h1>
      <p>Check that this phone is online, then try again.</p>
      <button type="button" onclick="location.reload()">Try again</button>
    </div>
  </body>
</html>
`;
