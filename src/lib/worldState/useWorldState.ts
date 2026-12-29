"use client";

import { useEffect, useState } from "react";
import { fetchJson } from "@/lib/http/json";
import type { WorldStateResponse } from "@/lib/api/warframeWorldState";

// Sorties, Archon Hunts and Nightwave acts change at most a few times a day.
const REFRESH_MS = 15 * 60 * 1000;

/** The live world state from /api/world-state, refreshed every 15 minutes. Null until it first loads. */
export function useWorldState(): WorldStateResponse | null {
  const [worldState, setWorldState] = useState<WorldStateResponse | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const body = await fetchJson<WorldStateResponse>("/api/world-state", { cache: "no-store" }, {
          errorMessage: "Unable to load world state.",
          emptyMessage: "World-state response was empty.",
          invalidMessage: "World-state response was not valid JSON.",
        });
        if (!cancelled && body.ok) setWorldState(body);
      } catch {
        // The checklist still works from the reset clock alone.
      }
    }

    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return worldState;
}
