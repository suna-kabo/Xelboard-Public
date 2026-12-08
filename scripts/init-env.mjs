import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const envPath = path.join(process.cwd(), ".env.local");

if (fs.existsSync(envPath)) {
  console.log("[Xelboard] Existing .env.local detected — keeping current configuration.");
  process.exit(0);
}

const authSecret = crypto.randomBytes(24).toString("hex");
const syncToken = crypto.randomBytes(24).toString("hex");

const content = [
  "# Xelboard Local Configuration (auto-generated)",
  "OWNER_PASSWORD=xelboard",
  `AUTH_SECRET=${authSecret}`,
  "",
  "# Optional: Free AI Exit Coach (get a free key at https://openrouter.ai/keys)",
  "# Just paste your sk-or-v1-... key below — OpenRouter endpoint & fast models are auto-detected.",
  "# AI_API_KEY=",
  "",
  "# Local Broker Sync (optional — leave as-is unless syncing Futu/IBKR to a remote Vercel URL)",
  `SYNC_TOKEN=${syncToken}`,
  "JOURNAL_APP_URL=http://localhost:3000",
  "IBKR_GATEWAY_URL=https://localhost:5000/v1/api",
  "FUTU_OPEND_HOST=127.0.0.1",
  "FUTU_OPEND_PORT=11111",
  "# FUTU_START_DATE=2026-12-01",
  "",
].join("\n");

fs.writeFileSync(envPath, content, "utf8");
console.log("[Xelboard] Created .env.local with default login password: xelboard");
