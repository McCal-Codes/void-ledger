/** One row of the official drop tables as parsed by WFCD (drops.warframestat.us `all.slim.json`). */
export type RawItemDropRow = { place?: unknown; item?: unknown; rarity?: unknown; chance?: unknown };

/**
 * Where an item drops:
 * - mission: a node's reward table, with its rotation when the mission has rotations
 * - enemy: a kill drop, chance per kill
 * - other: anything else (bounty stages, caches, Duviri and so on), shown as written
 */
export type ItemDropSource = {
  kind: "mission" | "enemy" | "other";
  /** The place as written, without the HTML tags. */
  place: string;
  planet?: string;
  node?: string;
  missionType?: string;
  rotation?: "A" | "B" | "C";
  /** Percent. */
  chance: number;
  rarity?: string;
};

export type ItemDropData = {
  version: 1;
  fetchedAt: string;
  source: string;
  /** Item name to its drop sources, highest chance first. */
  items: Record<string, ItemDropSource[]>;
};

// "Mercury/Apollodorus (Survival), Rotation B" or "Mercury/Elion (Capture)"
const MISSION_PLACE = /^([^/]+)\/(.+?) \(([^)]+)\)(?:, Rotation ([ABC]))?$/;

function stripTags(value: string) {
  return value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

function readChance(value: unknown) {
  const chance = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(chance) && chance > 0 ? chance : null;
}

export function parseDropPlace(rawPlace: string): Omit<ItemDropSource, "chance" | "rarity"> {
  const place = stripTags(rawPlace);
  const mission = MISSION_PLACE.exec(place);
  if (mission) {
    return {
      kind: "mission",
      place,
      planet: mission[1],
      node: mission[2],
      missionType: mission[3],
      rotation: mission[4] as ItemDropSource["rotation"],
    };
  }
  // Enemy rows are a bare enemy name. Every table with a slash or comma is some other kind of reward.
  return { kind: /[/,]/.test(place) ? "other" : "enemy", place };
}

/** Groups every drop-table row by item, keeping the best chance once per place. */
export function compactItemDrops(rows: RawItemDropRow[], meta: { fetchedAt: string; source: string }): ItemDropData {
  const byItem = new Map<string, Map<string, ItemDropSource>>();
  for (const row of rows) {
    const item = typeof row.item === "string" ? stripTags(row.item) : "";
    const chance = readChance(row.chance);
    if (!item || chance === null || typeof row.place !== "string") continue;

    const source: ItemDropSource = {
      ...parseDropPlace(row.place),
      chance,
      rarity: typeof row.rarity === "string" ? row.rarity : undefined,
    };
    const places = byItem.get(item) ?? new Map<string, ItemDropSource>();
    const existing = places.get(source.place);
    if (!existing || existing.chance < source.chance) places.set(source.place, source);
    byItem.set(item, places);
  }

  const items: Record<string, ItemDropSource[]> = {};
  for (const [item, places] of byItem) {
    items[item] = [...places.values()].sort((a, b) => b.chance - a.chance);
  }
  return { version: 1, fetchedAt: meta.fetchedAt, source: meta.source, items };
}

/** Item names that start with the query first, then names that contain it. */
export function searchItemNames(names: string[], query: string, limit = 12): string[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const name of names) {
    const lower = name.toLowerCase();
    if (lower.startsWith(needle)) starts.push(name);
    else if (lower.includes(needle)) contains.push(name);
  }
  const byLength = (a: string, b: string) => a.length - b.length || a.localeCompare(b);
  return [...starts.sort(byLength), ...contains.sort(byLength)].slice(0, limit);
}

/**
 * How a mission reads in lists: the activity as the title and where it is as the place.
 * "Survival" at "Apollodorus (Mercury)"; "Level 5 - 15 Cetus Bounty" at "Cetus (Earth)";
 * Duviri's "Endless: Tier 1 (Normal)" becomes "Duviri Endless (Normal)" at "Tier 1".
 */
export function missionTitleAndPlace(source: ItemDropSource): { title: string; place: string } {
  if (source.planet === "Duviri" && source.node?.includes(":")) {
    const [mode, ...rest] = source.node.split(":");
    return { title: `Duviri ${mode.trim()} (${source.missionType})`, place: rest.join(":").trim() };
  }
  return { title: source.missionType ?? source.place, place: `${source.node} (${source.planet})` };
}

export function isBounty(source: ItemDropSource) {
  return source.kind === "mission" && /bounty/i.test(source.missionType ?? "");
}

/** Rotations or runs it takes on average to see one drop. */
export function expectedTries(chance: number) {
  return Math.max(1, Math.round(100 / chance));
}

/** Drops with the same activity, rotation and chance, merged into one line that lists every place. */
export type DropSourceGroup = {
  title: string;
  places: string[];
  rotation?: ItemDropSource["rotation"];
  chance: number;
  kind: ItemDropSource["kind"];
  bounty: boolean;
};

/** Many nodes share one reward table, so the same drop is listed once with all of its places. */
export function groupDropSources(sources: ItemDropSource[]): DropSourceGroup[] {
  const groups = new Map<string, DropSourceGroup>();
  for (const source of sources) {
    if (source.kind !== "mission") {
      groups.set(`${source.kind}|${source.place}`, {
        title: source.place,
        places: [],
        chance: source.chance,
        kind: source.kind,
        bounty: false,
      });
      continue;
    }
    const { title, place } = missionTitleAndPlace(source);
    const key = `${title}|${source.rotation ?? ""}|${source.chance}`;
    const group = groups.get(key);
    if (group) group.places.push(place);
    else groups.set(key, { title, places: [place], rotation: source.rotation, chance: source.chance, kind: "mission", bounty: isBounty(source) });
  }
  return [...groups.values()].sort((a, b) => b.chance - a.chance);
}

export type FarmTogetherStop = {
  /** The activity, such as "Spy". */
  title: string;
  /** Every place with this same set of drops, such as "Suisei (Mercury)". */
  places: string[];
  drops: { item: string; rotation?: ItemDropSource["rotation"]; chance: number }[];
};

/**
 * Missions where two or more of the wanted items drop, best combined chance first (the wanted drops to expect per run,
 * so more items rank higher without letting a pile of tiny chances win). Places with the same activity and the same
 * drops are merged into one stop.
 */
export function farmTogether(dropsByItem: Record<string, ItemDropSource[]>, limit = 6): FarmTogetherStop[] {
  const byMission = new Map<string, { title: string; place: string; drops: FarmTogetherStop["drops"] }>();
  for (const [item, sources] of Object.entries(dropsByItem)) {
    // An item counts once per mission, at its best rotation.
    const bestPerMission = new Map<string, ItemDropSource>();
    for (const source of sources) {
      if (source.kind !== "mission") continue;
      const { title, place } = missionTitleAndPlace(source);
      const key = `${title}|${place}`;
      const best = bestPerMission.get(key);
      if (!best || best.chance < source.chance) bestPerMission.set(key, source);
    }
    for (const [key, source] of bestPerMission) {
      const { title, place } = missionTitleAndPlace(source);
      const mission = byMission.get(key) ?? { title, place, drops: [] };
      mission.drops.push({ item, rotation: source.rotation, chance: source.chance });
      byMission.set(key, mission);
    }
  }

  const stops = new Map<string, FarmTogetherStop>();
  for (const mission of byMission.values()) {
    if (mission.drops.length < 2) continue;
    const drops = [...mission.drops].sort((a, b) => b.chance - a.chance || a.item.localeCompare(b.item));
    const signature = `${mission.title}|${drops.map((drop) => `${drop.item}:${drop.rotation ?? ""}:${drop.chance}`).join(",")}`;
    const stop = stops.get(signature);
    if (stop) stop.places.push(mission.place);
    else stops.set(signature, { title: mission.title, places: [mission.place], drops });
  }

  const total = (stop: FarmTogetherStop) => stop.drops.reduce((sum, drop) => sum + drop.chance, 0);
  return [...stops.values()]
    .sort((a, b) => total(b) - total(a) || b.drops.length - a.drops.length)
    .slice(0, limit);
}
/** Owned copies per mod name (lowercase), summed over ranked and unranked stacks. */
export function ownedModCounts(items: { name: string; category: string; quantity: number }[]) {
  const counts: Record<string, number> = {};
  for (const item of items) {
    if (item.category !== "Mod") continue;
    const key = item.name.toLowerCase();
    counts[key] = (counts[key] ?? 0) + (Number.isFinite(item.quantity) ? item.quantity : 0);
  }
  return counts;
}
