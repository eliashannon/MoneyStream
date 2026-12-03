import { strict as assert } from "node:assert";
import { test } from "node:test";
import { generatedPostingDate, generateTransactionDates, matureGeneratedTransactions, MAX_GENERATED_TRANSACTIONS } from "./transaction-generator.ts";

test("generates weekly and bi-weekly dates inclusively", () => {
  assert.deepEqual(generateTransactionDates("2026-01-01", "2026-01-30", "weekly"), [
    "2026-01-01", "2026-01-08", "2026-01-15", "2026-01-22", "2026-01-29",
  ]);
  assert.deepEqual(generateTransactionDates("2026-01-01", "2026-01-30", "biweekly"), [
    "2026-01-01", "2026-01-15", "2026-01-29",
  ]);
});

test("keeps monthly dates anchored to the start day and clamps short months", () => {
  assert.deepEqual(generateTransactionDates("2026-01-31", "2026-04-30", "monthly"), [
    "2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30",
  ]);
});

test("keeps annual dates anchored across leap years", () => {
  assert.deepEqual(generateTransactionDates("2024-02-29", "2028-02-29", "annually"), [
    "2024-02-29", "2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29",
  ]);
});

test("rejects invalid date ranges and caps generation size", () => {
  assert.throws(() => generateTransactionDates("2026-02-30", "2026-03-01", "weekly"), /valid start and end dates/);
  assert.throws(() => generateTransactionDates("2026-03-01", "2026-02-01", "monthly"), /on or after/);
  assert.throws(() => generateTransactionDates("2000-01-01", "2040-01-01", "weekly"), new RegExp(MAX_GENERATED_TRANSACTIONS.toLocaleString()));
});

test("posting dates follow each origin's requested interval", () => {
  assert.equal(generatedPostingDate("2026-01-01", "weekly"), "2026-01-08");
  assert.equal(generatedPostingDate("2026-01-01", "biweekly"), "2026-01-15");
  assert.equal(generatedPostingDate("2026-01-31", "monthly"), "2026-03-03");
  assert.equal(generatedPostingDate("2024-02-29", "annually"), "2025-02-28");
  assert.throws(() => generatedPostingDate("2026-01-01", "daily"), /valid transaction frequency/);
});

test("only due generated non-payment transactions mature, once", () => {
  const generated = { id: "generated", type: "expense", status: "scheduled", date: "2026-02-01", generatedOriginDate: "2026-01-01" };
  const transactions = [
    generated,
    { ...generated, id: "future", date: "2026-02-02" },
    { ...generated, id: "manual", generatedOriginDate: undefined },
    { ...generated, id: "payment", type: "payment" },
    { ...generated, id: "canceled", status: "canceled" },
  ];
  assert.deepEqual(matureGeneratedTransactions(transactions, "2026-01-31"), []);
  const matured = matureGeneratedTransactions(transactions, "2026-02-01");
  assert.deepEqual(matured.map(({ id, status }) => [id, status]), [["generated", "posted"]]);
  assert.deepEqual(matureGeneratedTransactions(matured, "2026-02-02"), []);
});
