"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Layers, Plus, Search, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  expectedTries,
  farmTogether,
  groupDropSources,
  type DropSourceGroup,
  type FarmTogetherStop,
  type ItemDropSource,
} from "@/lib/drops/itemDrops";
import { formatAge } from "@/lib/format/age";
import { fetchJson } from "@/lib/http/json";
import { useIsClient } from "@/lib/react/useIsClient";
import { useStore } from "@/lib/store/useStore";

const SOURCES_SHOWN = 5;
const SEARCH_DELAY_MS = 250;
const EMPTY_LIST: string[] = [];

type DropsResponse = {
  ok: boolean;
  fetchedAt?: string;
  items?: Record<string, ItemDropSource[]>;
  missing?: string[];
  error?: string;
};

type DropsState = {
  key: string;
  items: Record<string, ItemDropSource[]>;
  missing: string[];
  error: string | null;
};

function formatChance(chance: number) {
  return `${chance >= 10 ? chance.toFixed(1) : chance.toFixed(2)}%`;
}

function triesLabel(group: DropSourceGroup) {
  const tries = expectedTries(group.chance).toLocaleString("en-US");
  if (group.kind === "enemy") return `about ${tries} kills`;
  if (group.bounty) return `about ${tries} bounty runs`;
  if (group.rotation) return `about ${tries} rotations`;
  return `about ${tries} runs`;
}

function useItemSearch(query: string) {
  const [result, setResult] = useState<{ query: string; names: string[] }>({ query: "", names: [] });
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < 2) return undefined;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const body = await fetchJson<{ ok: boolean; names?: string[] }>(
          `/api/item-drops?q=${encodeURIComponent(trimmed)}`,
          { cache: "no-store" },
          { errorMessage: "Search failed.", emptyMessage: "Search was empty.", invalidMessage: "Search was not valid JSON." }
        );
        if (!cancelled) setResult({ query: trimmed, names: body.names ?? [] });
      } catch {
        if (!cancelled) setResult({ query: trimmed, names: [] });
      }
    }, SEARCH_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmed]);

  // Results for an older query are not shown while the new one loads.
  return trimmed.length >= 2 && result.query === trimmed ? result.names : null;
}

function useWantedDrops(wanted: string[]) {
  const key = wanted.join("\n");
  const [state, setState] = useState<DropsState | null>(null);

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    const params = new URLSearchParams();
    for (const name of key.split("\n")) params.append("item", name);

    fetchJson<DropsResponse>(`/api/item-drops?${params.toString()}`, { cache: "no-store" }, {
      errorMessage: "Drop tables are not available right now.",
      emptyMessage: "Drop table response was empty.",
      invalidMessage: "Drop table response was not valid JSON.",
    })
      .then((body) => {
        if (cancelled) return;
        if (!body.ok) throw new Error(body.error ?? "Drop tables are not available right now.");
        setState({ key, items: body.items ?? {}, missing: body.missing ?? [], error: null });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ key, items: {}, missing: [], error: error instanceof Error ? error.message : "Drop tables failed." });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [key]);

  return state && state.key === key ? state : null;
}

const PLACES_SHOWN = 3;

/** "Suisei (Mercury), Vesper (Venus), Unda (Venus) and 5 more", with every place in the tooltip. */
function PlaceList({ places }: { places: string[] }) {
  const extra = places.length - PLACES_SHOWN;
  return (
    <p className="text-xs text-zinc-400" title={extra > 0 ? places.join(", ") : undefined}>
      {places.slice(0, PLACES_SHOWN).join(", ")}
      {extra > 0 && ` and ${extra} more`}
    </p>
  );
}

function OwnedBadge({ count }: { count: number | null }) {
  if (count === null) return null;
  return count > 0 ? (
    <span className="rounded border border-green-500/30 bg-green-500/10 px-2 py-0.5 text-xs text-green-300">Owned {count}</span>
  ) : (
    <span className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-400">Not owned</span>
  );
}

function WantedModCard({ name, sources, owned, onRemove }: {
  name: string;
  sources: ItemDropSource[] | undefined;
  owned: number | null;
  onRemove: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const groups = useMemo(() => (sources ? groupDropSources(sources) : []), [sources]);
  const shown = showAll ? groups : groups.slice(0, SOURCES_SHOWN);

  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-900 p-5" aria-label={name}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold text-white">{name}</h3>
          <OwnedBadge count={owned} />
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-red-300"
          aria-label={`Remove ${name}`}
          title="Remove"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {sources === undefined ? (
        <p className="mt-3 text-sm text-zinc-500">Loading drop locations</p>
      ) : sources.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">Not in the drop tables. It may come from a vendor, quest or Nightwave instead.</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-zinc-800">
            {shown.map((group) => (
              <li key={`${group.title}|${group.rotation ?? ""}|${group.chance}`} className="flex items-baseline justify-between gap-4 py-2">
                <div className="min-w-0">
                  <p className="text-sm text-zinc-200">
                    {group.title}
                    {group.rotation && <span className="text-zinc-400">, Rotation {group.rotation}</span>}
                  </p>
                  {group.places.length > 0 && <PlaceList places={group.places} />}
                  <p className="text-xs text-zinc-500">{triesLabel(group)}</p>
                </div>
                <span className="shrink-0 font-mono text-sm tabular-nums text-cyan-300">{formatChance(group.chance)}</span>
              </li>
            ))}
          </ul>
          {groups.length > SOURCES_SHOWN && (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="mt-2 inline-flex min-h-9 items-center text-sm text-blue-300 hover:text-blue-200"
            >
              {showAll ? "Show fewer" : `Show all ${groups.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function FarmTogetherCard({ stops }: { stops: FarmTogetherStop[] }) {
  return (
    <section className="mb-6 rounded-lg border border-zinc-800 bg-zinc-900 p-6" aria-labelledby="farm-together">
      <h3 id="farm-together" className="flex items-center gap-2 text-lg font-semibold text-white">
        <Layers className="h-5 w-5 text-purple-400" aria-hidden="true" />
        Farm these together
      </h3>
      <p className="mt-1 text-sm text-zinc-400">Missions where more than one of your wanted mods drops.</p>
      <ul className="mt-4 space-y-3">
        {stops.map((stop) => (
          <li key={`${stop.title}|${stop.places[0]}`} className="rounded border border-zinc-800 bg-black/30 p-3">
            <p className="font-medium text-zinc-100">{stop.title}</p>
            <PlaceList places={stop.places} />
            <div className="mt-2 flex flex-wrap gap-2">
              {stop.drops.map((drop) => (
                <span key={drop.item} className="rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-200">
                  {drop.item}
                  {drop.rotation && <span className="text-zinc-400"> · Rotation {drop.rotation}</span>}
                  <span className="font-mono tabular-nums text-cyan-300"> · {formatChance(drop.chance)}</span>
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ModsClientPage({ ownedCounts, snapshotAgeSeconds }: {
  /** Lowercase mod name to owned copies, or null without an AlecaFrame snapshot. */
  ownedCounts: Record<string, number> | null;
  snapshotAgeSeconds: number | null;
}) {
  const isClient = useIsClient();
  const savedWantedMods = useStore((state) => state.wantedMods);
  // Saved in the browser, so empty until hydration finishes.
  const wantedMods = isClient ? savedWantedMods : EMPTY_LIST;
  const updateWantedMods = useStore((state) => state.updateWantedMods);
  const [query, setQuery] = useState("");
  const suggestions = useItemSearch(query);
  const drops = useWantedDrops(wantedMods);
  const stops = useMemo(() => (drops ? farmTogether(drops.items) : []), [drops]);

  const addMod = (name: string) => {
    updateWantedMods([...wantedMods, name]);
    setQuery("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (suggestions && suggestions.length > 0) addMod(suggestions[0]);
  };

  return (
    <AppShell activeHref="/mods">
      <div className="mb-8">
        <h2 className="mb-2 text-3xl font-bold text-white">Mod Farming</h2>
        <p className="text-zinc-400">
          Pick the mods you want. Drop chances come from the official drop tables
          {ownedCounts ? `, owned counts from your AlecaFrame snapshot (${formatAge(snapshotAgeSeconds, { missing: "age unknown" })}).` : "."}
        </p>
        {!ownedCounts && (
          <p className="mt-1 text-sm text-zinc-500">Import from AlecaFrame in Settings to see how many of each you own.</p>
        )}
      </div>

      <form onSubmit={submit} className="mb-6 rounded-lg border border-zinc-800 bg-zinc-900 p-6" role="search">
        <label htmlFor="mod-search" className="text-sm text-zinc-400">
          Add a mod (any drop works, such as Serration, Blood Rush or Galvanized Chamber)
        </label>
        <div className="relative mt-2 flex gap-3">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" aria-hidden="true" />
          <input
            id="mod-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={60}
            autoComplete="off"
            placeholder="Search the drop tables"
            className="min-h-10 flex-1 rounded border border-zinc-700 bg-black/40 pl-9 pr-3 text-zinc-100 placeholder:text-zinc-600"
          />
        </div>
        {suggestions && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Matching items">
            {suggestions.length === 0 ? (
              <li className="text-sm text-zinc-500">Nothing in the drop tables matches. Vendor, quest and Nightwave items are not listed there.</li>
            ) : (
              suggestions.map((name) => {
                const added = wantedMods.includes(name);
                return (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => addMod(name)}
                      disabled={added}
                      className="inline-flex min-h-9 items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-3 text-sm text-zinc-100 hover:bg-zinc-700 disabled:cursor-default disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {name}
                      {added && <span className="text-zinc-400"> (added)</span>}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        )}
      </form>

      {drops?.error && (
        <p className="mb-6 rounded border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{drops.error}</p>
      )}

      {!isClient ? (
        <p className="text-sm text-zinc-500">Loading your mod list</p>
      ) : wantedMods.length === 0 ? (
        <p className="rounded-lg border border-zinc-800 bg-zinc-900 p-6 text-zinc-400">
          No mods picked yet. Search above to add the ones you are farming.
        </p>
      ) : (
        <>
          {stops.length > 0 && <FarmTogetherCard stops={stops} />}
          <div className="grid gap-6 lg:grid-cols-2">
            {wantedMods.map((name) => (
              <WantedModCard
                key={name}
                name={name}
                sources={drops ? (drops.items[name] ?? []) : undefined}
                owned={ownedCounts ? (ownedCounts[name.toLowerCase()] ?? 0) : null}
                onRemove={() => updateWantedMods(wantedMods.filter((wanted) => wanted !== name))}
              />
            ))}
          </div>
        </>
      )}
    </AppShell>
  );
}
