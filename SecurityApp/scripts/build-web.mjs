// Builds the gate security pages into www/ for the Android / iPhone app.
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { appDir, frontendDir, readSettings } from "./settings.mjs";

const s = readSettings();
console.log(`Server: ${s.serverUrl}`);

if (!fs.existsSync(path.join(frontendDir, "node_modules"))) {
  const install = spawnSync("npm", ["ci"], { cwd: frontendDir, stdio: "inherit", shell: process.platform === "win32" });
  if (install.status !== 0) process.exit(install.status || 1);
}

const outDir = path.join(appDir, "www");
const result = spawnSync("npx", ["vite", "build", "--outDir", outDir, "--emptyOutDir"], {
  cwd: frontendDir,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, VITE_API_BASE_URL: `${s.serverUrl}/api`, VITE_SECURITY_APP: "1" },
});
if (result.status !== 0) process.exit(result.status || 1);

// The supplier web-app files are not needed inside the gate app.
fs.rmSync(path.join(outDir, "supplier-sw.js"), { force: true });
fs.rmSync(path.join(outDir, "supplier-app"), { recursive: true, force: true });
console.log("Web part ready in SecurityApp/www");
