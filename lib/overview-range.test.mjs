import { strict as assert } from "node:assert";
import { test } from "node:test";
import { getOverviewComparisonRanges, getOverviewRange, overviewRangeLabels } from "./overview-range.ts";

test("overview range labels and dates cover the requested report periods", () => {
  const date = new Date(2026, 10, 30, 12);
  const historyBounds = { start: "2025-02-14", end: "2026-11-28" };
  assert.deepEqual(Object.values(overviewRangeLabels), ["This Week", "This Month", "Last 3 Months", "Last 6 Months", "This Year", "YTD", "All Time Report"]);
  assert.deepEqual(getOverviewRange("week", date), { start: "2026-11-30", end: "2026-11-30" });
  assert.deepEqual(getOverviewRange("month", date), { start: "2026-11-01", end: "2026-11-30" });
  assert.deepEqual(getOverviewRange("last3Months", date), { start: "2026-08-30", end: "2026-11-30" });
  assert.deepEqual(getOverviewRange("last6Months", date), { start: "2026-05-30", end: "2026-11-30" });
  assert.deepEqual(getOverviewRange("year", date), { start: "2026-01-01", end: "2026-12-31" });
  assert.deepEqual(getOverviewRange("ytd", date), { start: "2026-01-01", end: "2026-11-30" });
  assert.deepEqual(getOverviewRange("allTime", date, historyBounds), historyBounds);
  assert.deepEqual(getOverviewRange("allTime", date), { start: "2026-11-30", end: "2026-11-30" });
});

test("overview comparison ranges use matched prior periods and calendar boundaries", () => {
  const date = new Date(2026, 10, 30, 12);
  assert.deepEqual(getOverviewComparisonRanges("week", date), {
    current: { start: "2026-11-30", end: "2026-11-30" },
    previous: { start: "2026-11-23", end: "2026-11-23" },
  });
  assert.deepEqual(getOverviewComparisonRanges("month", date), {
    current: { start: "2026-11-01", end: "2026-11-30" },
    previous: { start: "2026-10-01", end: "2026-10-30" },
  });
  assert.deepEqual(getOverviewComparisonRanges("last3Months", date), {
    current: { start: "2026-08-30", end: "2026-11-30" },
    previous: { start: "2026-05-29", end: "2026-08-29" },
  });
  assert.deepEqual(getOverviewComparisonRanges("last6Months", date), {
    current: { start: "2026-05-30", end: "2026-11-30" },
    previous: { start: "2025-11-26", end: "2026-05-29" },
  });
  assert.deepEqual(getOverviewComparisonRanges("year", date), {
    current: { start: "2026-01-01", end: "2026-12-31" },
    previous: { start: "2025-01-01", end: "2025-12-31" },
  });
  assert.deepEqual(getOverviewComparisonRanges("ytd", new Date(2024, 1, 29, 12)), {
    current: { start: "2024-01-01", end: "2024-02-29" },
    previous: { start: "2023-01-01", end: "2023-02-28" },
  });
});

test("all-time reports start at the first transaction and have no earlier recorded transactions to compare", () => {
  const bounds = { start: "2025-02-14", end: "2026-11-28" };
  assert.deepEqual(getOverviewComparisonRanges("allTime", new Date(2026, 10, 30, 12), bounds), {
    current: bounds,
    previous: { start: "2025-02-13", end: "2025-02-13" },
  });
});
