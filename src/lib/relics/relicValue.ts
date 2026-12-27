import type { RelicDropData, RelicDropEntry, RelicPriceInfo, RelicValue, RewardValue } from "./types";

/** A price backed by fewer sell orders than this is flagged low confidence. */
export const LOW_CONFIDENCE_MIN_SELL_ORDERS = 3;
/** A relic is flagged when this share of its drop chance has a thin or missing price. */
export const LOW_CONFIDENCE_CHANCE_SHARE = 0.25;

export type PriceLookup = (slug: string) => RelicPriceInfo | null;

function sellOrdersBehind(price: RelicPriceInfo) {
  return price.sellOrderCount ?? price.volume;
}

export function computeRewardValue(
  reward: RelicDropEntry["rewards"][number],
  ducats: RelicDropData["ducats"],
  lookup: PriceLookup
): RewardValue {
  const price = reward.slug ? lookup(reward.slug) : null;
  const usable = price !== null && price.medianOnlineSell > 0;
  const orders = price ? (price.sellOrderCount ?? null) : null;

  return {
    name: reward.name,
    slug: reward.slug,
    rarity: reward.rarity,
    chance: reward.chance,
    price: usable ? price.medianOnlineSell : null,
    priceState: reward.slug === null ? "no-market" : usable ? "priced" : "missing",
    sellOrders: orders,
    lowConfidence: usable && sellOrdersBehind(price) < LOW_CONFIDENCE_MIN_SELL_ORDERS,
    ducats: reward.slug && ducats[reward.slug] ? ducats[reward.slug] : null,
    priceFetchedAt: usable ? price.fetchedAt : null,
  };
}

/** Expected platinum and ducats of one relic at one refinement. Missing prices stay missing, never 0. */
export function computeRelicValue(relic: RelicDropEntry, ducats: RelicDropData["ducats"], lookup: PriceLookup): RelicValue {
  const rewards = relic.rewards.map((reward) => computeRewardValue(reward, ducats, lookup));

  let platinum = 0;
  let pricedChance = 0;
  let ducatTotal = 0;
  let ducatChance = 0;
  let unpricedChance = 0;
  let thinChance = 0;
  const times: number[] = [];

  for (const reward of rewards) {
    const share = reward.chance / 100;
    if (reward.price !== null) {
      platinum += share * reward.price;
      pricedChance += share;
      if (reward.lowConfidence) thinChance += share;
      const at = reward.priceFetchedAt ? new Date(reward.priceFetchedAt).getTime() : Number.NaN;
      if (Number.isFinite(at)) times.push(at);
    } else if (reward.priceState === "missing") {
      unpricedChance += share;
    }
    if (reward.ducats !== null) {
      ducatTotal += share * reward.ducats;
      ducatChance += share;
    }
  }

  return {
    uniqueName: relic.uniqueName,
    name: relic.name,
    era: relic.era,
    code: relic.code,
    refinement: relic.refinement,
    vaulted: relic.vaulted,
    rewards,
    expectedPlatinum: pricedChance > 0 ? round2(platinum) : null,
    expectedDucats: ducatChance > 0 ? round2(ducatTotal) : null,
    unpricedChance: round4(unpricedChance),
    lowConfidence: unpricedChance + thinChance >= LOW_CONFIDENCE_CHANCE_SHARE || pricedChance === 0,
    oldestPriceAt: times.length > 0 ? new Date(Math.min(...times)).toISOString() : null,
    newestPriceAt: times.length > 0 ? new Date(Math.max(...times)).toISOString() : null,
  };
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function round4(value: number) {
  return Math.round(value * 10000) / 10000;
}
