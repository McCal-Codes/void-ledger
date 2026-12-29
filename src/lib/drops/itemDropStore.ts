import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { DROP_TABLES_SOURCE, DROP_TABLES_URL, fetchJsonWithTimeout } from "@/lib/relics/dropDataStore";
import { compactItemDrops, type ItemDropData, type RawItemDropRow } from "./itemDrops";

const DATA_DIR = path.join(process.cwd(), ".void-ledger");
const ITEM_DROPS_PATH = path.join(DATA_DIR, "item-drops.json");
// The drop tables change a few times a year; a daily check is plenty.
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 15 * 60 * 1000;

export type LoadedItemDrops = {
  data: ItemDropData | null;
  /** Item names, for search. */
  names: string[];
  error?: string;
};

let memory: { data: ItemDropData; names: string[] } | null = null;
let lastFailureAt = 0;
let lastFailureMessage = "";
let inFlight: Promise<ItemDropData> | null = null;

function isFresh(data: ItemDropData) {
  const fetchedAt = new Date(data.fetchedAt).getTime();
  return Number.isFinite(fetchedAt) && Date.now() - fetchedAt < MAX_AGE_MS;
}

async function readCache(): Promise<ItemDropData | null> {
  try {
    const parsed = JSON.parse(await readFile(ITEM_DROPS_PATH, "utf8")) as Partial<ItemDropData>;
    if (parsed.version !== 1 || typeof parsed.fetchedAt !== "string" || !parsed.items) return null;
    return parsed as ItemDropData;
  } catch {
    return null;
  }
}

async function download(): Promise<ItemDropData> {
  const rows = await fetchJsonWithTimeout<RawItemDropRow[]>(DROP_TABLES_URL);
  if (!Array.isArray(rows)) throw new Error("The drop tables returned an unexpected shape.");
  const data = compactItemDrops(rows, { fetchedAt: new Date().toISOString(), source: DROP_TABLES_SOURCE });
  if (Object.keys(data.items).length === 0) throw new Error("The drop tables contained no items.");
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(ITEM_DROPS_PATH, JSON.stringify(data), "utf8");
  return data;
}

function remember(data: ItemDropData) {
  memory = { data, names: Object.keys(data.items).sort((a, b) => a.localeCompare(b)) };
  return memory;
}

/**
 * Every item's drop sources from the official drop tables, cached in memory and in `.void-ledger/item-drops.json`.
 * Downloads when there is no copy or it is a day old; a failed download keeps the older copy.
 */
export async function loadItemDrops(): Promise<LoadedItemDrops> {
  if (memory && isFresh(memory.data)) return memory;

  const cached = memory?.data ?? (await readCache());
  if (cached && isFresh(cached)) return remember(cached);

  if (Date.now() - lastFailureAt > RETRY_AFTER_FAILURE_MS) {
    try {
      inFlight ??= download().finally(() => {
        inFlight = null;
      });
      return remember(await inFlight);
    } catch (error) {
      lastFailureAt = Date.now();
      lastFailureMessage = error instanceof Error ? error.message : "Drop table download failed.";
    }
  }

  if (cached) return { ...remember(cached), error: lastFailureMessage || undefined };
  return { data: null, names: [], error: lastFailureMessage || "Drop tables are not downloaded yet." };
}
