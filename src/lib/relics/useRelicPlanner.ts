"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchJson } from "@/lib/http/json";
import type { FissureLike, OwnedRelicValue } from "./crackNow";
import type { RelicValue } from "./types";

export type RelicPricesResponse = {
  generatedAt: string;
  drops: {
    fetchedAt: string | null;
    ageSeconds: number | null;
    stale: boolean;
    refreshed: boolean;
    refreshError?: string;
  };
  prices: {
    requested: number;
    priced: number;
    missing: number;
    stale: number;
    unavailable: number;
    oldestFetchedAt: string | null;
    newestFetchedAt: string | null;
    refreshed: { attempted: number; remaining: number; fetched: number; failed: number } | null;
  };
  account: { hasSnapshot: boolean; isSimulated: boolean; receivedAt: string | null; ageSeconds: number | null } | null;
  unresolvedRelicCopies: number;
  owned: OwnedRelicValue[];
  selected: RelicValue | null;
};

export type RelicWatchResponse = {
  checkedAt: string;
  found: boolean;
  readable?: boolean;
  reason?: string;
  gameProbablyRunning?: boolean;
  ageSeconds?: number;
  lastModified?: string;
  lastRelic?: { uniqueName: string; name: string | null; secondsBeforeLatestLogLine: number | null } | null;
  relicTimer?: { open: boolean; seconds: number | null };
};

const WATCH_POLL_MS = 8000;
const FISSURE_POLL_MS = 60_000;
const CLOCK_TICK_MS = 30_000;

function usePageVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

const messages = (what: string) => ({
  errorMessage: `${what} failed.`,
  emptyMessage: `${what} response was empty.`,
  invalidMessage: `${what} response was not valid JSON.`,
});

export function useRelicPlanner() {
  const visible = usePageVisible();
  const [now, setNow] = useState(() => Date.now());
  const [prices, setPrices] = useState<RelicPricesResponse | null>(null);
  const [pricesError, setPricesError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"load" | "drops" | "prices" | null>("load");
  const [fissures, setFissures] = useState<FissureLike[]>([]);
  const [fissuresError, setFissuresError] = useState<string | null>(null);
  const [watch, setWatch] = useState<RelicWatchResponse | null>(null);
  const [picked, setPicked] = useState<RelicValue | null>(null);
  const pickedKey = useRef<string | null>(null);

  const runLoad = useCallback(async (refresh?: "drops" | "prices") => {
    try {
      const query = refresh ? `?refresh=${refresh}` : "";
      const data = await fetchJson<RelicPricesResponse>(`/api/relic-prices${query}`, undefined, messages("Relic prices"));
      setPrices(data);
      setPricesError(null);
    } catch (error) {
      setPricesError(error instanceof Error ? error.message : "Relic prices failed.");
    } finally {
      setBusy(null);
      pickedKey.current = null; // re-read the picked relic with the new prices
    }
  }, []);

  const load = useCallback(
    (refresh?: "drops" | "prices") => {
      setBusy(refresh ?? "load");
      return runLoad(refresh);
    },
    [runLoad]
  );

  useEffect(() => {
    // Subscribing to the first response; setState happens only after the fetch resolves.
    const timer = setTimeout(() => void runLoad(), 0);
    return () => clearTimeout(timer);
  }, [runLoad]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const run = async () => {
      try {
        const data = await fetchJson<unknown>("/api/fissures", { cache: "no-store" }, messages("Fissures"));
        if (cancelled) return;
        setFissures(Array.isArray(data) ? (data as FissureLike[]) : []);
        setFissuresError(null);
        setNow(Date.now());
      } catch (error) {
        if (!cancelled) setFissuresError(error instanceof Error ? error.message : "Fissures failed.");
      }
    };
    void run();
    const id = setInterval(run, FISSURE_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const run = async () => {
      try {
        const data = await fetchJson<RelicWatchResponse>("/api/relic-watch", { cache: "no-store" }, messages("Relic watch"));
        if (cancelled) return;
        setWatch(data);
        const key = data.lastRelic?.uniqueName ?? null;
        if (key && key !== pickedKey.current) {
          pickedKey.current = key;
          const detail = await fetchJson<RelicPricesResponse>(
            `/api/relic-prices?owned=0&relic=${encodeURIComponent(key)}`,
            { cache: "no-store" },
            messages("Relic detail")
          );
          if (!cancelled) setPicked(detail.selected);
        }
      } catch {
        if (!cancelled) setWatch(null);
      }
    };
    void run();
    const id = setInterval(run, WATCH_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [visible]);

  return { now, prices, pricesError, busy, load, fissures, fissuresError, watch, picked };
}
