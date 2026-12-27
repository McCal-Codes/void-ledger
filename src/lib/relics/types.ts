export const RELIC_ERAS = ["Lith", "Meso", "Neo", "Axi"] as const;
export type RelicEra = (typeof RELIC_ERAS)[number];

export const RELIC_REFINEMENTS = ["Intact", "Exceptional", "Flawless", "Radiant"] as const;
export type RelicRefinementName = (typeof RELIC_REFINEMENTS)[number];

export type DropRarity = "Common" | "Uncommon" | "Rare";

/** One of the six rewards of one relic at one refinement. `chance` is a percent (0 to 100). */
export type RelicDropReward = {
  name: string;
  /** warframe.market slug, or null when the reward cannot be traded (Forma, Kuva, Riven Sliver). */
  slug: string | null;
  chance: number;
  rarity: DropRarity;
};

export type RelicDropEntry = {
  /** Game path of this relic at this refinement, e.g. /Lotus/Types/Game/Projections/T1VoidProjectionGBronze. */
  uniqueName: string;
  /** Display name, e.g. "Neo H5 Intact". */
  name: string;
  era: RelicEra;
  code: string;
  refinement: RelicRefinementName;
  vaulted: boolean;
  rewards: RelicDropReward[];
};

export type RelicDropData = {
  /** 2: `vaulted` comes from the official drop tables when they could be read (see `sources.vaulted`). */
  version: 2;
  fetchedAt: string;
  /** `vaulted` names where the vaulted flags came from: the drop tables, or the relic source's own flag as a fallback. */
  sources: { relics: string; items: string; vaulted: string };
  /** Ducat value by warframe.market slug, only for slugs that appear in a relic reward. */
  ducats: Record<string, number>;
  relics: RelicDropEntry[];
};

/** What the market cache knows about one item (see MarketPrice in src/types/market.ts). */
export type RelicPriceInfo = {
  /** Median of the cheapest online sell orders. 0 or less means "no sell orders". */
  medianOnlineSell: number;
  /** Number of sell orders behind the median, or null for cache entries saved before it was recorded. */
  sellOrderCount: number | null;
  /** Sell plus buy orders seen, used when sellOrderCount is unknown. */
  volume: number;
  fetchedAt: string;
};

export type RewardValue = {
  name: string;
  slug: string | null;
  rarity: DropRarity;
  chance: number;
  /** Platinum, or null when there is no usable price. Never 0 for "unknown". */
  price: number | null;
  /** Why there is no price: "no-market" means the item cannot be traded, "missing" means not fetched or no orders. */
  priceState: "priced" | "no-market" | "missing";
  sellOrders: number | null;
  lowConfidence: boolean;
  ducats: number | null;
  priceFetchedAt: string | null;
};

export type RelicValue = {
  uniqueName: string;
  name: string;
  era: RelicEra;
  code: string;
  refinement: RelicRefinementName;
  vaulted: boolean;
  rewards: RewardValue[];
  /** Sum of chance times price over priced rewards, or null when nothing is priced. */
  expectedPlatinum: number | null;
  /** Sum of chance times ducats over rewards with a ducat value, or null when none has one. */
  expectedDucats: number | null;
  /** Share (0 to 1) of the drop chance that sits on tradable rewards with no usable price. */
  unpricedChance: number;
  /** True when a price is thin or missing for enough of the drop chance that the total is rough. */
  lowConfidence: boolean;
  oldestPriceAt: string | null;
  newestPriceAt: string | null;
};
