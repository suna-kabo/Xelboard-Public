import { describe, it, expect } from "vitest";
import {
  createSessionToken,
  verifyPassword,
  verifySessionToken,
  verifySyncToken,
} from "./auth";

describe("auth", () => {
  it("creates and verifies HMAC session tokens and rejects tampered or expired ones", async () => {
    const now = 1_700_000_000_000;
    const token = await createSessionToken(now);
    expect(await verifySessionToken(token, now + 1000)).toBe(true);

    const tampered = `${token.slice(0, -1)}x`;
    expect(await verifySessionToken(tampered, now + 1000)).toBe(false);
    expect(await verifySessionToken(token, now + 1000 * 60 * 60 * 24 * 30)).toBe(false);
  });

  it("verifies owner password and sync bearer token", () => {
    expect(verifyPassword("journal-dev")).toBe(true);
    expect(verifyPassword("wrong-pass")).toBe(false);
    expect(verifySyncToken("Bearer dev-sync-token")).toBe(true);
    expect(verifySyncToken("Bearer bad-token")).toBe(false);
    expect(verifySyncToken(null)).toBe(false);
  });
});
