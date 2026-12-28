"use client";

import { useEffect, useState } from "react";
import { readJsonResponse } from "@/lib/http/json";
import type { BaroVisitStatus } from "@/types/baro";

type BaroResponse = {
  activation?: string;
  expiry?: string;
  location?: string;
  character?: string;
  inventory?: unknown[];
};

/** Baro's current or next visit from /api/baro, or null until it loads or when it fails. */
export function useBaroVisit(): BaroVisitStatus | null {
  const [visit, setVisit] = useState<BaroVisitStatus | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadVisit() {
      try {
        const response = await fetch("/api/baro");
        if (!response.ok) return;
        const data = await readJsonResponse<BaroResponse>(response, {
          emptyMessage: "Baro status response was empty.",
          invalidMessage: "Baro status response was not valid JSON.",
        });
        if (cancelled) return;

        const activationMs = data.activation ? new Date(data.activation).getTime() : Number.NaN;
        const expiryMs = data.expiry ? new Date(data.expiry).getTime() : Number.NaN;
        const now = Date.now();

        setVisit({
          activation: data.activation,
          expiry: data.expiry,
          location: data.location,
          character: data.character,
          inventoryCount: Array.isArray(data.inventory) ? data.inventory.length : 0,
          isActive: Number.isFinite(activationMs) && Number.isFinite(expiryMs) && now >= activationMs && now <= expiryMs,
          fetchedAt: new Date().toISOString(),
        });
      } catch {
        // Pages still work without visit times.
      }
    }

    void loadVisit();

    return () => {
      cancelled = true;
    };
  }, []);

  return visit;
}
