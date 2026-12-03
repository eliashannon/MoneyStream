import { strict as assert } from "node:assert";
import { test } from "node:test";
import { currentCycleBalance, currentStatement, generateCardAutopayments, latestStatementDate, matureScheduledCardPayments, statementBalanceAtClose, statementClosingDate } from "./credit-card.ts";
import { cashFlowTotals } from "./cash-flow.ts";
import { accountBalanceAfterTransactions } from "./transaction-balance.ts";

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

test("card autopays post after their statement close date and keep future dates scheduled", () => {
  const charges = Array.from({ length: 12 }, (_, index) => charge(`charge-${index}`, `2026-${String(index + 1).padStart(2, "0")}-02`));
  const payments = generateCardAutopayments(charges, [checking, card], (index) => `payment-${index}`, "2026-12-02");
  assert.equal(payments.length, 12);
  assert.equal(payments.filter((item) => item.status === "posted").length, 11);
  assert.deepEqual(payments.slice(-2).map(({ date, status, accountId, toAccountId, sourceTransactionId }) => [date, status, accountId, toAccountId, sourceTransactionId]), [
    ["2026-11-22", "posted", "checking", "card", "charge-10"],
    ["2026-12-22", "scheduled", "checking", "card", "charge-11"],
  ]);
  assert.equal(generateCardAutopayments([charge("pending", "2026-11-02", "pending")], [checking, card]).length, 0);
});

test("generated scheduled card purchases have scheduled autopays no earlier than the purchase posts", () => {
  const generated = { ...charge("future", "2026-12-23", "scheduled"), generatedOriginDate: "2026-11-22" };
  const payments = generateCardAutopayments([generated], [checking, card], () => "payment", "2026-12-02");
  assert.equal(payments.length, 1);
  assert.equal(payments[0].date, "2027-01-22");
  assert.equal(payments[0].status, "scheduled");
  assert.equal(payments[0].sourceTransactionId, generated.id);
  assert.deepEqual(generateCardAutopayments([{ ...generated, generatedOriginDate: undefined }], [checking, card]), []);
});

test("matures saved linked payments after close without changing future or incomplete payments", () => {
  const paymentPair = (transferId, date) => [
    { id: `${transferId}-out`, userId: "u", description: "Autopay", category: "Groceries", type: "payment", amount: 20, date, accountId: "checking", toAccountId: "card", transferId, linkedTransactionId: `${transferId}-in`, paymentSide: "outgoing", status: "scheduled" },
    { id: `${transferId}-in`, userId: "u", description: "Autopay", category: "Groceries", type: "payment", amount: 20, date, accountId: "card", toAccountId: "checking", transferId, linkedTransactionId: `${transferId}-out`, paymentSide: "incoming", status: "scheduled" },
  ];
  const previous = paymentPair("previous", "2026-11-22");
  const future = paymentPair("future", "2026-12-22");
  const incomplete = paymentPair("incomplete", "2026-11-22").slice(0, 1);
  const legacy = { id: "legacy", userId: "u", description: "Old payment", category: "", type: "payment", amount: 5, date: "2026-11-22", accountId: "checking", toAccountId: "card", status: "scheduled" };

  const matured = matureScheduledCardPayments([...previous, ...future, ...incomplete, legacy], "2026-12-02");
  assert.deepEqual(matured.map(({ id, status }) => [id, status]), [
    ["previous-out", "posted"],
    ["previous-in", "posted"],
    ["legacy", "posted"],
  ]);
  assert.equal(matureScheduledCardPayments(matured, "2026-12-02").length, 0);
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

test("cards without a closing date update the displayed statement after transactions are removed", () => {
  const account = { ...card, closingDate: undefined, statementDate: "2026-11-22", statementBalance: 75, balance: 0 };
  const purchase = { ...charge("purchase", "2026-11-02"), amount: 75 };
  const withPurchase = { ...account, balance: accountBalanceAfterTransactions(account, [], [purchase]) };
  assert.deepEqual(currentStatement(withPurchase, [purchase], "2026-12-02"), { statementDate: undefined, statementBalance: 75 });
  const afterDeletion = { ...withPurchase, balance: accountBalanceAfterTransactions(withPurchase, [purchase], []) };
  assert.deepEqual(currentStatement(afterDeletion, [], "2026-12-02"), { statementDate: undefined, statementBalance: 0 });
  assert.equal(currentStatement({ ...afterDeletion, balance: 50 }, [], "2026-12-02").statementBalance, 50);
});

test("dated statements still reflect the latest close rather than later posted activity", () => {
  const account = { ...card, balance: 180 };
  const later = [{ ...charge("later", "2026-11-25"), amount: 20 }];
  assert.deepEqual(currentStatement(account, later, "2026-12-02"), { statementDate: "2026-11-22", statementBalance: 160 });
});

test("current statement reflects posted activity in the current cycle, not the full card balance", () => {
  const account = { ...card, balance: 180 };
  const purchase = { ...charge("current", "2026-11-25"), amount: 100 };
  const payment = { id: "payment", userId: "u", type: "payment", amount: 25, date: "2026-11-26", accountId: "card", toAccountId: "checking", paymentSide: "incoming", status: "posted" };
  const transactions = [
    charge("old", "2026-11-22"),
    purchase,
    payment,
    { ...charge("pending", "2026-11-27"), amount: 50, status: "pending" },
    charge("future", "2026-12-03"),
    { ...purchase, id: "other-user", userId: "other" },
  ];
  assert.equal(currentCycleBalance(account, transactions, "2026-12-02"), 75);
  assert.equal(currentCycleBalance(account, transactions.filter((item) => item.id !== "payment"), "2026-12-02"), 100);
  assert.equal(currentCycleBalance(account, [], "2026-12-02"), 0);
  assert.equal(currentCycleBalance({ ...account, closingDate: undefined }, [], "2026-12-02"), 180);
  assert.equal(currentCycleBalance(account, [payment], "2026-12-02"), 0);
});

test("current statement includes closing-day activity until the next cycle", () => {
  const purchase = charge("closing-day", "2026-11-22");
  assert.equal(currentCycleBalance(card, [purchase], "2026-11-22"), 20);
  assert.equal(currentCycleBalance(card, [purchase], "2026-11-23"), 0);
});

test("cash flow counts card purchases and excludes scheduled or posted card payments", () => {
  const payments = generateCardAutopayments([charge("charge", "2026-11-02")], [checking, card], () => "payment");
  const totals = cashFlowTotals([
    charge("charge", "2026-11-02"),
    { ...payments[0], amount: 20 },
    { ...payments[0], id: "future-payment", status: "pending" },
    { id: "cash", userId: "u", description: "Cash", category: "Gas", type: "expense", amount: 5, date: "2026-11-03" },
  ]);
  assert.deepEqual(totals, { income: 0, expenses: 25, scheduledExpenses: 0, count: 2 });
});
