export const SESSION_COOKIE_NAME = "journal_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured) return configured;

  // Derive a stable per-deployment HMAC secret when only OWNER_PASSWORD is set
  const ownerPw = process.env.OWNER_PASSWORD?.trim();
  if (ownerPw) {
    return `xelboard-v1:${ownerPw}:${process.env.DATABASE_URL ?? ""}`;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET or OWNER_PASSWORD is required in production.");
  }
  return "dev-local-auth-secret-change-me";
}

export function getExpectedOwnerPassword(): string | null {
  const configured = process.env.OWNER_PASSWORD?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") return null;
  return "journal-dev";
}

export function isUsingDefaultDevPassword(): boolean {
  return process.env.NODE_ENV !== "production" && !process.env.OWNER_PASSWORD?.trim();
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export function verifyPassword(input: string): boolean {
  const expected = getExpectedOwnerPassword();
  if (!expected) return false;
  return constantTimeEqual(input, expected);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function signPayload(payloadB64: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(getAuthSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
  return toBase64Url(new Uint8Array(sig));
}

export async function createSessionToken(now = Date.now()): Promise<string> {
  const payload = JSON.stringify({ role: "owner", exp: now + SESSION_TTL_MS });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const signature = await signPayload(payloadB64);
  return `${payloadB64}.${signature}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  now = Date.now()
): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return false;

  try {
    const expectedSig = await signPayload(payloadB64);
    if (!constantTimeEqual(providedSig, expectedSig)) return false;

    const decoded = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(decoded) as { role?: string; exp?: number };
    if (parsed.role !== "owner" || typeof parsed.exp !== "number") return false;
    return parsed.exp > now;
  } catch {
    return false;
  }
}

export function verifySyncToken(authHeader: string | null): boolean {
  const expected = process.env.SYNC_TOKEN?.trim() || (process.env.NODE_ENV !== "production" ? "dev-sync-token" : "");
  if (!expected || !authHeader) return false;
  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) return false;
  const token = authHeader.slice(prefix.length).trim();
  return constantTimeEqual(token, expected);
}
