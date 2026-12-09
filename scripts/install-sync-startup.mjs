import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const isUninstall = process.argv.includes("--uninstall");
const port = Number(process.env.SYNC_BRIDGE_PORT || "4789");
const healthUrl = `http://127.0.0.1:${port}/health`;

function stopExistingBridge() {
  spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*sync-bridge*' -or $_.CommandLine -like '*sync:bridge*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
    ],
    { stdio: "ignore" }
  );
}

if (process.platform !== "win32") {
  console.log(
    "[Xelboard] Windows Startup registration is only supported on Windows. Run `npm run sync:bridge` on macOS/Linux."
  );
  process.exit(0);
}

const appData = process.env.APPDATA;
if (!appData) {
  console.error("[ERROR] APPDATA environment variable is not set.");
  process.exit(1);
}

const startupDir = path.join(
  appData,
  "Microsoft",
  "Windows",
  "Start Menu",
  "Programs",
  "Startup"
);
const vbsPath = path.join(startupDir, "Xelboard-Sync-Bridge.vbs");

if (isUninstall) {
  stopExistingBridge();
  if (fs.existsSync(vbsPath)) {
    fs.unlinkSync(vbsPath);
    console.log(`[OK] Removed Windows Startup auto-sync: ${vbsPath}`);
  } else {
    console.log("[OK] Windows Startup auto-sync is not currently installed.");
  }
  process.exit(0);
}

const cmdPath = path.resolve(process.cwd(), "scripts", "run-bridge-hidden.cmd");
if (!fs.existsSync(cmdPath)) {
  console.error(`[ERROR] Missing launcher helper: ${cmdPath}`);
  process.exit(1);
}

fs.mkdirSync(startupDir, { recursive: true });
const escapedCmdPath = cmdPath.replace(/"/g, '""');
const vbsContent = [
  'Set WshShell = CreateObject("WScript.Shell")',
  `WshShell.Run """${escapedCmdPath}""", 0, False`,
  "",
].join("\r\n");

fs.writeFileSync(vbsPath, vbsContent, "utf8");
console.log(`[OK] Registered Windows Startup entry: ${vbsPath}`);

async function isBridgeHealthy() {
  try {
    const res = await fetch(healthUrl, { signal: AbortSignal.timeout(400) });
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  if (await isBridgeHealthy()) {
    stopExistingBridge();
    await new Promise((r) => setTimeout(r, 600));
  }

  const child = spawn("wscript.exe", [vbsPath], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();

  for (let attempt = 0; attempt < 10; attempt++) {
    await new Promise((r) => setTimeout(r, 500));
    if (await isBridgeHealthy()) {
      console.log(
        "[OK] Background sync bridge is running silently and enabled on Windows startup."
      );
      return;
    }
  }

  console.warn(
    `[WARN] Startup entry saved, but ${healthUrl} did not respond within 5s. It will auto-start on next Windows sign-in.`
  );
}

main().catch((err) => {
  console.error("[ERROR] Failed to start background sync bridge:", err);
  process.exit(1);
});
