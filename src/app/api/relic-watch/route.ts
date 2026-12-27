import { NextResponse } from "next/server";
import { findRelic, indexRelicDrops } from "@/lib/relics/dropData";
import { readDropDataCache } from "@/lib/relics/dropDataStore";
import { readEeLogRelicState } from "@/lib/relics/eeLogReader";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Display-only view of Warframe's EE.log: which relic the player last looked at and whether the relic
 * timer is open. Reads only the end of the file, never writes, never returns raw log lines. The log does
 * not name the rewards.
 */
export async function GET() {
  const result = await readEeLogRelicState();
  const headers = { "Cache-Control": "no-store" };
  const checkedAt = new Date().toISOString();

  if (!result.found) {
    return NextResponse.json({ checkedAt, found: false, source: result.source, reason: result.reason }, { headers });
  }
  if (!result.readable) {
    return NextResponse.json(
      {
        checkedAt,
        found: true,
        readable: false,
        source: result.source,
        reason: result.reason,
        lastModified: result.lastModified,
        ageSeconds: result.ageSeconds,
        gameProbablyRunning: result.gameProbablyRunning,
      },
      { headers }
    );
  }

  const { state } = result;
  const cached = state.lastRelicStorePath ? await readDropDataCache() : null;
  const entry = state.lastRelicStorePath && cached ? findRelic(indexRelicDrops(cached), state.lastRelicStorePath) : null;
  const logSecondsAgo =
    state.latestLogSeconds !== null && state.lastRelicAtLogSeconds !== null
      ? Math.max(0, Math.round(state.latestLogSeconds - state.lastRelicAtLogSeconds))
      : null;

  return NextResponse.json(
    {
      checkedAt,
      found: true,
      readable: true,
      source: result.source,
      lastModified: result.lastModified,
      ageSeconds: result.ageSeconds,
      gameProbablyRunning: result.gameProbablyRunning,
      tailBytes: result.tailBytes,
      lastRelic: state.lastRelicStorePath
        ? {
            uniqueName: state.lastRelicStorePath.replace(/^\/Lotus\/StoreItems/, "/Lotus"),
            name: entry?.name ?? null,
            /** How long before the newest log line the relic was picked, in game-log seconds. */
            secondsBeforeLatestLogLine: logSecondsAgo,
          }
        : null,
      relicTimer: {
        open: state.relicTimerOpen,
        seconds: state.relicTimerSeconds,
      },
    },
    { headers }
  );
}
