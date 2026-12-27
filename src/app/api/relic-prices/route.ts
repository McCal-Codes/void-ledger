import { NextRequest, NextResponse } from "next/server";
import { getOverwolfInventoryStatus } from "@/lib/account/overwolfSnapshotStatus";
import { readPrimePartMarketPrices, refreshPrimePartMarketPrices } from "@/lib/api/warframeMarket";
import { findRelic, indexRelicDrops } from "@/lib/relics/dropData";
import { loadRelicDropData } from "@/lib/relics/dropDataStore";
import type { OwnedRelicValue } from "@/lib/relics/crackNow";
import { computeRelicValue } from "@/lib/relics/relicValue";
import type { RelicDropData, RelicDropEntry, RelicPriceInfo } from "@/lib/relics/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Prices fetched per refresh request. warframe.market is rate limited, so a big inventory takes a few clicks. */
const PRICE_REFRESH_BATCH = 60;
const PRICE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

let priceRefreshInFlight: Promise<unknown> | null = null;

function rewardNames(relics: RelicDropEntry[]) {
  const names = new Set<string>();
  for (const relic of relics) {
    for (const reward of relic.rewards) {
      if (reward.slug) names.add(reward.name);
    }
  }
  return [...names];
}

async function readPrices(relics: RelicDropEntry[]) {
  const names = rewardNames(relics);
  const result = await readPrimePartMarketPrices(names, { maxAgeMs: PRICE_MAX_AGE_MS });
  const bySlug = new Map<string, RelicPriceInfo>();
  for (const price of result.prices.values()) {
    bySlug.set(price.marketUrlName, {
      medianOnlineSell: price.medianOnlineSell,
      sellOrderCount: typeof price.sellOrderCount === "number" ? price.sellOrderCount : null,
      volume: price.volume,
      fetchedAt: new Date(price.lastUpdated).toISOString(),
    });
  }
  return { bySlug, names, status: result.status };
}

async function refreshPrices(relics: RelicDropEntry[]) {
  const before = await readPrices(relics);
  const retryable = new Set(before.status.issues.filter((issue) => issue.retryable).map((issue) => issue.partName));
  const batch = before.names.filter((name) => retryable.has(name)).slice(0, PRICE_REFRESH_BATCH);

  if (batch.length === 0) return { attempted: 0, remaining: 0, fetched: 0, failed: 0 };

  priceRefreshInFlight ??= refreshPrimePartMarketPrices(batch, { mode: "retry-issues", maxAgeMs: PRICE_MAX_AGE_MS }).finally(
    () => {
      priceRefreshInFlight = null;
    }
  );
  const result = (await priceRefreshInFlight) as Awaited<ReturnType<typeof refreshPrimePartMarketPrices>>;
  return {
    attempted: batch.length,
    remaining: Math.max(0, retryable.size - batch.length),
    fetched: result.status.fetched,
    failed: result.status.failed,
  };
}

function ownedRelics(items: { itemType: string; name: string; quantity: number; category: string }[], data: RelicDropData) {
  const index = indexRelicDrops(data);
  const quantities = new Map<string, { entry: RelicDropEntry; quantity: number }>();
  let unresolved = 0;

  for (const item of items) {
    if (item.category !== "Relic") continue;
    const entry = findRelic(index, item.itemType, item.name);
    if (!entry) {
      unresolved += item.quantity;
      continue;
    }
    const existing = quantities.get(entry.uniqueName);
    if (existing) existing.quantity += item.quantity;
    else quantities.set(entry.uniqueName, { entry, quantity: item.quantity });
  }

  return { owned: [...quantities.values()], unresolved };
}

type RefreshMode = "drops" | "prices" | "all" | null;

/**
 * Refreshing downloads from the internet, so it only happens on a POST from this app's own pages. A page on
 * another site can still send a simple POST to 127.0.0.1, so cross-site requests are refused.
 */
function isSameOriginRequest(request: NextRequest) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/** Read-only: GET never downloads drop data or prices beyond the daily automatic refresh. */
export async function GET(request: NextRequest) {
  return buildRelicPrices(request, null);
}

/** `POST /api/relic-prices?refresh=drops|prices|all` refreshes, then answers like GET. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Cross-site refresh requests are refused." }, { status: 403 });
  }
  const value = request.nextUrl.searchParams.get("refresh");
  const refresh: RefreshMode = value === "drops" || value === "prices" || value === "all" ? value : null;
  if (!refresh) {
    return NextResponse.json({ error: "Use refresh=drops, prices or all." }, { status: 400 });
  }
  return buildRelicPrices(request, refresh);
}

async function buildRelicPrices(request: NextRequest, refresh: RefreshMode) {
  const params = request.nextUrl.searchParams;
  const relicKey = params.get("relic");
  const includeOwned = params.get("owned") !== "0";

  const loaded = await loadRelicDropData({ force: refresh === "drops" || refresh === "all" });
  if (!loaded.data) {
    return NextResponse.json(
      { error: loaded.status.refreshError ?? "Relic drop data is not available.", drops: loaded.status },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  const data = loaded.data;
  const index = indexRelicDrops(data);

  const selectedEntry = relicKey ? findRelic(index, relicKey) : null;
  const account = includeOwned
    ? await getOverwolfInventoryStatus({ limit: 5000 })
    : null;
  const { owned, unresolved } =
    account?.hasSnapshot && account.items ? ownedRelics(account.items, data) : { owned: [], unresolved: 0 };

  const scope = [...owned.map((row) => row.entry), ...(selectedEntry ? [selectedEntry] : [])];
  const refreshed = refresh === "prices" || refresh === "all" ? await refreshPrices(scope) : null;
  const prices = await readPrices(scope);
  const lookup = (slug: string) => prices.bySlug.get(slug) ?? null;

  const ownedValues: OwnedRelicValue[] = owned
    .map(({ entry, quantity }) => ({ ...computeRelicValue(entry, data.ducats, lookup), quantity }))
    .toSorted((a, b) => (b.expectedPlatinum ?? -1) - (a.expectedPlatinum ?? -1) || a.name.localeCompare(b.name));

  const fetchedTimes = [...prices.bySlug.values()].map((price) => price.fetchedAt).toSorted();
  const priceRange = { oldest: fetchedTimes.at(0) ?? null, newest: fetchedTimes.at(-1) ?? null };

  return NextResponse.json(
    {
      generatedAt: new Date().toISOString(),
      drops: { ...loaded.status, sources: data.sources },
      prices: {
        requested: prices.status.requested,
        priced: prices.status.priced,
        missing: prices.status.missing,
        stale: prices.status.stale,
        unavailable: prices.status.unavailable,
        oldestFetchedAt: priceRange.oldest,
        newestFetchedAt: priceRange.newest,
        refreshed,
      },
      account: account
        ? {
            hasSnapshot: account.hasSnapshot,
            isSimulated: account.isSimulated ?? false,
            receivedAt: account.receivedAt ?? null,
            ageSeconds: account.ageSeconds ?? null,
          }
        : null,
      unresolvedRelicCopies: unresolved,
      owned: ownedValues,
      selected: selectedEntry ? computeRelicValue(selectedEntry, data.ducats, lookup) : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
