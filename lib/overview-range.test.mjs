import { strict as assert } from "node:assert";
import { test } from "node:test";
import { getOverviewComparisonRanges, getOverviewRange } from "./overview-range.ts";

test("overview date ranges use local calendar days and handle month and year boundaries", () => {
  const date = new Date(2026, 0, 15, 12);
  assert.deepEqual(getOverviewRange("month", date), { start: "2026-01-01", end: "2026-01-15" });
  assert.deepEqual(getOverviewRange("previousMonth", date), { start: "2025-12-01", end: "2025-12-31" });
  assert.deepEqual(getOverviewRange("quarter", date), { start: "2026-01-01", end: "2026-01-15" });
  assert.deepEqual(getOverviewRange("year", date), { start: "2026-01-01", end: "2026-01-15" });
});

test("overview comparisons use equivalent elapsed periods and clamp month-end dates", () => {
  const date = new Date(2026, 10, 30, 12);
  assert.deepEqual(getOverviewComparisonRanges("month", date), {
    current: { start: "2026-11-01", end: "2026-11-30" },
    previous: { start: "2026-10-01", end: "2026-10-30" },
  });
  assert.deepEqual(getOverviewComparisonRanges("previousMonth", date), {
    current: { start: "2026-10-01", end: "2026-10-31" },
    previous: { start: "2026-09-01", end: "2026-09-30" },
  });
  assert.deepEqual(getOverviewComparisonRanges("quarter", date), {
    current: { start: "2026-10-01", end: "2026-11-30" },
    previous: { start: "2026-07-01", end: "2026-08-30" },
  });
  assert.deepEqual(getOverviewComparisonRanges("year", new Date(2024, 1, 29, 12)), {
    current: { start: "2024-01-01", end: "2024-02-29" },
    previous: { start: "2023-01-01", end: "2023-02-28" },
  });
});
