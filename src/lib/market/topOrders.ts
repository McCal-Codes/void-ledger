export type WarframeMarketOrder = {
  platinum?: number;
  quantity?: number;
  type?: "sell" | "buy";
};

export type WarframeMarketTopOrdersResponse = {
  data?: {
    sell?: WarframeMarketOrder[];
    buy?: WarframeMarketOrder[];
  };
};

export type TopOrdersSummary = {
  lowestOnlineSell: number;
  medianOnlineSell: number;
  highestBuyOrder: number;
  liquidPlatEstimate: number;
  volume: number;
  sellOrderCount: number;
  buyOrderCount: number;
};

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function platinumValues(orders: WarframeMarketOrder[] | undefined) {
  return (orders ?? [])
    .map((order) => order.platinum)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
}

/** Reduces a warframe.market v2 `/orders/item/{slug}/top` response to the prices Void Ledger uses. */
export function summarizeTopOrders(body: WarframeMarketTopOrdersResponse): TopOrdersSummary {
  const sellPrices = platinumValues(body.data?.sell);
  const buyPrices = platinumValues(body.data?.buy);
  const lowestOnlineSell = sellPrices.length > 0 ? Math.min(...sellPrices) : 0;
  const highestBuyOrder = buyPrices.length > 0 ? Math.max(...buyPrices) : 0;

  return {
    lowestOnlineSell,
    medianOnlineSell: median(sellPrices),
    highestBuyOrder,
    liquidPlatEstimate: Math.max(highestBuyOrder, lowestOnlineSell),
    volume: sellPrices.length + buyPrices.length,
    sellOrderCount: sellPrices.length,
    buyOrderCount: buyPrices.length,
  };
}
