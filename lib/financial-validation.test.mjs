import { strict as assert } from "node:assert";
import { test } from "node:test";
import { suggestPaymentMatches, validateFinancialData } from "./financial-validation.ts";

const checking = { id: "checking", userId: "u", type: "checking" };
const card = { id: "card", userId: "u", type: "credit" };
const transaction = (id, type, accountId, date, extra = {}) => ({
  id, userId: "u", type, accountId, date, amount: 50, description: "Card payment", category: "", ...extra,
});

test("historical payment reconciliation suggests matching checking and card rows without changing either", () => {
  const outgoing = transaction("out", "expense", "checking", "2026-04-01");
  const incoming = transaction("in", "income", "card", "2026-04-03");
  assert.deepEqual(suggestPaymentMatches([outgoing, incoming], [checking, card]), [
    { outgoingId: "out", incomingId: "in", amount: 50, dateDifferenceDays: 2 },
  ]);
  assert.equal(outgoing.type, "expense");
  assert.equal(incoming.type, "income");
});

test("financial validation reports orphaned and inconsistent linked payment records", () => {
  const outgoing = transaction("out", "payment", "checking", "2026-04-01", {
    toAccountId: "card", transferId: "transfer", linkedTransactionId: "missing", paymentSide: "outgoing", status: "posted",
  });
  const issues = validateFinancialData([checking, card], [outgoing]);
  assert.deepEqual(issues.map((issue) => issue.code), ["broken-payment-link"]);
  assert.equal(validateFinancialData([checking], [transaction("orphan", "expense", "missing", "2026-04-01")])[0].code, "missing-account");
});
