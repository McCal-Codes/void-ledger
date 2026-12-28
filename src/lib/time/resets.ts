const DAY_MS = 24 * 60 * 60 * 1000;

/** Warframe's daily reset: 00:00 UTC. */
export function nextDailyReset(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/** Warframe's weekly reset: Monday 00:00 UTC. */
export function nextWeeklyReset(now: Date): Date {
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const thisMonday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday);
  return new Date(thisMonday + 7 * DAY_MS);
}

export type BaroWindow =
  | { state: "away"; arrives: Date; leaves: Date | null }
  | { state: "here"; arrives: Date | null; leaves: Date }
  | { state: "unknown" };

/** Where Baro is in his visit cycle, from the world state's activation and expiry times. */
export function readBaroWindow(activation: string | undefined, expiry: string | undefined, now: Date): BaroWindow {
  const arrives = activation ? new Date(activation) : null;
  const leaves = expiry ? new Date(expiry) : null;
  const arrivesValid = arrives && Number.isFinite(arrives.getTime()) ? arrives : null;
  const leavesValid = leaves && Number.isFinite(leaves.getTime()) ? leaves : null;
  const nowMs = now.getTime();

  if (arrivesValid && nowMs < arrivesValid.getTime()) {
    return { state: "away", arrives: arrivesValid, leaves: leavesValid };
  }
  if (leavesValid && nowMs < leavesValid.getTime()) {
    return { state: "here", arrives: arrivesValid, leaves: leavesValid };
  }
  return { state: "unknown" };
}

/** The time the ducat plan works toward: Baro's arrival while he is away, his departure while he is here. */
export function baroDeadline(window: BaroWindow): Date | null {
  if (window.state === "away") return window.arrives;
  if (window.state === "here") return window.leaves;
  return null;
}

/** Countdown such as "2d 4h", "5h 12m" or "8m". */
export function formatCountdown(target: Date, now: Date): string {
  const totalMinutes = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 60000));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}
