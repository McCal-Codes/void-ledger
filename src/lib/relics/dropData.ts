import type {
  DropRarity,
  RelicDropData,
  RelicDropEntry,
  RelicDropReward,
  RelicEra,
  RelicRefinementName,
} from "./types";

/** Shapes of the public sources, reduced to the fields Void Ledger reads. */
export type RawRelicReward = {
  chance?: number;
  rarity?: string;
  item?: { name?: string; warframeMarket?: { urlName?: string } };
};
export type RawRelic = {
  uniqueName?: string;
  name?: string;
  vaulted?: boolean;
  rewards?: RawRelicReward[];
};
export type RawMarketItem = { slug?: string; ducats?: number };
/** One row of the official drop tables as parsed by WFCD (drops.warframestat.us `all.slim.json`). */
export type RawDropRow = { place?: string; item?: string };

const RELIC_NAME = /^(Lith|Meso|Neo|Axi) ([A-Z]\d+) (Intact|Exceptional|Flawless|Radiant)$/;
const STORE_PREFIX = "/Lotus/StoreItems";

const DROP_TABLE_RELIC = /^(Lith|Meso|Neo|Axi) ([A-Z]\d+) Relic$/;

/**
 * Relics that some mission, bounty or other reward table drops right now, as "Era Code" (for example "Lith A14").
 * A relic missing from every drop table is vaulted. The WFCD Relics.json `vaulted` flag lags behind new Primes and
 * Prime Legends, so this list decides instead when it is available.
 */
export function droppingRelicsFromDropTables(rows: RawDropRow[]) {
  const dropping = new Set<string>();
  for (const row of rows) {
    const match = typeof row.item === "string" ? DROP_TABLE_RELIC.exec(row.item.trim()) : null;
    if (match) dropping.add(`${match[1]} ${match[2]}`);
  }
  return dropping;
}

export function parseRelicName(name: string) {
  const match = RELIC_NAME.exec(name.trim());
  if (!match) return null;
  return { era: match[1] as RelicEra, code: match[2], refinement: match[3] as RelicRefinementName };
}

/** `/Lotus/StoreItems/Types/...` (as written in EE.log) to `/Lotus/Types/...` (as stored in the drop data). */
export function storePathToUniqueName(path: string) {
  return path.startsWith(`${STORE_PREFIX}/`) ? `/Lotus${path.slice(STORE_PREFIX.length)}` : path;
}

/**
 * The source's own rarity labels are unreliable (the 25.33 percent drops are labelled Uncommon), and the
 * Radiant table is not ordered by rarity, so rarity comes from the Intact table: highest chance is Common,
 * lowest is Rare, the rest Uncommon. Returns a map from reward name to rarity.
 */
export function rarityFromIntactChances(rewards: { name: string; chance: number }[]) {
  const distinct = [...new Set(rewards.map((reward) => reward.chance))].sort((a, b) => b - a);
  const result = new Map<string, DropRarity>();
  for (const reward of rewards) {
    const rank = distinct.indexOf(reward.chance);
    const rarity: DropRarity =
      distinct.length < 3 ? (rank === 0 ? "Common" : "Rare") : rank === 0 ? "Common" : rank === distinct.length - 1 ? "Rare" : "Uncommon";
    result.set(reward.name, rarity);
  }
  return result;
}

function readReward(raw: RawRelicReward): Omit<RelicDropReward, "rarity"> | null {
  const name = raw.item?.name;
  if (typeof name !== "string" || !name || typeof raw.chance !== "number" || !Number.isFinite(raw.chance)) {
    return null;
  }
  return { name, slug: raw.item?.warframeMarket?.urlName ?? null, chance: raw.chance };
}

/** Keeps the Lith, Meso, Neo and Axi relics that have a refinement, with their six rewards each. */
export function compactRelicDrops(
  rawRelics: RawRelic[],
  rawMarketItems: RawMarketItem[],
  meta: { fetchedAt: string; relicsSource: string; itemsSource: string; vaultedSource?: string },
  /** From `droppingRelicsFromDropTables`. Without it, the relic source's own `vaulted` flag is used. */
  droppingRelics?: Set<string>
): RelicDropData {
  const rarityByGroup = new Map<string, Map<string, DropRarity>>();
  const parsed: { raw: RawRelic; info: NonNullable<ReturnType<typeof parseRelicName>>; rewards: Omit<RelicDropReward, "rarity">[] }[] = [];

  for (const raw of rawRelics) {
    const info = typeof raw.name === "string" ? parseRelicName(raw.name) : null;
    if (!info || typeof raw.uniqueName !== "string") continue;
    const rewards = (raw.rewards ?? []).map(readReward).filter((reward) => reward !== null);
    if (rewards.length === 0) continue;
    parsed.push({ raw, info, rewards });
    if (info.refinement === "Intact") {
      rarityByGroup.set(`${info.era} ${info.code}`, rarityFromIntactChances(rewards));
    }
  }

  const ducatsBySlug = new Map<string, number>();
  for (const item of rawMarketItems) {
    if (typeof item.slug === "string" && typeof item.ducats === "number" && item.ducats > 0) {
      ducatsBySlug.set(item.slug, item.ducats);
    }
  }

  const ducats: Record<string, number> = {};
  const relics: RelicDropEntry[] = parsed.map(({ raw, info, rewards }) => {
    const rarities = rarityByGroup.get(`${info.era} ${info.code}`);
    const withRarity = rewards.map((reward): RelicDropReward => {
      if (reward.slug && ducatsBySlug.has(reward.slug)) ducats[reward.slug] = ducatsBySlug.get(reward.slug) as number;
      return { ...reward, rarity: rarities?.get(reward.name) ?? "Common" };
    });
    return {
      uniqueName: raw.uniqueName as string,
      name: raw.name as string,
      era: info.era,
      code: info.code,
      refinement: info.refinement,
      vaulted: droppingRelics ? !droppingRelics.has(`${info.era} ${info.code}`) : raw.vaulted === true,
      rewards: withRarity,
    };
  });

  return {
    version: 2,
    fetchedAt: meta.fetchedAt,
    sources: {
      relics: meta.relicsSource,
      items: meta.itemsSource,
      vaulted: droppingRelics ? (meta.vaultedSource ?? "drop tables") : meta.relicsSource,
    },
    ducats,
    relics,
  };
}

export type RelicDropIndex = {
  byUniqueName: Map<string, RelicDropEntry>;
  byName: Map<string, RelicDropEntry>;
};

export function indexRelicDrops(data: RelicDropData): RelicDropIndex {
  const byUniqueName = new Map<string, RelicDropEntry>();
  const byName = new Map<string, RelicDropEntry>();
  for (const relic of data.relics) {
    byUniqueName.set(relic.uniqueName, relic);
    byName.set(relic.name.toLowerCase(), relic);
  }
  return { byUniqueName, byName };
}

/** Finds a relic by game path (store or plain), or by display name. */
export function findRelic(index: RelicDropIndex, ...keys: (string | undefined)[]) {
  for (const key of keys) {
    if (!key) continue;
    const found = index.byUniqueName.get(storePathToUniqueName(key)) ?? index.byName.get(key.trim().toLowerCase());
    if (found) return found;
  }
  return null;
}
