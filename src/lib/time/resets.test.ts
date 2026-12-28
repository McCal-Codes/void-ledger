import assert from "node:assert/strict";
import { test } from "node:test";
import { formatAge, formatAgeFrom } from "../format/age.ts";
import { baroDeadline, formatCountdown, nextDailyReset, nextWeeklyReset, readBaroWindow } from "./resets.ts";

test("the daily reset is the next 00:00 UTC", () => {
  assert.equal(nextDailyReset(new Date("2026-12-27T21:15:00Z")).toISOString(), "2026-12-28T00:00:00.000Z");
  assert.equal(nextDailyReset(new Date("2026-12-31T00:00:00Z")).toISOString(), "2027-01-01T00:00:00.000Z");
});

test("the weekly reset is the next Monday 00:00 UTC, a full week ahead when it is Monday already", () => {
  // 27 Dec 2026 is a Sunday.
  assert.equal(nextWeeklyReset(new Date("2026-12-27T21:15:00Z")).toISOString(), "2026-12-28T00:00:00.000Z");
  assert.equal(nextWeeklyReset(new Date("2026-12-28T00:00:00Z")).toISOString(), "2027-01-04T00:00:00.000Z");
  assert.equal(nextWeeklyReset(new Date("2026-12-30T12:00:00Z")).toISOString(), "2027-01-04T00:00:00.000Z");
});

test("Baro's deadline is his arrival while away and his departure while here", () => {
  const activation = "2027-01-01T14:00:00Z";
  const expiry = "2027-01-03T14:00:00Z";

  const away = readBaroWindow(activation, expiry, new Date("2026-12-27T12:00:00Z"));
  assert.equal(away.state, "away");
  assert.equal(baroDeadline(away)?.toISOString(), "2027-01-01T14:00:00.000Z");

  const here = readBaroWindow(activation, expiry, new Date("2027-01-02T12:00:00Z"));
  assert.equal(here.state, "here");
  assert.equal(baroDeadline(here)?.toISOString(), "2027-01-03T14:00:00.000Z");

  const unknown = readBaroWindow(undefined, "not a date", new Date("2027-01-02T12:00:00Z"));
  assert.equal(unknown.state, "unknown");
  assert.equal(baroDeadline(unknown), null);
});

test("countdowns and ages read in days once they pass a day", () => {
  const now = new Date("2026-12-27T12:00:00Z");
  assert.equal(formatCountdown(new Date("2026-12-29T16:30:00Z"), now), "2d 4h");
  assert.equal(formatCountdown(new Date("2026-12-27T17:12:00Z"), now), "5h 12m");
  assert.equal(formatCountdown(new Date("2026-12-27T12:08:30Z"), now), "8m");
  assert.equal(formatCountdown(new Date("2026-12-27T11:00:00Z"), now), "0m");

  assert.equal(formatAge(327065), "4d ago");
  assert.equal(formatAge(14785, { ago: false }), "4h");
  assert.equal(formatAge(45), "45s ago");
  assert.equal(formatAge(null, { missing: "Not checked" }), "Not checked");
  assert.equal(formatAgeFrom("2026-12-27T11:00:00Z", now.getTime()), "1h ago");
  assert.equal(formatAgeFrom(undefined, now.getTime()), "unknown");
});
