import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY_CHECKLIST,
  addCustomTask,
  buildChecklist,
  countRows,
  periodFor,
  removeCustomTask,
  reviveChecklist,
  toggleHidden,
  toggleTick,
  type ChecklistSection,
} from "./checklist.ts";
import { BUILT_IN_TASKS } from "./tasks.ts";
import { readChecklistWorld } from "./worldDetails.ts";
import type { WorldStateResponse } from "../api/warframeWorldState.ts";

const WORLD: WorldStateResponse = {
  ok: true,
  sortie: {
    activation: "2026-12-28T17:00:00Z",
    expiry: "2026-12-29T17:00:00Z",
    boss: "General Sargas Ruk",
    faction: "Grineer",
    variants: [{ missionType: "Spy", node: "Suisei (Mercury)", modifier: "Augmented Enemy Armor" }],
  },
  archonHunt: {
    activation: "2026-12-28T00:00:00Z",
    expiry: "2027-01-04T00:00:00Z",
    boss: "Archon Nira",
    missions: [{ type: "Rescue", node: "Elara (Jupiter)" }, { type: "Assassination", node: "Themisto (Jupiter)" }],
  },
  steelPath: { currentReward: { name: "Shotgun Riven Mod", cost: 75 } },
  voidTrader: { activation: "2027-01-08T14:00:00Z", expiry: "2027-01-10T14:00:00Z", location: "Orcus Relay (Pluto)" },
  nightwave: {
    activeChallenges: [
      { id: "w1", title: "Assassin", desc: "Complete 3 Assassination missions", isDaily: false, isElite: false, reputation: 4500, expiry: "2027-01-04T00:00:00Z" },
      { id: "d1", title: "Doppelganger", desc: "Deploy a Specter", isDaily: true, reputation: 1000, expiry: "2026-12-29T00:00:00Z" },
      { id: "e1", title: "Profit-Taker", desc: "Kill Profit-Taker", isElite: true, reputation: 7000, expiry: "2027-01-04T00:00:00Z" },
      { id: "old", title: "Gone", isDaily: true, expiry: "2026-12-27T00:00:00Z" },
    ],
  },
};

const NOW = new Date("2026-12-28T21:00:00Z");

function section(sections: ChecklistSection[], id: string) {
  const found = sections.find((entry) => entry.id === id);
  assert.ok(found, `section ${id}`);
  return found;
}

test("the world state gives sortie, Archon Hunt, Steel Path and Nightwave details", () => {
  const world = readChecklistWorld(WORLD);
  assert.deepEqual(world.sortie?.lines, ["General Sargas Ruk · Grineer", "Spy on Suisei (Mercury) · Augmented Enemy Armor"]);
  assert.deepEqual(world.archon?.lines, ["Archon Nira", "Rescue on Elara (Jupiter), Assassination on Themisto (Jupiter)"]);
  assert.deepEqual(world.steelPath?.lines, ["This week: Shotgun Riven Mod for 75 Steel Essence"]);
  assert.equal(world.nightwave.length, 4);
  assert.deepEqual(readChecklistWorld(null), { nightwave: [] });
  assert.deepEqual(readChecklistWorld({ ok: false, error: "down" }), { nightwave: [] });
});

test("ticks clear at their own reset", () => {
  const world = readChecklistWorld(WORLD);
  const daily = BUILT_IN_TASKS.find((task) => task.id === "focus")!;
  let progress = EMPTY_CHECKLIST;
  let row = section(buildChecklist([daily], progress, world, NOW), "daily").rows[0];
  progress = toggleTick(progress, row, NOW);
  row = section(buildChecklist([daily], progress, world, NOW), "daily").rows[0];
  assert.equal(row.done, true);

  // Still done just before 00:00 UTC, cleared just after.
  assert.equal(section(buildChecklist([daily], progress, world, new Date("2026-12-28T23:59:00Z")), "daily").rows[0].done, true);
  assert.equal(section(buildChecklist([daily], progress, world, new Date("2026-12-29T00:01:00Z")), "daily").rows[0].done, false);

  // A weekly tick on Monday survives until the next Monday.
  const weekly = BUILT_IN_TASKS.find((task) => task.id === "kahl")!;
  const weeklyRow = section(buildChecklist([weekly], EMPTY_CHECKLIST, world, NOW), "weekly").rows[0];
  const weeklyProgress = toggleTick(EMPTY_CHECKLIST, weeklyRow, NOW);
  assert.equal(section(buildChecklist([weekly], weeklyProgress, world, new Date("2027-01-03T23:00:00Z")), "weekly").rows[0].done, true);
  assert.equal(section(buildChecklist([weekly], weeklyProgress, world, new Date("2027-01-04T00:01:00Z")), "weekly").rows[0].done, false);

  // Unticking removes it.
  const unticked = toggleTick(progress, { ...row, done: true }, NOW);
  assert.equal(unticked.done.focus, undefined);
});

test("the sortie follows the world state's rollover, with 17:00 UTC as the fallback", () => {
  const world = readChecklistWorld(WORLD);
  const period = periodFor("sortie", world, NOW);
  assert.equal(period?.start.toISOString(), "2026-12-28T17:00:00.000Z");
  assert.equal(period?.end.toISOString(), "2026-12-29T17:00:00.000Z");

  const fallback = periodFor("sortie", { nightwave: [] }, new Date("2026-12-28T10:00:00Z"));
  assert.equal(fallback?.start.toISOString(), "2026-12-27T17:00:00.000Z");
  assert.equal(fallback?.end.toISOString(), "2026-12-28T17:00:00.000Z");
});

test("Baro's task shows only while he is at a relay", () => {
  const world = readChecklistWorld(WORLD);
  assert.equal(buildChecklist(BUILT_IN_TASKS, EMPTY_CHECKLIST, world, NOW).some((entry) => entry.id === "baro"), false);
  const visit = new Date("2027-01-09T12:00:00Z");
  const baro = section(buildChecklist(BUILT_IN_TASKS, EMPTY_CHECKLIST, world, visit), "baro");
  assert.deepEqual(baro.rows[0].details, ["Orcus Relay (Pluto)"]);
});

test("Nightwave acts are sorted daily, weekly, elite, and expired ones are left out", () => {
  const rows = section(buildChecklist([], EMPTY_CHECKLIST, readChecklistWorld(WORLD), NOW), "nightwave").rows;
  assert.deepEqual(rows.map((row) => row.label), ["Doppelganger", "Assassin", "Profit-Taker"]);
  assert.equal(rows[2].badge, "Elite · 7,000 standing");
});

test("hidden rows and custom tasks", () => {
  const world = readChecklistWorld(WORLD);
  let progress = addCustomTask(EMPTY_CHECKLIST, "  Check Arbitration  ", "daily", "a1");
  progress = addCustomTask(progress, "   ", "weekly", "blank");
  assert.equal(progress.custom.length, 1);
  progress = toggleHidden(progress, "focus");

  const daily = section(buildChecklist(BUILT_IN_TASKS, progress, world, NOW), "daily");
  const custom = daily.rows.find((row) => row.custom);
  assert.equal(custom?.label, "Check Arbitration");
  assert.equal(daily.rows.find((row) => row.key === "focus")?.hidden, true);
  const visibleCount = daily.rows.filter((row) => !row.hidden).length;
  assert.deepEqual(countRows(daily.rows), { done: 0, total: visibleCount });

  progress = toggleTick(progress, custom!, NOW);
  progress = removeCustomTask(progress, "custom:a1");
  assert.deepEqual(progress.custom, []);
  assert.equal(progress.done["custom:a1"], undefined);
});

test("saved progress is revived safely and old ticks are pruned", () => {
  assert.deepEqual(reviveChecklist(undefined), EMPTY_CHECKLIST);
  const revived = reviveChecklist({
    done: { focus: "2026-12-01T00:00:00Z", bad: 5 },
    hidden: ["kahl", 3],
    custom: [{ id: "custom:x", label: "X", cadence: "weekly" }, { id: "y", label: "Y", cadence: "monthly" }],
  });
  assert.deepEqual(revived.done, { focus: "2026-12-01T00:00:00Z" });
  assert.deepEqual(revived.hidden, ["kahl"]);
  assert.equal(revived.custom.length, 1);

  const pruned = toggleTick(revived, { key: "simaris", label: "", details: [], done: false, hidden: false, custom: false }, NOW);
  assert.deepEqual(Object.keys(pruned.done), ["simaris"]);
});
