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

    const lines = `${stdout}\n${stderr}`
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith("[Futu]"));

    const syncedLine = lines.find((l) => l.startsWith("[Futu] Synced Futu:"));
    if (syncedLine) {
      return {
        ok: true,
        synced: true,
        message: syncedLine.replace(/^\[Futu\]\s*/, ""),
      };
    }

    const lastLine =
      lines[lines.length - 1]?.replace(/^\[Futu\]\s*/, "") ||
      "Futu OpenD started — complete login in OpenD and click Refresh again.";
    return {
      ok: true,
      synced: false,
      message: lastLine,
    };
  } catch (err) {
    return {
      ok: false,
      synced: false,
      message: err instanceof Error ? err.message : "Local Futu sync failed.",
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

server.listen(PORT, HOST, () => {
  console.log(
    `[Xelboard Bridge] Listening on http://${HOST}:${PORT} (target: ${process.env.JOURNAL_APP_URL ?? "http://localhost:3000"})`
  );
  console.log("Keep this window open for 1-click Refresh sync from xelboard.vercel.app.");
});
