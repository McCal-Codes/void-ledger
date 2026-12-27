import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { summarizeTopOrders, type WarframeMarketTopOrdersResponse } from "../market/topOrders.ts";
import { buildCrackNow, formatTimeLeft, type OwnedRelicValue } from "./crackNow.ts";
import {
  compactRelicDrops,
  droppingRelicsFromDropTables,
  findRelic,
  indexRelicDrops,
  storePathToUniqueName,
} from "./dropData.ts";
import { parseEeLogTail } from "./eeLog.ts";
import { computeRelicValue } from "./relicValue.ts";
import type { RelicPriceInfo } from "./types.ts";

// Fixtures are real saved responses: WFCD Relics.json records, warframe.market v2 items and top orders
// (user blocks removed), and the exact EE.log lines seen on the owner's PC.
function fixture(name: string) {
  return readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");
}
const rawRelics = JSON.parse(fixture("wfcd-relics-excerpt.json"));
const rawItems = JSON.parse(fixture("market-items-excerpt.json"));
const tops = JSON.parse(fixture("market-top-orders.json")) as Record<string, { body: WarframeMarketTopOrdersResponse }>;
const data = compactRelicDrops(rawRelics, rawItems, {
  fetchedAt: "2026-12-26T12:00:00.000Z",
  relicsSource: "fixture",
  itemsSource: "fixture",
});
const index = indexRelicDrops(data);
const dropRows = JSON.parse(fixture("drop-tables-excerpt.json"));

function lookupFromFixtures(slug: string): RelicPriceInfo | null {
  const top = tops[slug];
  if (!top) return null;
  const summary = summarizeTopOrders(top.body);
  return {
    medianOnlineSell: summary.medianOnlineSell,
    sellOrderCount: summary.sellOrderCount,
    volume: summary.volume,
    fetchedAt: "2026-12-26T12:00:00.000Z",
  };
}

test("drop data keeps all four refinements of a relic with six rewards", () => {
  const neo = data.relics.filter((relic) => relic.name.startsWith("Neo H5 "));
  assert.deepEqual(neo.map((relic) => relic.refinement).toSorted(), ["Exceptional", "Flawless", "Intact", "Radiant"]);
  for (const relic of neo) assert.equal(relic.rewards.length, 6);
  assert.equal(neo[0].vaulted, true);
});

test("only Lith, Meso, Neo and Axi relics in the drop tables count as dropping", () => {
  const dropping = droppingRelicsFromDropTables(dropRows);
  assert.deepEqual([...dropping].toSorted(), ["Axi K14", "Lith A14"]);
});

test("vaulted follows the drop tables when they are given, and the source flag otherwise", () => {
  const meta = { fetchedAt: "2026-12-27T12:00:00.000Z", relicsSource: "fixture", itemsSource: "fixture" };
  const fromTables = compactRelicDrops(rawRelics, rawItems, { ...meta, vaultedSource: "tables" }, droppingRelicsFromDropTables(dropRows));
  // Neither Lith A1 nor Neo H5 is in the real excerpt, so both are vaulted.
  assert.ok(fromTables.relics.every((relic) => relic.vaulted));
  assert.equal(fromTables.sources.vaulted, "tables");

  // A relic the tables list is not vaulted, whatever the source flag says (the source marks Neo H5 vaulted).
  const listed = compactRelicDrops(rawRelics, rawItems, meta, new Set(["Neo H5"]));
  for (const relic of listed.relics) assert.equal(relic.vaulted, !relic.name.startsWith("Neo H5 "));

  assert.equal(data.sources.vaulted, "fixture");
  assert.equal(data.version, 2);
});

test("rarity comes from the Intact table, not the source label", () => {
  const radiant = findRelic(index, "Neo H5 Radiant");
  assert.ok(radiant);
  const byName = Object.fromEntries(radiant.rewards.map((reward) => [reward.name, reward.rarity]));
  assert.equal(byName["Hydroid Prime Systems Blueprint"], "Rare");
  assert.equal(byName["Ballistica Prime String"], "Uncommon");
  assert.equal(byName["Burston Prime Receiver"], "Common");
  assert.equal(byName["Forma Blueprint"], "Common");
});

test("forma has no slug and ducat values come from the market items", () => {
  const intact = findRelic(index, "Neo H5 Intact");
  assert.ok(intact);
  assert.equal(intact.rewards.find((reward) => reward.name === "Forma Blueprint")?.slug, null);
  assert.equal(data.ducats["hydroid_prime_systems_blueprint"], 100);
  assert.equal(data.ducats["ballistica_prime_string"], 45);
});

test("EE.log store path maps to the relic through the drop data", () => {
  const path = "/Lotus/StoreItems/Types/Game/Projections/T3VoidProjectionSevagothHydroidVaultBBronze";
  assert.equal(storePathToUniqueName(path), "/Lotus/Types/Game/Projections/T3VoidProjectionSevagothHydroidVaultBBronze");
  assert.equal(findRelic(index, path)?.name, "Neo H5 Intact");
});

test("real top-orders responses summarize to a median of the online sell orders", () => {
  const summary = summarizeTopOrders(tops["ballistica_prime_string"].body);
  assert.equal(summary.sellOrderCount, 5);
  assert.equal(summary.medianOnlineSell, 7);
  assert.equal(summary.lowestOnlineSell, 5);
  const empty = summarizeTopOrders({ data: { sell: [], buy: [] } });
  assert.equal(empty.medianOnlineSell, 0);
  assert.equal(empty.sellOrderCount, 0);
});

test("expected platinum and ducats of Neo H5 Intact from real prices", () => {
  const intact = findRelic(index, "Neo H5 Intact");
  assert.ok(intact);
  const value = computeRelicValue(intact, data.ducats, lookupFromFixtures);
  // 0.02*15 + 0.11*7 + 0.11*7 + 0.2533*7 + 0.2533*4, forma has no market price and adds nothing.
  assert.equal(value.expectedPlatinum, 4.63);
  // 0.02*100 + 0.11*45 + 0.11*45 + 0.2533*15 + 0.2533*15
  assert.equal(value.expectedDucats, 19.5);
  assert.equal(value.unpricedChance, 0);
  assert.equal(value.lowConfidence, false);
  const forma = value.rewards.find((reward) => reward.name === "Forma Blueprint");
  assert.equal(forma?.price, null);
  assert.equal(forma?.priceState, "no-market");
});

test("a missing price stays missing and lowers confidence instead of counting as 0", () => {
  const intact = findRelic(index, "Neo H5 Intact");
  assert.ok(intact);
  const noPrices = computeRelicValue(intact, data.ducats, () => null);
  assert.equal(noPrices.expectedPlatinum, null);
  assert.equal(noPrices.lowConfidence, true);
  assert.equal(noPrices.rewards.find((reward) => reward.slug === "burston_prime_receiver")?.price, null);

  const partial = computeRelicValue(intact, data.ducats, (slug) => (slug === "burston_prime_receiver" ? lookupFromFixtures(slug) : null));
  assert.equal(partial.expectedPlatinum, 1.01);
  assert.ok(partial.unpricedChance > 0.4);
  assert.equal(partial.lowConfidence, true);
});

test("a price backed by few sell orders is marked low confidence", () => {
  const intact = findRelic(index, "Neo H5 Intact");
  assert.ok(intact);
  const thin = computeRelicValue(intact, data.ducats, (slug) => {
    const base = lookupFromFixtures(slug);
    return base ? { ...base, sellOrderCount: 1 } : null;
  });
  assert.ok(thin.rewards.filter((reward) => reward.price !== null).every((reward) => reward.lowConfidence));
  assert.equal(thin.lowConfidence, true);
});

test("EE.log excerpt: last relic, timer open", () => {
  const state = parseEeLogTail(fixture("ee-log-excerpt.log"));
  assert.equal(state.lastRelicStorePath, "/Lotus/StoreItems/Types/Game/Projections/T1VoidProjectionGBronze");
  assert.equal(state.lastRelicAtLogSeconds, 1001.204);
  assert.equal(state.relicTimerOpen, true);
  assert.equal(state.relicTimerSeconds, 15);
  assert.equal(state.latestLogSeconds, 1003.87);
  assert.equal(findRelic(index, state.lastRelicStorePath)?.name, "Lith A1 Intact");
});

test("EE.log timer closes, and a partial first line is dropped", () => {
  const lines = fixture("ee-log-excerpt.log").split("\n");
  const upToClose = lines.slice(0, 4).join("\n");
  const closed = parseEeLogTail(upToClose);
  assert.equal(closed.relicTimerOpen, false);
  assert.equal(closed.lastRelicStorePath?.endsWith("SevagothHydroidVaultBBronze"), true);

  const cut = parseEeLogTail("rojections/T1VoidProjectionGBronze\n" + upToClose, { startsMidLine: true });
  assert.equal(cut.lastRelicStorePath?.endsWith("SevagothHydroidVaultBBronze"), true);
});

test("EE.log ignores unknown lines and a game restart resets the state", () => {
  const text = [
    "100.000 Script [Info]: Something.lua: unrelated",
    "101.000 Script [Info]: ProjectionsCountdown.lua: Initialize timer nil\t15",
    "5.000 Sys [Info]: new session after a restart",
    "",
  ].join("\n");
  const state = parseEeLogTail(text);
  assert.equal(state.relicTimerOpen, false);
  assert.equal(state.lastRelicStorePath, null);
  assert.equal(state.latestLogSeconds, 5);
  // A near miss of the timer line (spaces instead of a tab) is not a match.
  assert.equal(parseEeLogTail("1.000 Script [Info]: ProjectionsCountdown.lua: Initialize timer nil 15").relicTimerOpen, false);
});

test("EE.log keeps the relic when late network lines step the time back (real log pattern)", () => {
  const text = [
    "962.571 Script [Info]: ThemedDetailedPurchaseDialog.lua: PopulateInfo->/Lotus/StoreItems/Types/Game/Projections/T3VoidProjectionSevagothHydroidVaultBBronze",
    "1515.969 Game [Info]: Sending continue dialogue to host with answer 1.",
    "1515.969 Game [Info]: Sent!",
    "1509.319 Net [Info]: 1511.984 Net [Info]: 1513.955 Net [Info]: IRC out",
    "1542.170 Sys [Info]: later line",
    "1530.054 Net [Info]: 1532.803 Net [Info]: IRC out",
    "",
  ].join("\n");
  const state = parseEeLogTail(text);
  assert.equal(state.lastRelicStorePath, "/Lotus/StoreItems/Types/Game/Projections/T3VoidProjectionSevagothHydroidVaultBBronze");
  assert.equal(state.latestLogSeconds, 1542.17);
});

test("crack now lists owned relics with an active fissure, best value first, and skips expired ones", () => {
  const now = new Date("2026-12-26T12:00:00Z").getTime();
  const make = (name: string, platinum: number | null, quantity = 1): OwnedRelicValue => {
    const entry = findRelic(index, name);
    assert.ok(entry);
    return { ...computeRelicValue(entry, data.ducats, () => null), expectedPlatinum: platinum, quantity };
  };
  const owned = [make("Neo H5 Intact", 4.74), make("Lith A1 Intact", null), make("Neo H5 Radiant", 9.1), make("Lith A1 Radiant", 2, 0)];
  const rows = buildCrackNow(
    owned,
    [
      { id: "a", tier: "Neo", missionType: "Capture", node: "Hepit (Void)", expiry: "2026-12-26T12:30:00Z" },
      { id: "b", tier: "Neo", missionType: "Survival", node: "Ukko (Void)", expiry: "2026-12-26T13:30:00Z" },
      { id: "c", tier: "Lith", missionType: "Spy", node: "Somewhere", expiry: "2026-12-26T11:59:00Z" },
    ],
    now
  );
  assert.deepEqual(rows.map((row) => row.relic.name), ["Neo H5 Radiant", "Neo H5 Intact"]);
  assert.equal(rows[0].fissure.id, "b");
  assert.equal(rows[0].otherFissures, 1);
  assert.equal(formatTimeLeft(rows[0].fissure.msLeft), "1h 30m");
});
