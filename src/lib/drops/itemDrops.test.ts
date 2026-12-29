import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compactItemDrops,
  expectedTries,
  farmTogether,
  groupDropSources,
  missionTitleAndPlace,
  ownedModCounts,
  parseDropPlace,
  searchItemNames,
} from "./itemDrops.ts";

const ROWS = [
  { place: "Mercury/Apollodorus (<b>Survival</b>), Rotation B", item: "Serration", rarity: "Rare", chance: 7.69 },
  { place: "Mercury/Apollodorus (<b>Survival</b>), Rotation B", item: "Hornet Strike", rarity: "Rare", chance: 7.69 },
  { place: "Mercury/Apollodorus (<b>Survival</b>), Rotation A", item: "Serration", rarity: "Rare", chance: 2 },
  { place: "Mercury/Odin (<b>Interception</b>), Rotation B", item: "Serration", rarity: "Rare", chance: 5.56 },
  { place: "Mercury/Odin (<b>Interception</b>), Rotation B", item: "Hornet Strike", rarity: "Rare", chance: 5.56 },
  { place: "Mercury/Elion (<b>Capture</b>)", item: "Vitality", rarity: "Uncommon", chance: 10.84 },
  { place: "Leaping Thrasher", item: "Condition Overload", rarity: "Legendary", chance: "0.02" },
  { place: "Duviri/Endless: Tier 4 (<b>Normal</b>)", item: "Condition Overload", rarity: "Rare", chance: 1.49 },
  { place: "Cetus/Level 5 - 15 Cetus Bounty, Rotation A, Stage 1", item: "Vitality", chance: 4 },
  { place: "Nowhere", item: "Broken", chance: "n/a" },
];

const DATA = compactItemDrops(ROWS, { fetchedAt: "2026-12-29T00:00:00Z", source: "test" });

test("drop-table places are read as missions, enemies or other rewards", () => {
  assert.deepEqual(parseDropPlace("Mercury/Apollodorus (<b>Survival</b>), Rotation B"), {
    kind: "mission",
    place: "Mercury/Apollodorus (Survival), Rotation B",
    planet: "Mercury",
    node: "Apollodorus",
    missionType: "Survival",
    rotation: "B",
  });
  assert.equal(parseDropPlace("Mercury/Elion (<b>Capture</b>)").rotation, undefined);
  assert.equal(parseDropPlace("Leaping Thrasher").kind, "enemy");
  assert.equal(parseDropPlace("Cetus/Level 5 - 15 Cetus Bounty, Rotation A, Stage 1").kind, "other");
});

test("rows are grouped by item, highest chance first, and bad chances are skipped", () => {
  assert.deepEqual(
    DATA.items.Serration.map((source) => source.chance),
    [7.69, 5.56, 2]
  );
  assert.equal(DATA.items["Condition Overload"][0].kind, "mission");
  assert.equal(DATA.items["Condition Overload"][1].chance, 0.02);
  assert.equal(DATA.items.Broken, undefined);
  assert.deepEqual(missionTitleAndPlace(DATA.items.Serration[0]), { title: "Survival", place: "Apollodorus (Mercury)" });
  assert.deepEqual(missionTitleAndPlace(DATA.items["Condition Overload"][0]), { title: "Duviri Endless (Normal)", place: "Tier 4" });
  assert.equal(expectedTries(7.69), 13);
  assert.equal(expectedTries(150), 1);
});

test("search puts names that start with the query first", () => {
  const names = ["Primed Continuity", "Continuity", "Serration", "Amalgam Serration", "Spectral Serration"];
  assert.deepEqual(searchItemNames(names, "serr"), ["Serration", "Amalgam Serration", "Spectral Serration"]);
  assert.deepEqual(searchItemNames(names, "c"), []);
});

test("the same drop on several nodes is listed once with every place", () => {
  const rows = [
    { place: "Mercury/Suisei (<b>Spy</b>), Rotation C", item: "Serration", chance: 8.6 },
    { place: "Venus/Vesper (<b>Spy</b>), Rotation C", item: "Serration", chance: 8.6 },
    { place: "Mercury/Apollodorus (<b>Survival</b>), Rotation B", item: "Serration", chance: 7.69 },
    { place: "Earth/Cetus (<b>Level 5 - 15 Cetus Bounty</b>), Rotation B", item: "Serration", chance: 30.6 },
    { place: "Leaping Thrasher", item: "Serration", chance: 0.02 },
  ];
  const groups = groupDropSources(compactItemDrops(rows, { fetchedAt: "", source: "" }).items.Serration);
  assert.deepEqual(
    groups.map((group) => [group.title, group.places, group.rotation, group.chance, group.bounty]),
    [
      ["Level 5 - 15 Cetus Bounty", ["Cetus (Earth)"], "B", 30.6, true],
      ["Spy", ["Suisei (Mercury)", "Vesper (Venus)"], "C", 8.6, false],
      ["Survival", ["Apollodorus (Mercury)"], "B", 7.69, false],
      ["Leaping Thrasher", [], undefined, 0.02, false],
    ]
  );
});

test("farm together ranks missions by combined chance and merges matching nodes", () => {
  const rows = [
    ...ROWS,
    { place: "Venus/Vesper (<b>Spy</b>), Rotation C", item: "Serration", chance: 8.6 },
    { place: "Venus/Vesper (<b>Spy</b>), Rotation C", item: "Hornet Strike", chance: 8.6 },
    { place: "Mercury/Suisei (<b>Spy</b>), Rotation C", item: "Serration", chance: 8.6 },
    { place: "Mercury/Suisei (<b>Spy</b>), Rotation C", item: "Hornet Strike", chance: 8.6 },
  ];
  const items = compactItemDrops(rows, { fetchedAt: "", source: "" }).items;
  const stops = farmTogether({ Serration: items.Serration, "Hornet Strike": items["Hornet Strike"], Vitality: items.Vitality });
  assert.deepEqual(
    stops.map((stop) => [stop.title, stop.places]),
    [
      ["Spy", ["Vesper (Venus)", "Suisei (Mercury)"]],
      ["Survival", ["Apollodorus (Mercury)"]],
      ["Interception", ["Odin (Mercury)"]],
    ]
  );
  // A pile of tiny chances ranks below two good ones.
  const tiny = farmTogether({
    A: [{ kind: "mission", place: "x", planet: "Duviri", node: "Endless: Tier 1", missionType: "Normal", chance: 0.67 }, ...items.Serration],
    B: [{ kind: "mission", place: "x", planet: "Duviri", node: "Endless: Tier 1", missionType: "Normal", chance: 0.67 }, ...items["Hornet Strike"]],
    C: [{ kind: "mission", place: "x", planet: "Duviri", node: "Endless: Tier 1", missionType: "Normal", chance: 0.67 }],
  });
  assert.equal(tiny.at(-1)?.drops.length, 3);
  assert.equal(tiny[0].title, "Spy");
  assert.equal(tiny.at(-1)?.title, "Duviri Endless (Normal)");

  // Serration counts once at Apollodorus, at its best rotation.
  assert.deepEqual(stops[1].drops, [
    { item: "Hornet Strike", rotation: "B", chance: 7.69 },
    { item: "Serration", rotation: "B", chance: 7.69 },
  ]);
});
test("owned mods are summed over ranked and unranked stacks", () => {
  const counts = ownedModCounts([
    { name: "Serration", category: "Mod", quantity: 8 },
    { name: "Serration", category: "Mod", quantity: 1 },
    { name: "Serration Prime Blueprint", category: "Other", quantity: 1 },
  ]);
  assert.deepEqual(counts, { serration: 9 });
});
