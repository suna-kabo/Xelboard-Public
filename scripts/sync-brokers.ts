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
import path from "node:path";
import net from "node:net";
import { spawnSync } from "node:child_process";
import { sortPythonVersionDirs } from "../src/lib/sync-bridge-utils";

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
    socket.setTimeout(1500);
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
        const dirNames = sortPythonVersionDirs(
          fs
            .readdirSync(pyBase, { withFileTypes: true })
            .filter((e) => e.isDirectory())
            .map((e) => e.name)
        );
        for (const dirName of dirNames) {
          const candidate = path.join(pyBase, dirName, "python.exe");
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
    const reachable = await checkFutuOpenDPort(host, port);
    if (!reachable) {
      console.warn(
        `[Futu] OpenD not reachable at ${host}:${port}. Open Futu OpenD and sign in, then click Refresh again.`
      );
    } else {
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
