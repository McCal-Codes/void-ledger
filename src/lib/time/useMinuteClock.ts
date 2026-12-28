"use client";

import { useMemo, useSyncExternalStore } from "react";

const MINUTE_MS = 60 * 1000;

function subscribe(onChange: () => void) {
  const interval = setInterval(onChange, MINUTE_MS / 4);
  return () => clearInterval(interval);
}

// Floored to the minute so the value only changes once a minute.
function getSnapshot() {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

function getServerSnapshot() {
  return null;
}

/** The current time to the minute, or null during server rendering so countdowns never mismatch on hydration. */
export function useMinuteClock(): Date | null {
  const ms = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => (ms === null ? null : new Date(ms)), [ms]);
}
