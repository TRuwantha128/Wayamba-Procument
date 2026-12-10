// Prepares the gate security app to open the Next.js system.
//
// The pages are not copied into the app any more. The app opens the gate
// security screens on the university server, so the guards always see the
// current version and the app never has to be rebuilt when a page changes.
import fs from "fs";
import path from "path";
import { appDir, readSettings, offlinePage } from "./settings.mjs";

const s = readSettings();
const startUrl = `${s.serverUrl}/security`;
const host = new URL(s.serverUrl).hostname;

console.log(`Server: ${s.serverUrl}`);
console.log(`Opens:  ${startUrl}`);

const configFile = path.join(appDir, "capacitor.config.json");
const config = JSON.parse(fs.readFileSync(configFile, "utf8"));
config.server = {
  url: startUrl,
  cleartext: false,
  allowNavigation: [host],
  errorPath: "index.html",
};
fs.writeFileSync(configFile, `${JSON.stringify(config, null, 2)}\n`);

const outDir = path.join(appDir, "www");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "index.html"), offlinePage("Gate Security"));

console.log("Web part ready in SecurityApp/www");
