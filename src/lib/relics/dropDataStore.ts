import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { compactRelicDrops, droppingRelicsFromDropTables, type RawDropRow, type RawMarketItem, type RawRelic } from "./dropData";
import type { RelicDropData } from "./types";

const DATA_DIR = path.join(process.cwd(), ".void-ledger");
export const DROP_DATA_PATH = path.join(DATA_DIR, "relic-drop-data.json");

const RELICS_URL = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Relics.json";
const MARKET_ITEMS_URL = "https://api.warframe.market/v2/items";
/** Every row of the official drop tables (missions, bounties, other rewards), parsed by WFCD. About 5 MB. */
export const DROP_TABLES_URL = "https://drops.warframestat.us/data/all.slim.json";
export const DROP_TABLES_SOURCE = "official drop tables (drops.warframestat.us)";
export const DROP_DATA_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// warframe.market answers 403 to Node's default user agent.
export const USER_AGENT = "VoidLedger/0.1 (local Warframe planner)";
const FETCH_TIMEOUT_MS = 45_000;
/** After a failed refresh, wait this long before trying again on its own. */
const RETRY_AFTER_FAILURE_MS = 15 * 60 * 1000;

export type DropDataStatus = {
  fetchedAt: string | null;
  ageSeconds: number | null;
  stale: boolean;
  /** True when this request downloaded new data. */
  refreshed: boolean;
  /** Set when a refresh was tried and failed, so the data shown is older than intended. */
  refreshError?: string;
};

export type LoadedDropData = { data: RelicDropData | null; status: DropDataStatus };

let lastFailure: { at: number; message: string } | null = null;
let inFlight: Promise<RelicDropData> | null = null;

function ageSecondsFrom(fetchedAt: string | null) {
  const ms = fetchedAt ? new Date(fetchedAt).getTime() : Number.NaN;
  return Number.isFinite(ms) ? Math.max(0, Math.round((Date.now() - ms) / 1000)) : null;
}

export async function readDropDataCache(): Promise<RelicDropData | null> {
  try {
    const parsed = JSON.parse(await readFile(DROP_DATA_PATH, "utf8")) as Partial<RelicDropData>;
    // Version 1 caches carry the lagging WFCD vaulted flags, so they are dropped and downloaded again.
    if (parsed.version !== 2 || !Array.isArray(parsed.relics) || typeof parsed.fetchedAt !== "string") return null;
    return parsed as RelicDropData;
  } catch {
    return null;
  }
}

export async function fetchJsonWithTimeout<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { accept: "application/json", "user-agent": USER_AGENT, ...headers },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status} ${response.statusText}`);
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error(`${new URL(url).host} timed out`);
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function downloadDropData(): Promise<RelicDropData> {
  const [relics, items, dropRows] = await Promise.all([
    fetchJsonWithTimeout<RawRelic[]>(RELICS_URL),
    fetchJsonWithTimeout<{ data?: RawMarketItem[] }>(MARKET_ITEMS_URL, { language: "en", platform: "pc" }),
    // Optional: without the drop tables the relic source's own vaulted flags are used.
    fetchJsonWithTimeout<RawDropRow[]>(DROP_TABLES_URL).catch(() => null),
  ]);
  if (!Array.isArray(relics) || !Array.isArray(items.data)) {
    throw new Error("Relic drop sources returned an unexpected shape.");
  }
  const dropping = Array.isArray(dropRows) ? droppingRelicsFromDropTables(dropRows) : null;

  const data = compactRelicDrops(
    relics,
    items.data,
    {
      fetchedAt: new Date().toISOString(),
      relicsSource: "WFCD warframe-items Relics.json",
      itemsSource: "warframe.market v2 items",
      vaultedSource: DROP_TABLES_SOURCE,
    },
    // An empty list means the tables changed shape, not that every relic is vaulted.
    dropping && dropping.size > 0 ? dropping : undefined
  );
  if (data.relics.length === 0) throw new Error("Relic drop sources contained no relics.");

  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DROP_DATA_PATH, JSON.stringify(data), "utf8");
  return data;
}

/**
 * Returns the cached drop data, downloading it when there is none, when it is older than a day, or when
 * `force` is set. A failed refresh falls back to whatever is cached and says so in `status.refreshError`.
 */
const FORCED_REFRESH_MIN_AGE_MS = 10 * 60 * 1000;

export async function loadRelicDropData({ force = false }: { force?: boolean } = {}): Promise<LoadedDropData> {
  const cached = await readDropDataCache();
  const cachedAgeMs = cached ? (ageSecondsFrom(cached.fetchedAt) ?? Number.POSITIVE_INFINITY) * 1000 : null;
  // A forced download is skipped when the cache is younger than ten minutes: the data changes a few times a year.
  const forcedTooSoon = force && cachedAgeMs !== null && cachedAgeMs < FORCED_REFRESH_MIN_AGE_MS;
  const needsRefresh = (force && !forcedTooSoon) || cached === null || (cachedAgeMs !== null && cachedAgeMs > DROP_DATA_MAX_AGE_MS);
  const backingOff = !force && lastFailure !== null && Date.now() - lastFailure.at < RETRY_AFTER_FAILURE_MS;

  if (needsRefresh && !backingOff) {
    try {
      inFlight ??= downloadDropData().finally(() => {
        inFlight = null;
      });
      const data = await inFlight;
      lastFailure = null;
      return { data, status: { fetchedAt: data.fetchedAt, ageSeconds: 0, stale: false, refreshed: true } };
    } catch (error) {
      lastFailure = { at: Date.now(), message: error instanceof Error ? error.message : "Relic drop refresh failed." };
    }
  }

  return {
    data: cached,
    status: {
      fetchedAt: cached?.fetchedAt ?? null,
      ageSeconds: ageSecondsFrom(cached?.fetchedAt ?? null),
      stale: cached === null || (cachedAgeMs ?? 0) > DROP_DATA_MAX_AGE_MS,
      refreshed: false,
      refreshError: needsRefresh ? (lastFailure?.message ?? "Relic drop data is not available.") : undefined,
    },
  };
}
