/**
 * Local PC Broker Sync CLI for Interactive Brokers (Client Portal Gateway) and Futu OpenD.
 * Broker credentials & 2FA sessions remain strictly on the user's local machine.
 *
 * Usage:
 *   npm run sync:brokers -- --broker=ibkr
 *   npm run sync:brokers -- --broker=futu
 *   npm run sync:brokers -- --broker=all
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn, spawnSync } from "node:child_process";

interface NormalizedFill {
  externalFillId: string;
  broker: "IBKR" | "Futu";
  ticker: string;
  side: "BUY" | "SELL";
  quantity: number;
  price: number;
  commission?: number;
  executedAt: string;
}

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

interface IbkrTradeRow {
  execution_id?: string;
  symbol?: string;
  side?: string;
  size?: number;
  price?: number;
  commission?: string | number;
  trade_time_r?: number;
}

async function fetchIbkrFills(gatewayUrl: string): Promise<NormalizedFill[]> {
  // Note: Local IBKR Client Portal Gateway uses a self-signed localhost certificate.
  if (gatewayUrl.startsWith("https://localhost") || gatewayUrl.startsWith("https://127.0.0.1")) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
  }

  const statusRes = await fetch(`${gatewayUrl}/iserver/auth/status`, {
    method: "POST",
  });
  if (!statusRes.ok) {
    throw new Error(`IBKR gateway returned HTTP ${statusRes.status}`);
  }
  const statusJson = (await statusRes.json()) as { authenticated?: boolean };
  if (!statusJson.authenticated) {
    throw new Error(
      "IBKR Client Portal Gateway is running but not authenticated. Complete 2FA login at https://localhost:5000 first."
    );
  }

  const tradesRes = await fetch(`${gatewayUrl}/iserver/account/trades`);
  if (!tradesRes.ok) {
    throw new Error(`IBKR trades endpoint failed (HTTP ${tradesRes.status})`);
  }

  const rawTrades = (await tradesRes.json()) as IbkrTradeRow[];
  const normalized: NormalizedFill[] = [];

  for (const row of rawTrades) {
    if (!row.execution_id || !row.symbol || !row.size || !row.price) continue;
    const sideUpper = String(row.side ?? "").toUpperCase();
    const side: "BUY" | "SELL" = sideUpper.startsWith("B") ? "BUY" : "SELL";
    const comm = Number(row.commission ?? 0);
    normalized.push({
      externalFillId: `ibkr-${row.execution_id}`,
      broker: "IBKR",
      ticker: row.symbol.toUpperCase(),
      side,
      quantity: Math.abs(Number(row.size)),
      price: Number(row.price),
      commission: Number.isFinite(comm) ? Math.abs(comm) : 0,
      executedAt: row.trade_time_r
        ? new Date(row.trade_time_r).toISOString()
        : new Date().toISOString(),
    });
  }

  return normalized;
}

async function checkFutuOpenDPort(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(2500);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

function findFutuOpenDExe(): string | null {
  const configured = process.env.FUTU_OPEND_EXE?.trim();
  if (configured && fs.existsSync(configured)) {
    return configured;
  }
  if (process.platform !== "win32") return null;

  const roots = [
    path.join(os.homedir(), "Downloads"),
    path.join(os.homedir(), "Desktop"),
    "C:\\Futu",
  ];
  let fallbackCli: string | null = null;

  const scan = (dir: string, depth: number): string | null => {
    if (depth > 4 || !fs.existsSync(dir)) return null;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return null;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isFile()) {
        if (/^Futu_OpenD-GUI.*\.exe$/i.test(entry.name)) return fullPath;
        if (!fallbackCli && /^FutuOpenD\.exe$/i.test(entry.name)) {
          fallbackCli = fullPath;
        }
      } else if (entry.isDirectory()) {
        const hit = scan(fullPath, depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  };

  for (const root of roots) {
    const hit = scan(root, 0);
    if (hit) return hit;
  }
  return fallbackCli;
}

async function ensureFutuOpenDRunning(host: string, port: number): Promise<boolean> {
  if (await checkFutuOpenDPort(host, port)) return true;

  const exe = findFutuOpenDExe();
  if (!exe) {
    console.warn(
      `[Futu] OpenD not reachable at ${host}:${port}. Start Futu OpenD and log in first (or set FUTU_OPEND_EXE in .env.local).`
    );
    return false;
  }

  console.log(`[Futu] Launching Futu OpenD: ${exe}`);
  let launchFailed = false;
  const child =
    process.platform === "win32"
      ? spawn(
          "powershell.exe",
          [
            "-NoProfile",
            "-WindowStyle",
            "Hidden",
            "-Command",
            `Start-Process -FilePath '${exe.replace(/'/g, "''")}' -WorkingDirectory '${path.dirname(exe).replace(/'/g, "''")}'`,
          ],
          {
            detached: true,
            stdio: "ignore",
            windowsHide: true,
          }
        )
      : spawn(exe, [], {
          cwd: path.dirname(exe),
          detached: true,
          stdio: "ignore",
        });

  child.on("error", (err) => {
    launchFailed = true;
    console.warn(`[Futu] Could not auto-launch Futu OpenD: ${err.message}`);
  });
  child.unref();

  for (let i = 0; i < 20; i++) {
    if (launchFailed) return false;
    await new Promise((r) => setTimeout(r, 1500));
    if (await checkFutuOpenDPort(host, port)) {
      return true;
    }
  }

  console.warn(
    `[Futu] Futu OpenD launched, waiting for login at ${host}:${port}. Complete login in the OpenD window, then retry.`
  );
  return false;
}

async function pushFillsToJournal(
  appUrl: string,
  syncToken: string,
  broker: "IBKR" | "Futu",
  fills: NormalizedFill[]
) {
  const res = await fetch(`${appUrl.replace(/\/+$/, "")}/api/sync`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${syncToken}`,
    },
    body: JSON.stringify({ broker, fills }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Journal API HTTP ${res.status}: ${JSON.stringify(data)}`);
  }
  console.log(`[${broker}] ${data.message}`);
}

function resolvePythonForFutu(): string {
  const tryPython = (cmd: string): boolean => {
    const check = spawnSync(cmd, ["-c", "import futu"], { stdio: "ignore" });
    return check.status === 0;
  };

  if (tryPython("python")) return "python";

  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA;
    if (localAppData) {
      const pyBase = path.join(localAppData, "Programs", "Python");
      if (fs.existsSync(pyBase)) {
        const pyEntries = fs
          .readdirSync(pyBase, { withFileTypes: true })
          .filter((e) => e.isDirectory() && /^Python3/i.test(e.name))
          .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
        for (const entry of pyEntries) {
          const candidate = path.join(pyBase, entry.name, "python.exe");
          if (fs.existsSync(candidate) && tryPython(candidate)) {
            return candidate;
          }
        }
      }
    }
  }

  return "python";
}

async function main() {
  loadEnvLocal();

  const arg = process.argv.find((a) => a.startsWith("--broker="));
  const target = (arg?.split("=")[1] ?? "all").toLowerCase();
  const appUrl = process.env.JOURNAL_APP_URL ?? "http://localhost:3000";
  const syncToken = process.env.SYNC_TOKEN ?? "dev-sync-token";

  if (target === "ibkr" || target === "all") {
    const ibkrUrl = process.env.IBKR_GATEWAY_URL ?? "https://localhost:5000/v1/api";
    try {
      const fills = await fetchIbkrFills(ibkrUrl);
      await pushFillsToJournal(appUrl, syncToken, "IBKR", fills);
    } catch (err) {
      console.warn(
        `[IBKR] Skipped (${err instanceof Error ? err.message : "gateway offline"})`
      );
    }
  }

  if (target === "futu" || target === "all") {
    const host = process.env.FUTU_OPEND_HOST ?? "127.0.0.1";
    const port = Number(process.env.FUTU_OPEND_PORT ?? "11111");
    const reachable = await ensureFutuOpenDRunning(host, port);
    if (reachable) {
      const pythonBin = resolvePythonForFutu();
      const res = spawnSync(pythonBin, ["scripts/sync-futu.py"], {
        stdio: "inherit",
      });
      if (res.status !== 0) {
        console.warn(`[Futu] Python sync exited with code ${res.status ?? "unknown"}.`);
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
