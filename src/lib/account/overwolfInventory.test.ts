import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOverwolfInventoryPayload } from "./overwolfInventory.ts";

test("currencies come from the account record, not from mission rewards or other branches", () => {
  // Shaped like AlecaFrame's cache: the account inventory as a JSON string, with the last
  // mission's results beside it. Those reuse key names such as FusionPoints for other amounts.
  const rawInventory = {
    InventoryJson: JSON.stringify({
      FusionPoints: 3170,
      RegularCredits: 2825652,
      PremiumCredits: 7173,
      PremiumCreditsFree: 0,
      PrimeTokens: 3,
      Gifts: [{ PremiumCredits: 50 }],
    }),
    MissionRewards: [],
    FusionPoints: 50,
  };

  const { resources } = parseOverwolfInventoryPayload(rawInventory);

  assert.equal(resources.endo, 3170);
  assert.equal(resources.credits, 2825652);
  assert.equal(resources.platinum, 7173);
  assert.equal(resources.freePlatinum, 0);
  assert.equal(resources.ducats, 3);
});

test("an item's ducat value is not read as the account's ducats", () => {
  const { resources } = parseOverwolfInventoryPayload({
    RegularCredits: 10,
    Items: [{ ItemType: "/Lotus/Types/Recipes/Weapons/BratonPrimeBlueprint", ItemCount: 1, ducatValue: 100 }],
  });

  assert.equal(resources.ducats, undefined);
});
