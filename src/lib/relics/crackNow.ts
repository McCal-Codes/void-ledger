import type { RelicEra, RelicValue } from "./types";

export type FissureLike = {
  id?: string;
  tier?: string;
  missionType?: string;
  node?: string;
  expiry?: string;
  isHard?: boolean;
  expired?: boolean;
};

export type OwnedRelicValue = RelicValue & { quantity: number };

export type CrackNowFissure = {
  id: string;
  tier: string;
  missionType: string;
  node: string;
  isHard: boolean;
  expiresAt: string;
  msLeft: number;
};

export type CrackNowRow = {
  relic: OwnedRelicValue;
  /** The matching fissure with the most time left. */
  fissure: CrackNowFissure;
  /** How many other active fissures take this relic. */
  otherFissures: number;
};

function toFissure(raw: FissureLike, index: number, nowMs: number): CrackNowFissure | null {
  const expiresMs = raw.expiry ? new Date(raw.expiry).getTime() : Number.NaN;
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs || raw.expired === true) return null;
  const tier = raw.tier ?? "";
  if (!tier) return null;
  const node = raw.node ?? "Unknown node";
  return {
    id: raw.id ?? `${tier}-${node}-${index}`,
    tier,
    missionType: raw.missionType ?? "Unknown",
    node,
    isHard: raw.isHard === true,
    expiresAt: new Date(expiresMs).toISOString(),
    msLeft: expiresMs - nowMs,
  };
}

function fissureTakesEra(fissureTier: string, era: RelicEra) {
  // Omnia fissures accept any relic era.
  return fissureTier === "Omnia" || fissureTier === era;
}

/**
 * Owned relics that an active fissure can open right now, best expected platinum first.
 * Relics without any price sort last (never as 0).
 */
export function buildCrackNow(owned: OwnedRelicValue[], fissures: FissureLike[], nowMs: number): CrackNowRow[] {
  const active = fissures.map((raw, index) => toFissure(raw, index, nowMs)).filter((fissure) => fissure !== null);

  const rows: CrackNowRow[] = [];
  for (const relic of owned) {
    if (relic.quantity <= 0) continue;
    const matching = active
      .filter((fissure) => fissureTakesEra(fissure.tier, relic.era))
      .toSorted((a, b) => b.msLeft - a.msLeft);
    if (matching.length === 0) continue;
    rows.push({ relic, fissure: matching[0], otherFissures: matching.length - 1 });
  }

  return rows.toSorted((a, b) => {
    const left = a.relic.expectedPlatinum;
    const right = b.relic.expectedPlatinum;
    if (left === null && right === null) return a.relic.name.localeCompare(b.relic.name);
    if (left === null) return 1;
    if (right === null) return -1;
    return right - left || a.relic.name.localeCompare(b.relic.name);
  });
}

/** "12m", "1h 05m", "45s". */
export function formatTimeLeft(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
}
