import { open, stat } from "node:fs/promises";
import path from "node:path";
import { isGameProbablyRunning, parseEeLogTail, type EeLogRelicState } from "./eeLog";

/**
 * Only the end of the log is read; it can grow past 100 MB. A 25-minute session wrote about 2.5 MB, and the relic
 * line comes before the mission, so 4 MB usually still holds it.
 */
export const EE_LOG_TAIL_BYTES = 4 * 1024 * 1024;

export type EeLogReadResult =
  | { found: false; source: "env" | "default" | "none"; reason: string }
  | {
      found: true;
      source: "env" | "default";
      readable: false;
      reason: string;
      lastModified: string;
      ageSeconds: number;
      gameProbablyRunning: boolean;
    }
  | {
      found: true;
      source: "env" | "default";
      readable: true;
      lastModified: string;
      ageSeconds: number;
      gameProbablyRunning: boolean;
      tailBytes: number;
      state: EeLogRelicState;
    };

export function resolveEeLogPath(env: NodeJS.ProcessEnv = process.env) {
  const override = env.VOID_LEDGER_EE_LOG?.trim();
  if (override) return { path: override, source: "env" as const };
  const localAppData = env.LOCALAPPDATA?.trim();
  if (localAppData) return { path: path.join(localAppData, "Warframe", "EE.log"), source: "default" as const };
  return null;
}

/** Reads the last part of EE.log, read-only. Never writes, never returns raw lines. */
export async function readEeLogRelicState(now = Date.now()): Promise<EeLogReadResult> {
  const target = resolveEeLogPath();
  if (!target) {
    return { found: false, source: "none", reason: "LOCALAPPDATA is not set and VOID_LEDGER_EE_LOG is empty." };
  }

  let info;
  try {
    info = await stat(target.path);
  } catch {
    return { found: false, source: target.source, reason: "EE.log was not found." };
  }
  if (!info.isFile()) {
    return { found: false, source: target.source, reason: "The EE.log path is not a file." };
  }

  const base = {
    found: true as const,
    source: target.source,
    lastModified: info.mtime.toISOString(),
    ageSeconds: Math.max(0, Math.round((now - info.mtimeMs) / 1000)),
    gameProbablyRunning: isGameProbablyRunning(info.mtimeMs, now),
  };

  try {
    const handle = await open(target.path, "r");
    try {
      const length = Math.min(info.size, EE_LOG_TAIL_BYTES);
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await handle.read(buffer, 0, length, info.size - length);
      const text = buffer.toString("utf8", 0, bytesRead);
      return {
        ...base,
        readable: true,
        tailBytes: bytesRead,
        state: parseEeLogTail(text, { startsMidLine: info.size > length }),
      };
    } finally {
      await handle.close();
    }
  } catch {
    return { ...base, readable: false, reason: "EE.log exists but could not be read (it may be locked)." };
  }
}
