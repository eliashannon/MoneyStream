import { strict as assert } from "node:assert";
import { test } from "node:test";
import { generateCardAutopayments, latestStatementDate, statementBalanceAtClose, statementClosingDate } from "./credit-card.ts";
import { cashFlowTotals } from "./cash-flow.ts";

const checking = { id: "checking", userId: "u", name: "Checking", institution: "Bank", type: "checking", balance: 1000, createdAt: "" };
const card = { id: "card", userId: "u", name: "Card", institution: "Issuer", type: "credit", balance: 0, statementBalance: 0, closingDate: "2025-12-22", paymentAccountId: "checking", createdAt: "" };
const charge = (id, date, status = "posted") => ({
  id, userId: "u", description: id, category: "Groceries", type: "expense", amount: 20,
  date, accountId: "card", status,
});

test("statement closing day repeats monthly and moves charges after close to the next month", () => {
  assert.equal(statementClosingDate("2026-12-02", card.closingDate), "2026-12-22");
  assert.equal(statementClosingDate("2026-12-23", card.closingDate), "2027-01-22");
  assert.equal(statementClosingDate("2026-02-02", "2026-01-31"), "2026-02-28");
  assert.equal(statementClosingDate("not-a-date", card.closingDate), undefined);
});

test("monthly card autopays are scheduled on the recurring statement close date", () => {
  const charges = Array.from({ length: 12 }, (_, index) => charge(`charge-${index}`, `2026-${String(index + 1).padStart(2, "0")}-02`));
  const payments = generateCardAutopayments(charges, [checking, card], (index) => `payment-${index}`);
  assert.equal(payments.length, 12);
  assert.equal(payments.filter((item) => item.status === "scheduled").length, 12);
  assert.deepEqual(payments.slice(-2).map(({ date, status, accountId, toAccountId, sourceTransactionId }) => [date, status, accountId, toAccountId, sourceTransactionId]), [
    ["2026-11-22", "scheduled", "checking", "card", "charge-10"],
    ["2026-12-22", "scheduled", "checking", "card", "charge-11"],
  ]);
  assert.equal(generateCardAutopayments([charge("pending", "2026-11-02", "pending")], [checking, card]).length, 0);
});

test("statement balances snapshot only at a monthly close and remain distinct from later activity", () => {
  assert.equal(latestStatementDate("2026-12-02", "2025-12-22"), "2026-11-22");
  assert.equal(latestStatementDate("2026-12-22", "2025-12-22"), "2026-12-22");
  const account = { ...card, balance: 180 };
  const transactions = [
    { ...charge("after-close-purchase", "2026-11-25"), amount: 20 },
    { id: "after-close-payment", userId: "u", description: "Payment", category: "", type: "payment", amount: 40, date: "2026-11-28", accountId: "card", toAccountId: "checking", paymentSide: "incoming", status: "posted" },
  ];
  assert.equal(statementBalanceAtClose(account, transactions, "2026-11-22"), 200);
});

test("cash flow counts card purchases and excludes scheduled or posted card payments", () => {
  const payments = generateCardAutopayments([charge("charge", "2026-11-02")], [checking, card], () => "payment");
  const totals = cashFlowTotals([
    charge("charge", "2026-11-02"),
    { ...payments[0], amount: 20 },
    { ...payments[0], id: "future-payment", status: "pending" },
    { id: "cash", userId: "u", description: "Cash", category: "Gas", type: "expense", amount: 5, date: "2026-11-03" },
  ]);
  assert.deepEqual(totals, { income: 0, expenses: 25, count: 2 });
});
