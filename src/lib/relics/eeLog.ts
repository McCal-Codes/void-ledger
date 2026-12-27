/**
 * Parser for the few EE.log lines Void Ledger understands. Everything else is ignored, and raw lines are
 * never returned (the log can hold IP addresses and account ids). EE.log timestamps are seconds since the
 * game launched, not wall-clock time.
 */

export type EeLogRelicState = {
  /** Store path of the last relic shown in the purchase dialog, or null. */
  lastRelicStorePath: string | null;
  /** Log time (seconds since launch) of that line. */
  lastRelicAtLogSeconds: number | null;
  relicTimerOpen: boolean;
  /** Countdown the game reported when the timer opened (seconds), or null. */
  relicTimerSeconds: number | null;
  relicTimerChangedAtLogSeconds: number | null;
  /** Log time of the newest timestamped line in the tail. */
  latestLogSeconds: number | null;
  linesRead: number;
};

const LINE_TIME = /^(\d+(?:\.\d+)?)\s/;
/** Log times back under this, after being well past it, mean a fresh game session. */
const RESTART_MAX_SECONDS = 60;
const RELIC_PICKED =
  /Script \[Info\]: ThemedDetailedPurchaseDialog\.lua: PopulateInfo->(\/Lotus\/StoreItems\/Types\/Game\/Projections\/[A-Za-z0-9_]+)\s*$/;
const TIMER_OPENED = /Script \[Info\]: ProjectionsCountdown\.lua: Initialize timer nil\t(\d+)\s*$/;
const TIMER_CLOSED = /Script \[Info\]: ProjectionsCountdown\.lua: Relic timer closed\s*$/;

/**
 * @param text the tail of the log.
 * @param startsMidLine true when the tail began in the middle of the file, so the first line is partial.
 */
export function parseEeLogTail(text: string, { startsMidLine = false }: { startsMidLine?: boolean } = {}): EeLogRelicState {
  const lines = text.split(/\r?\n/);
  if (startsMidLine) lines.shift();

  const state: EeLogRelicState = {
    lastRelicStorePath: null,
    lastRelicAtLogSeconds: null,
    relicTimerOpen: false,
    relicTimerSeconds: null,
    relicTimerChangedAtLogSeconds: null,
    latestLogSeconds: null,
    linesRead: 0,
  };

  for (const line of lines) {
    if (!line) continue;
    state.linesRead += 1;

    const time = LINE_TIME.exec(line);
    const seconds = time ? Number(time[1]) : null;

    if (seconds !== null) {
      // Warframe writes some network lines late, so times step back a few seconds now and then (seen in a real
      // log: 1515.97 then 1509.32). Only a jump back into the first minute means the game restarted in this tail.
      if (state.latestLogSeconds !== null && seconds < RESTART_MAX_SECONDS && seconds < state.latestLogSeconds - RESTART_MAX_SECONDS) {
        state.lastRelicStorePath = null;
        state.lastRelicAtLogSeconds = null;
        state.relicTimerOpen = false;
        state.relicTimerSeconds = null;
        state.relicTimerChangedAtLogSeconds = null;
        state.latestLogSeconds = seconds;
      } else {
        state.latestLogSeconds = Math.max(state.latestLogSeconds ?? seconds, seconds);
      }
    }

    const picked = RELIC_PICKED.exec(line);
    if (picked) {
      state.lastRelicStorePath = picked[1];
      state.lastRelicAtLogSeconds = seconds;
      continue;
    }

    const opened = TIMER_OPENED.exec(line);
    if (opened) {
      state.relicTimerOpen = true;
      state.relicTimerSeconds = Number(opened[1]);
      state.relicTimerChangedAtLogSeconds = seconds;
      continue;
    }

    if (TIMER_CLOSED.test(line)) {
      state.relicTimerOpen = false;
      state.relicTimerChangedAtLogSeconds = seconds;
    }
  }

  return state;
}

/** The game is probably running when the log was written to in the last few minutes. */
export const GAME_RUNNING_WINDOW_MS = 3 * 60 * 1000;

export function isGameProbablyRunning(lastModifiedMs: number, nowMs: number) {
  return nowMs - lastModifiedMs <= GAME_RUNNING_WINDOW_MS;
}
