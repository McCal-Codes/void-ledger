/**
 * When a task's tick clears:
 * - daily: 00:00 UTC
 * - weekly: Monday 00:00 UTC
 * - sortie: the sortie rollover from the world state
 * - baro: when Baro leaves (the task only shows while he is at a relay)
 */
export type ChecklistCadence = "daily" | "weekly" | "sortie" | "baro";

/** Built-in tasks that show live world-state details. */
export type ChecklistLive = "sortie" | "archon" | "steelPath" | "baro";

export type ChecklistTaskDefinition = {
  id: string;
  label: string;
  cadence: ChecklistCadence;
  note?: string;
  live?: ChecklistLive;
};

export type CustomChecklistTask = {
  id: string;
  label: string;
  cadence: "daily" | "weekly";
};

// From wiki.warframe.com/w/Reset (checked 28 Dec 2026). Nightwave acts come from the world state instead.
export const BUILT_IN_TASKS: ChecklistTaskDefinition[] = [
  { id: "sortie", label: "Sortie", cadence: "sortie", live: "sortie" },
  { id: "syndicate-standing", label: "Syndicate standing", cadence: "daily", note: "Daily standing limit" },
  { id: "focus", label: "Focus", cadence: "daily", note: "Daily focus limit" },
  { id: "simaris", label: "Simaris daily synthesis", cadence: "daily" },
  { id: "steel-path-incursions", label: "Steel Path Incursions", cadence: "daily" },
  {
    id: "acrithis-daily",
    label: "Acrithis daily offerings",
    cadence: "daily",
    note: "Duviri Captura and Arcane, needs Opportunity rank 9",
  },
  { id: "archon-hunt", label: "Archon Hunt", cadence: "weekly", live: "archon" },
  { id: "netracells", label: "Netracells", cadence: "weekly", note: "Search Pulses refill weekly" },
  { id: "deep-archimedea", label: "Deep Archimedea", cadence: "weekly", note: "Weekly reward track" },
  { id: "temporal-archimedea", label: "Temporal Archimedea", cadence: "weekly", note: "Weekly reward track" },
  { id: "kahl", label: "Kahl's Garrison", cadence: "weekly", note: "Break Narmer missions" },
  { id: "ayatan-hunt", label: "Maroo's Ayatan Treasure Hunt", cadence: "weekly" },
  { id: "circuit", label: "The Circuit", cadence: "weekly", note: "Weekly reward pools" },
  { id: "teshin", label: "Teshin's Steel Path Honors", cadence: "weekly", live: "steelPath" },
  { id: "palladino", label: "Palladino's weekly stock", cadence: "weekly", note: "Iron Wake" },
  { id: "bird-3", label: "Bird 3 Archon Shard", cadence: "weekly" },
  { id: "acrithis-weekly", label: "Acrithis weekly stock", cadence: "weekly" },
  { id: "help-clem", label: "Help Clem", cadence: "weekly" },
  { id: "helminth", label: "Helminth Invigoration", cadence: "weekly" },
  { id: "baro", label: "Visit Baro Ki'Teer", cadence: "baro", live: "baro" },
];
