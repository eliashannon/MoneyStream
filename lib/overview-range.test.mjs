import { strict as assert } from "node:assert";
import { test } from "node:test";
import { getOverviewRange } from "./overview-range.ts";

test("overview date ranges use local calendar days and handle month and year boundaries", () => {
  const date = new Date(2026, 0, 15, 12);
  assert.deepEqual(getOverviewRange("month", date), { start: "2026-01-01", end: "2026-01-15" });
  assert.deepEqual(getOverviewRange("previousMonth", date), { start: "2025-12-01", end: "2025-12-31" });
  assert.deepEqual(getOverviewRange("quarter", date), { start: "2026-01-01", end: "2026-01-15" });
  assert.deepEqual(getOverviewRange("year", date), { start: "2026-01-01", end: "2026-01-15" });
});
