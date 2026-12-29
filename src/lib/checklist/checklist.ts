import type { ChecklistCadence, ChecklistLive, ChecklistTaskDefinition, CustomChecklistTask } from "./tasks.ts";
import type { ChecklistTimedDetail, ChecklistWorld, NightwaveChallenge } from "./worldDetails.ts";
import {
  lastDailyReset,
  lastSortieReset,
  lastWeeklyReset,
  nextDailyReset,
  nextSortieReset,
  nextWeeklyReset,
} from "../time/resets.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
// Longer than any cadence, so pruning never drops a tick that still counts.
const KEEP_TICKS_MS = 14 * DAY_MS;

/** What the player has ticked, hidden and added. Saved with the rest of the app state. */
export type ChecklistProgress = {
  /** Row key to the time it was ticked (ISO). A tick counts until its task's next reset. */
  done: Record<string, string>;
  hidden: string[];
  custom: CustomChecklistTask[];
};

export const EMPTY_CHECKLIST: ChecklistProgress = { done: {}, hidden: [], custom: [] };

export type ChecklistRow = {
  key: string;
  label: string;
  note?: string;
  details: string[];
  done: boolean;
  hidden: boolean;
  custom: boolean;
  resetsAt?: Date;
  /** Shown beside the label, such as "Elite · 7,000 standing". */
  badge?: string;
};

export type ChecklistSectionId = "daily" | "weekly" | "nightwave" | "baro";

export type ChecklistSection = {
  id: ChecklistSectionId;
  title: string;
  resetsAt?: Date;
  rows: ChecklistRow[];
};

type Period = { start: Date; end: Date };

function liveFeedPeriod(detail: ChecklistTimedDetail | undefined, now: Date, length: number): Period | null {
  if (!detail?.expiry || detail.expiry <= now) return null;
  const start = detail.activation ?? new Date(detail.expiry.getTime() - length);
  return start <= now ? { start, end: detail.expiry } : null;
}

/** The window a tick has to fall in to count, or null when the task does not apply right now. */
export function periodFor(cadence: ChecklistCadence, world: ChecklistWorld, now: Date): Period | null {
  switch (cadence) {
    case "daily":
      return { start: lastDailyReset(now), end: nextDailyReset(now) };
    case "weekly":
      return { start: lastWeeklyReset(now), end: nextWeeklyReset(now) };
    case "sortie":
      return liveFeedPeriod(world.sortie, now, DAY_MS) ?? { start: lastSortieReset(now), end: nextSortieReset(now) };
    case "baro": {
      const baro = world.baro;
      if (!baro?.activation || !baro.expiry) return null;
      return baro.activation <= now && now < baro.expiry ? { start: baro.activation, end: baro.expiry } : null;
    }
  }
}

function tickedSince(progress: ChecklistProgress, key: string, start: Date): boolean {
  const doneAt = progress.done[key];
  if (!doneAt) return false;
  const ticked = new Date(doneAt);
  return Number.isFinite(ticked.getTime()) && ticked >= start;
}

export function nightwaveKey(challenge: NightwaveChallenge): string {
  return `nightwave:${challenge.id}`;
}

type RowSource = Pick<ChecklistTaskDefinition, "id" | "label" | "note" | "live">;

function liveDetails(live: ChecklistLive | undefined, world: ChecklistWorld): string[] {
  switch (live) {
    case "sortie":
      return world.sortie?.lines ?? [];
    case "archon":
      return world.archon?.lines ?? [];
    case "steelPath":
      return world.steelPath?.lines ?? [];
    case "baro":
      return world.baro?.lines ?? [];
    default:
      return [];
  }
}

function taskRow(
  task: RowSource,
  period: Period,
  progress: ChecklistProgress,
  world: ChecklistWorld,
  custom: boolean
): ChecklistRow {
  return {
    key: task.id,
    label: task.label,
    note: task.note,
    details: liveDetails(task.live, world),
    done: tickedSince(progress, task.id, period.start),
    hidden: progress.hidden.includes(task.id),
    custom,
    resetsAt: period.end,
  };
}

const NIGHTWAVE_ORDER: Record<NightwaveChallenge["kind"], number> = { daily: 0, weekly: 1, elite: 2 };
const NIGHTWAVE_LABEL: Record<NightwaveChallenge["kind"], string> = { daily: "Daily", weekly: "Weekly", elite: "Elite" };

function nightwaveRow(challenge: NightwaveChallenge, progress: ChecklistProgress): ChecklistRow {
  const key = nightwaveKey(challenge);
  const standing = challenge.reputation === undefined ? "" : ` · ${challenge.reputation.toLocaleString("en-US")} standing`;
  return {
    key,
    label: challenge.title,
    note: challenge.description || undefined,
    details: [],
    // Each act has its own id, so a tick lasts exactly as long as the act does.
    done: Boolean(progress.done[key]),
    hidden: false,
    custom: false,
    resetsAt: challenge.expiry,
    badge: `${NIGHTWAVE_LABEL[challenge.kind]}${standing}`,
  };
}

/** Every checklist section for this moment, hidden rows included and flagged. */
export function buildChecklist(
  tasks: ChecklistTaskDefinition[],
  progress: ChecklistProgress,
  world: ChecklistWorld,
  now: Date
): ChecklistSection[] {
  const rowsFor = (cadences: ChecklistCadence[]) =>
    tasks.flatMap((task) => {
      if (!cadences.includes(task.cadence)) return [];
      const period = periodFor(task.cadence, world, now);
      return period ? [taskRow(task, period, progress, world, false)] : [];
    });
  const customRows = (cadence: "daily" | "weekly") => {
    const period = periodFor(cadence, world, now);
    if (!period) return [];
    return progress.custom
      .filter((task) => task.cadence === cadence)
      .map((task) => taskRow(task, period, progress, world, true));
  };

  const sections: ChecklistSection[] = [
    { id: "daily", title: "Daily", resetsAt: nextDailyReset(now), rows: [...rowsFor(["sortie", "daily"]), ...customRows("daily")] },
    { id: "weekly", title: "Weekly", resetsAt: nextWeeklyReset(now), rows: [...rowsFor(["weekly"]), ...customRows("weekly")] },
  ];

  const nightwave = world.nightwave
    .filter((challenge) => !challenge.expiry || challenge.expiry > now)
    .sort((a, b) => NIGHTWAVE_ORDER[a.kind] - NIGHTWAVE_ORDER[b.kind])
    .map((challenge) => nightwaveRow(challenge, progress));
  if (nightwave.length > 0) {
    sections.push({ id: "nightwave", title: "Nightwave", rows: nightwave });
  }

  const baroRows = rowsFor(["baro"]);
  if (baroRows.length > 0) {
    sections.push({ id: "baro", title: "Baro Ki'Teer", resetsAt: baroRows[0].resetsAt, rows: baroRows });
  }

  return sections;
}

/** Ticked and total rows, leaving out hidden ones. */
export function countRows(rows: ChecklistRow[]): { done: number; total: number } {
  const visible = rows.filter((row) => !row.hidden);
  return { done: visible.filter((row) => row.done).length, total: visible.length };
}

/** Tick or untick one row. Old ticks that can no longer count are dropped at the same time. */
export function toggleTick(progress: ChecklistProgress, row: ChecklistRow, now: Date): ChecklistProgress {
  const done: Record<string, string> = {};
  for (const [key, doneAt] of Object.entries(progress.done)) {
    const time = new Date(doneAt).getTime();
    if (key !== row.key && Number.isFinite(time) && now.getTime() - time < KEEP_TICKS_MS) {
      done[key] = doneAt;
    }
  }
  if (!row.done) done[row.key] = now.toISOString();
  return { ...progress, done };
}

export function toggleHidden(progress: ChecklistProgress, key: string): ChecklistProgress {
  const hidden = progress.hidden.includes(key)
    ? progress.hidden.filter((hiddenKey) => hiddenKey !== key)
    : [...progress.hidden, key];
  return { ...progress, hidden };
}

export function addCustomTask(
  progress: ChecklistProgress,
  label: string,
  cadence: CustomChecklistTask["cadence"],
  id: string
): ChecklistProgress {
  const trimmed = label.trim().slice(0, 80);
  if (!trimmed) return progress;
  return { ...progress, custom: [...progress.custom, { id: `custom:${id}`, label: trimmed, cadence }] };
}

export function removeCustomTask(progress: ChecklistProgress, id: string): ChecklistProgress {
  const done = { ...progress.done };
  delete done[id];
  return {
    done,
    hidden: progress.hidden.filter((key) => key !== id),
    custom: progress.custom.filter((task) => task.id !== id),
  };
}

function isCustomTask(value: unknown): value is CustomChecklistTask {
  const task = value as CustomChecklistTask;
  return (
    Boolean(task) &&
    typeof task.id === "string" &&
    typeof task.label === "string" &&
    (task.cadence === "daily" || task.cadence === "weekly")
  );
}

/** Checklist progress from storage or a backup, with anything malformed left out. */
export function reviveChecklist(value: unknown): ChecklistProgress {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const done: Record<string, string> = {};
  if (record.done && typeof record.done === "object") {
    for (const [key, doneAt] of Object.entries(record.done as Record<string, unknown>)) {
      if (typeof doneAt === "string") done[key] = doneAt;
    }
  }
  return {
    done,
    hidden: Array.isArray(record.hidden) ? record.hidden.filter((key): key is string => typeof key === "string") : [],
    custom: Array.isArray(record.custom) ? record.custom.filter(isCustomTask) : [],
  };
}
