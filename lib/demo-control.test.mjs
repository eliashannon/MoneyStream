import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  generateDemoTransactions,
  generateDemoBalanceSnapshots,
  generateHistoricalTransactions,
  generateRecurringTransactions,
  planCategoryAdjustment,
  simulateDemoScenario,
} from "./demo-control.ts";

test("historical demo generation is deterministic, varied, and respects inclusive date bounds", () => {
  const generated = generateHistoricalTransactions("demo", "2026-01-01", "2026-11-30", "checking");
  assert.ok(generated.length > 50);
  assert.equal(generated.some((item) => item.date === "2026-01-01"), true);
  assert.equal(generated.some((item) => item.date === "2026-11-30"), true);
  assert.ok(generated.every((item) => item.userId === "demo" && item.date >= "2026-01-01" && item.date <= "2026-11-30"));
  assert.equal(new Set(generated.map((item) => item.id)).size, generated.length);
  assert.ok(new Set(generated.map((item) => item.amount)).size > 10);
  assert.deepEqual(generateHistoricalTransactions("demo", "2026-01-01", "2026-11-30", "checking"), generated);
});

test("demo balance snapshots cover year start through the current date and interpolate account totals", () => {
  const accounts = [
    { id: "checking", userId: "demo", type: "checking", name: "Checking", institution: "Bank", balance: 800, createdAt: "" },
    { id: "card", userId: "demo", type: "credit", name: "Card", institution: "Bank", balance: 200, statementBalance: 200, createdAt: "" },
  ];
  const snapshots = generateDemoBalanceSnapshots(accounts, "2026-11-30", { checking: 500, card: 400 });

  assert.equal(snapshots[0].date, "2026-01-01");
  assert.equal(snapshots.at(-1).date, "2026-11-30");
  assert.ok(snapshots.some((item) => item.date === "2026-01-31"));
  assert.ok(snapshots.some((item) => item.date === "2026-02-28"));
  assert.equal(snapshots[0].accounts[0].balance, 500);
  assert.equal(snapshots[0].accounts[1].balance, 400);
  assert.equal(snapshots.at(-1).accounts[0].balance, 800);
  assert.equal(snapshots.at(-1).accounts[1].balance, 200);
});

test("transaction generator previews valid IDs and values within the selected range", () => {
  const generated = generateDemoTransactions({
    userId: "demo", idPrefix: "batch", count: 20, startDate: "2026-11-01", endDate: "2026-11-30",
    type: "expense", category: "Groceries", description: "Market", minimum: 10, maximum: 25, accountId: "checking",
  });
  assert.equal(generated.length, 20);
  assert.equal(new Set(generated.map((item) => item.id)).size, 20);
  assert.ok(generated.every((item) => item.amount >= 10 && item.amount <= 25 && item.date >= "2026-11-01" && item.date <= "2026-11-30"));
});

test("recurring generation clamps month-end dates and produces stable occurrence IDs", () => {
  const options = {
    userId: "demo", seriesId: "rent-series", description: "Rent", category: "Housing", type: "expense",
    amount: 1800, startDate: "2026-01-31", endDate: "2026-03-31", frequency: "monthly",
  };
  const generated = generateRecurringTransactions(options);
  assert.deepEqual(generated.map((item) => item.date), ["2026-01-31", "2026-02-28", "2026-03-31"]);
  assert.deepEqual(generateRecurringTransactions(options), generated);
});

test("category adjustment previews modify only matching demo activity", () => {
  const transactions = [
    { id: "one", userId: "demo", description: "Food", category: "Groceries", type: "expense", amount: 30, date: "2026-11-02" },
    { id: "two", userId: "demo", description: "Food", category: "Groceries", type: "expense", amount: 40, date: "2026-11-20" },
    { id: "other", userId: "other", description: "Food", category: "Groceries", type: "expense", amount: 70, date: "2026-11-20" },
    { id: "income", userId: "demo", description: "Pay", category: "Groceries", type: "income", amount: 80, date: "2026-11-20" },
  ];
  const reduced = planCategoryAdjustment({
    transactions, userId: "demo", idPrefix: "adjust", category: "Groceries", type: "expense",
    mode: "set", amount: 50, startDate: "2026-11-01", endDate: "2026-11-30",
  });
  assert.equal(reduced.totalChange, -20);
  assert.deepEqual(reduced.upserts.map(({ id, amount }) => ({ id, amount })), [{ id: "two", amount: 20 }]);
  assert.deepEqual(reduced.deletes, []);
  const increased = planCategoryAdjustment({
    transactions, userId: "demo", idPrefix: "adjust", category: "Groceries", type: "expense",
    mode: "increase", amount: 25, startDate: "2026-11-01", endDate: "2026-11-30",
  });
  assert.equal(increased.totalChange, 25);
  assert.equal(increased.upserts[0].amount, 25);
});

test("scenario projections remain hypothetical and calculate monthly balances", () => {
  const [first, second] = simulateDemoScenario({
    monthlyIncome: 4000, monthlyExpenses: 2500, startingCash: 1000, startingSavings: 500,
    startingInvestments: 100, startingLiabilities: 100, incomeChange: 10, expenseChange: 0,
    monthlySavings: 500, monthlyInvestments: 200, months: 2, startDate: "2026-12-15",
  });
  assert.equal(first.date, "2026-12-01");
  assert.equal(first.cashFlow, 1900);
  assert.equal(first.projectedCash, 2200);
  assert.equal(first.projectedSavings, 1000);
  assert.equal(first.projectedInvestments, 300);
  assert.equal(first.projectedNetWorth, 3400);
  assert.equal(second.projectedNetWorth, 5300);
});
