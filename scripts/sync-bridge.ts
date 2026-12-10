/**
 * Lightweight loopback HTTP bridge (127.0.0.1:4789) for Xelboard cloud Refresh.
 * Lets the browser Refresh button pull local Futu fills when OpenD is open
 * without exposing broker credentials outside this machine.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  buildFallbackPath,
  formatConciseError,
  parseFutuSyncOutput,
  sortPythonVersionDirs,
  type FutuSyncResult,
} from "../src/lib/sync-bridge-utils";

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
      const pyDirs = sortPythonVersionDirs(
        fs
          .readdirSync(pyBase, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
      );
      for (const dirName of pyDirs) {
        const pyDir = path.join(pyBase, dirName);
        extraDirs.push(pyDir, path.join(pyDir, "Scripts"));
      }
    }
  }

  if (extraDirs.length > 0) {
    process.env.PATH = buildFallbackPath(current, extraDirs);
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

let activeSync: Promise<FutuSyncResult> | null = null;

async function runFutuSync(): Promise<FutuSyncResult> {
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

    return parseFutuSyncOutput(stdout, stderr);
  } catch (err) {
    return {
      ok: false,
      synced: false,
      code: "ERROR",
      message: formatConciseError(err),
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
