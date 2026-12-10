import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildFallbackPath,
  formatConciseError,
  parseFutuSyncOutput,
  sortPythonVersionDirs,
} from "./sync-bridge-utils";

const ROOT = path.resolve(process.cwd());

function collectBatchFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === ".next" ||
      entry.name === ".git" ||
      entry.name === ".data"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectBatchFiles(full));
    } else if (/\.(bat|cmd)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("Windows batch & sync tooling regressions (Poteto guardrails)", () => {
  it("enforces CRLF, pure ASCII, and parenthesis-safe syntax on every .bat/.cmd script", () => {
    const batchFiles = collectBatchFiles(ROOT);
    expect(batchFiles.length).toBeGreaterThanOrEqual(3);

    for (const filePath of batchFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const rel = path.relative(ROOT, filePath);

      // Guardrail 1: Unix LF breaks cmd.exe byte-offset seeking (causes "'/d' is not recognized")
      expect(content, `${rel} contains lone LF line endings`).not.toMatch(/(?<!\r)\n/);

      // Guardrail 2: Non-ASCII characters (e.g. em-dash) misalign CP950 cmd.exe parsing
      expect(content, `${rel} contains non-ASCII characters`).not.toMatch(/[^\x00-\x7F]/);

      // Guardrail 3: Never echo ")" or expand %PATH% inside parenthesized if/for blocks
      let parenDepth = 0;
      for (const line of content.split("\r\n")) {
        const trimmed = line.trim();
        if (!trimmed || /^rem\b/i.test(trimmed) || trimmed.startsWith("::")) continue;

        if (parenDepth > 0) {
          if (/^echo\b/i.test(trimmed)) {
            expect(trimmed, `${rel} echoes ')' inside a parenthesized block: ${trimmed}`).not.toContain(")");
          }
          expect(
            trimmed,
            `${rel} expands %PATH% inside a parenthesized block (breaks on 'Program Files (x86)'): ${trimmed}`
          ).not.toMatch(/%PATH%/i);
        }

        const closes = (trimmed.match(/\)/g) ?? []).length;
        const opens = (trimmed.match(/\(/g) ?? []).length;
        parenDepth = Math.max(0, parenDepth + opens - closes);
      }
    }
  });

  it("never auto-launches Futu OpenD executable from scripts/sync-brokers.ts (prevents EACCES UAC crashes)", () => {
    const script = fs.readFileSync(
      path.join(ROOT, "scripts", "sync-brokers.ts"),
      "utf8"
    );
    expect(script).not.toContain("findFutuOpenDExe");
    expect(script).not.toContain("Start-Process");
    expect(script).not.toContain("Futu_OpenD-GUI");
  });

  it("sorts newer Python versions first and appends fallback dirs after existing PATH", () => {
    expect(
      sortPythonVersionDirs(["Launcher", "Python39", "Python312", "Python313", "Python310"])
    ).toEqual(["Python313", "Python312", "Python310", "Python39"]);

    const updated = buildFallbackPath(
      "C:\\Users\\user\\AppData\\Local\\Programs\\Python\\Python313;C:\\Program Files\\nodejs",
      [
        "C:\\Program Files\\nodejs",
        "C:\\Users\\user\\AppData\\Local\\Programs\\Python\\Python313",
        "C:\\Users\\user\\AppData\\Local\\Programs\\Python\\Python312",
      ]
    );
    expect(updated).toBe(
      "C:\\Users\\user\\AppData\\Local\\Programs\\Python\\Python313;C:\\Program Files\\nodejs;C:\\Users\\user\\AppData\\Local\\Programs\\Python\\Python312"
    );
  });

  it("classifies synced, OpenD offline, and Python ModuleNotFoundError outputs cleanly", () => {
    expect(
      parseFutuSyncOutput(
        "[Futu] Synced Futu: up to date (7 trades checked). (Active stops: 1, USD equity: $3,075.44)",
        ""
      )
    ).toEqual({
      ok: true,
      synced: true,
      code: "SYNCED",
      message:
        "Synced Futu: up to date (7 trades checked). (Active stops: 1, USD equity: $3,075.44)",
    });

    const offline = parseFutuSyncOutput(
      "",
      "[Futu] OpenD not reachable at 127.0.0.1:11111. Open Futu OpenD and sign in, then click Refresh again."
    );
    expect(offline.synced).toBe(false);
    expect(offline.code).toBe("OPEND_OFFLINE");

    const pyErr = parseFutuSyncOutput(
      "",
      [
        "Traceback (most recent call last):",
        '  File "scripts/sync-futu.py", line 11, in <module>',
        "ModuleNotFoundError: No module named 'futu'",
        "[Futu] Python sync exited with code 1.",
      ].join("\n")
    );
    expect(pyErr.synced).toBe(false);
    expect(pyErr.code).toBe("ERROR");
    expect(pyErr.message).toBe("ModuleNotFoundError: No module named 'futu'");
  });

  it("collapses multi-line Node spawn errors into a single concise toast message", () => {
    const stackErr = new Error(
      [
        "Command failed: C:\\Users\\user\\Journal\\node_modules\\.bin\\tsx.cmd scripts/sync-brokers.ts --broker=futu",
        "node:events:496 throw er; // Unhandled 'error' event",
        "Error: spawn C:\\Users\\user\\Downloads\\Futu_OpenD-GUI.exe EACCES",
        "    at ChildProcess._handle.onexit (node:internal/child_process:285:19)",
      ].join("\n")
    );

    const formatted = formatConciseError(stackErr);
    expect(formatted).toBe(
      "Error: spawn C:\\Users\\user\\Downloads\\Futu_OpenD-GUI.exe EACCES"
    );
    expect(formatted.length).toBeLessThanOrEqual(180);
  });
});
