/**
 * Lightweight loopback HTTP bridge (127.0.0.1:4789) for Xelboard cloud Refresh.
 * Lets the browser Refresh button trigger local Futu OpenD launch + sync
 * without exposing broker credentials outside this machine.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

function ensureWindowsToolPaths() {
  if (process.platform !== "win32") return;
  const current = process.env.PATH || "";
  const extraDirs: string[] = [];

  const programFiles = process.env.ProgramFiles;
  const programFilesX86 = process.env["ProgramFiles(x86)"];
  const localAppData = process.env.LOCALAPPDATA;
  const appData = process.env.APPDATA;

  for (const dir of [
    programFiles && path.join(programFiles, "nodejs"),
    appData && path.join(appData, "npm"),
    programFilesX86 && path.join(programFilesX86, "nodejs"),
    localAppData && path.join(localAppData, "Programs", "nodejs"),
  ]) {
    if (dir && fs.existsSync(dir)) extraDirs.push(dir);
  }

  if (localAppData) {
    const pyBase = path.join(localAppData, "Programs", "Python");
    if (fs.existsSync(pyBase)) {
      const pyEntries = fs
        .readdirSync(pyBase, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && /^Python3/i.test(entry.name))
        .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
      for (const entry of pyEntries) {
        const pyDir = path.join(pyBase, entry.name);
        extraDirs.push(pyDir, path.join(pyDir, "Scripts"));
      }
    }
  }

  if (extraDirs.length > 0) {
    process.env.PATH = current ? `${current};${extraDirs.join(";")}` : extraDirs.join(";");
  }
}

ensureWindowsToolPaths();

const PORT = Number(process.env.SYNC_BRIDGE_PORT || "4789");
const HOST = "127.0.0.1";

const allowedOrigins = new Set(
  [
    "https://xelboard.vercel.app",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    process.env.JOURNAL_APP_URL?.trim().replace(/\/+$/, ""),
  ].filter((v): v is string => Boolean(v))
);

let activeSync: Promise<{ ok: boolean; synced: boolean; message: string }> | null =
  null;

async function runFutuSync(): Promise<{
  ok: boolean;
  synced: boolean;
  message: string;
}> {
  const tsxBin = path.join(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsx.cmd" : "tsx"
  );

  try {
    const { stdout, stderr } = await execFileAsync(
      tsxBin,
      ["scripts/sync-brokers.ts", "--broker=futu"],
      {
        cwd: process.cwd(),
        timeout: 45_000,
        shell: process.platform === "win32",
      }
    );

    const futuLines = `${stdout}\n${stderr}`
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith("[Futu]"));

    const syncedLine = futuLines.find((l) => l.startsWith("[Futu] Synced Futu:"));
    if (syncedLine) {
      return {
        ok: true,
        synced: true,
        message: syncedLine.replace(/^\[Futu\]\s*/, ""),
      };
    }

    const stderrLines = stderr
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const diagLine =
      futuLines.find((l) => l.startsWith("[Futu] Sync failed:")) ||
      stderrLines.find((l) => /ModuleNotFoundError:|Error:/i.test(l)) ||
      futuLines.find((l) => !l.includes("Python sync exited with code")) ||
      stderrLines.find((l) => !l.startsWith("[Futu] Python sync exited")) ||
      futuLines[futuLines.length - 1];

    const message =
      diagLine?.replace(/^\[Futu\]\s*/, "") ||
      "Futu OpenD started — complete login in OpenD and click Refresh again.";
    return {
      ok: true,
      synced: false,
      message,
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Local Futu sync failed.";
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const concise =
      lines.find((l) => /^Error:/i.test(l) || /\[Futu\]/.test(l)) ||
      lines[0] ||
      "Local Futu sync failed.";
    return {
      ok: false,
      synced: false,
      message: concise.slice(0, 180),
    };
  }
}

function setCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse) {
  const origin = req.headers.origin?.replace(/\/+$/, "");
  if (
    origin &&
    (allowedOrigins.has(origin) || origin.endsWith(".vercel.app"))
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Private-Network", "true");
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const urlPath = (req.url || "/").split("?")[0];

  if (req.method === "GET" && urlPath === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "xelboard-sync-bridge" }));
    return;
  }

  if (req.method === "POST" && urlPath === "/sync") {
    if (!activeSync) {
      activeSync = runFutuSync().finally(() => {
        activeSync = null;
      });
    }
    const result = await activeSync;
    res.writeHead(result.ok ? 200 : 500, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result));
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.log(`[Xelboard Bridge] Already running on http://${HOST}:${PORT}.`);
    process.exit(0);
  }
  console.error("[Xelboard Bridge] Server error:", err.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(
    `[Xelboard Bridge] Listening on http://${HOST}:${PORT} (target: ${process.env.JOURNAL_APP_URL ?? "http://localhost:3000"})`
  );
  console.log("Keep this window open for 1-click Refresh sync from xelboard.vercel.app.");
});
