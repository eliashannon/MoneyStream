import { strict as assert } from "node:assert";
import { test } from "node:test";
import { budgetOverview, budgetProgress } from "./budget.ts";

const budget = (id, category, monthlyLimit) => ({ id, userId: "u", category, monthlyLimit, createdAt: "2026-01-01T00:00:00.000Z" });
const transaction = (id, category, type, amount, date) => ({ id, userId: "u", description: id, category, type, amount, date });

test("monthly budgets count only matching expense categories in the selected month", () => {
  const items = budgetProgress(
    [budget("food", "Food", 100), budget("other", "Other", 50)],
    [
      transaction("food-1", "Food", "expense", 45.25, "2026-11-02"),
      transaction("food-2", "Food", "expense", 60, "2026-11-19"),
      transaction("food-income", "Food", "income", 20, "2026-11-04"),
      transaction("food-old", "Food", "expense", 30, "2026-10-30"),
      transaction("other", "Other", "expense", 12, "2026-11-07"),
    ],
    "2026-11",
  );
  assert.deepEqual(items.map(({ category, spent, remaining, transactionCount }) => ({ category, spent, remaining, transactionCount })), [
    { category: "Food", spent: 105.25, remaining: -5.25, transactionCount: 2 },
    { category: "Other", spent: 12, remaining: 38, transactionCount: 1 },
  ]);
  const overview = budgetOverview(items);
  assert.equal(overview.monthlyLimit, 150);
  assert.equal(overview.spent, 117.25);
  assert.equal(overview.remaining, 32.75);
  assert.ok(Math.abs(overview.percent - 78.16666666666667) < 1e-10);
  assert.equal(overview.overBudget, 1);
});

test("uncategorized spending matches an Uncategorized budget and empty budgets stay at zero", () => {
  const items = budgetProgress(
    [budget("unassigned", "Uncategorized", 20), budget("travel", "Travel", 200)],
    [transaction("blank", "  ", "expense", 5, "2026-11-01")],
    "2026-11",
  );
  assert.equal(items[0].spent, 5);
  assert.equal(items[0].transactionCount, 1);
  assert.equal(items[1].spent, 0);
  assert.equal(budgetOverview([]).percent, 0);
});
