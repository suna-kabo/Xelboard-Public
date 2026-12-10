export type FutuSyncCode = "SYNCED" | "OPEND_OFFLINE" | "ERROR";

export interface FutuSyncResult {
  ok: boolean;
  synced: boolean;
  code: FutuSyncCode;
  message: string;
}

export function sortPythonVersionDirs(dirNames: string[]): string[] {
  return dirNames
    .filter((name) => /^Python3/i.test(name))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
}

export function buildFallbackPath(
  currentPath: string,
  extraDirs: string[],
  separator = ";"
): string {
  const existing = currentPath
    .split(separator)
    .map((entry) => entry.trim())
    .filter(Boolean);
  const seen = new Set(existing.map((entry) => entry.toLowerCase()));
  const appended: string[] = [];

  for (const dir of extraDirs) {
    const clean = dir.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    appended.push(clean);
  }

  return [...existing, ...appended].join(separator);
}

export function parseFutuSyncOutput(
  stdout: string,
  stderr: string
): FutuSyncResult {
  const combined = `${stdout}\n${stderr}`;
  const futuLines = combined
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("[Futu]"));

  const syncedLine = futuLines.find((line) =>
    line.startsWith("[Futu] Synced Futu:")
  );
  if (syncedLine) {
    return {
      ok: true,
      synced: true,
      code: "SYNCED",
      message: syncedLine.replace(/^\[Futu\]\s*/, ""),
    };
  }

  if (/OpenD not reachable/i.test(combined)) {
    return {
      ok: true,
      synced: false,
      code: "OPEND_OFFLINE",
      message:
        "Futu OpenD is not open. Open Futu OpenD and sign in, then click Refresh.",
    };
  }

  const stderrLines = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const diagLine =
    futuLines.find((line) => line.startsWith("[Futu] Sync failed:")) ||
    stderrLines.find((line) => /ModuleNotFoundError:|Error:/i.test(line)) ||
    futuLines.find((line) => !line.includes("Python sync exited with code")) ||
    stderrLines.find((line) => !line.startsWith("[Futu] Python sync exited")) ||
    futuLines[futuLines.length - 1];

  return {
    ok: true,
    synced: false,
    code: "ERROR",
    message:
      diagLine?.replace(/^\[Futu\]\s*/, "") ||
      "Futu sync failed. Open Futu OpenD and retry.",
  };
}

export function formatConciseError(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Local Futu sync failed.";
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const concise =
    lines.find((line) => /^Error:/i.test(line) || /\[Futu\]/.test(line)) ||
    lines[0] ||
    "Local Futu sync failed.";
  return concise.slice(0, 180);
}
