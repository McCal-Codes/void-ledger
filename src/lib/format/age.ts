type AgeOptions = {
  /** Text shown when the age is unknown. */
  missing?: string;
  /** Append " ago". On by default. */
  ago?: boolean;
};

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Short age such as "45s ago", "12m ago", "5h ago" or "4d ago". */
export function formatAge(seconds: number | null | undefined, { missing = "Waiting", ago = true }: AgeOptions = {}) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return missing;

  const safeSeconds = Math.max(0, Math.round(seconds));
  const label =
    safeSeconds < MINUTE
      ? `${safeSeconds}s`
      : safeSeconds < HOUR
        ? `${Math.round(safeSeconds / MINUTE)}m`
        : safeSeconds < DAY
          ? `${Math.round(safeSeconds / HOUR)}h`
          : `${Math.round(safeSeconds / DAY)}d`;

  return ago ? `${label} ago` : label;
}

/** Age of an ISO time, measured from `now` (ms). */
export function formatAgeFrom(iso: string | null | undefined, now: number, options?: AgeOptions) {
  const ms = iso ? new Date(iso).getTime() : Number.NaN;
  if (!Number.isFinite(ms)) return options?.missing ?? "unknown";
  return formatAge((now - ms) / 1000, options);
}
