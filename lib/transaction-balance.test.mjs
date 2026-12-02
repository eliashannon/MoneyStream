import { strict as assert } from "node:assert";
import { test } from "node:test";
import { accountBalanceAfterTransactions, transactionBalanceDelta } from "./transaction-balance.ts";

const checking = { id: "checking", type: "checking", balance: 100 };
const credit = { id: "credit", type: "credit", balance: 100 };
const loan = { id: "loan", type: "loan", balance: 100 };
const transaction = (type, status = "posted", accountId = checking.id, amount = 25) => ({ type, status, accountId, amount });

test("posted income and expenses update asset balances in opposite directions", () => {
  assert.equal(transactionBalanceDelta(transaction("income"), checking), 25);
  assert.equal(transactionBalanceDelta(transaction("expense"), checking), -25);
});

test("posted income and expenses move liability balances in the opposite direction", () => {
  assert.equal(transactionBalanceDelta(transaction("expense"), credit), 25);
  assert.equal(transactionBalanceDelta(transaction("income"), loan), -25);
});

test("only posted income and expenses affect account balances", () => {
  assert.equal(transactionBalanceDelta(transaction("expense", "pending"), checking), 0);
  assert.equal(transactionBalanceDelta({ ...transaction("income"), status: undefined }, checking), 0);
  assert.equal(transactionBalanceDelta(transaction("transfer"), checking), 0);
  assert.equal(transactionBalanceDelta(transaction("payment"), checking), 0);
});

test("editing, posting and deleting transactions apply only the balance difference", () => {
  const original = transaction("expense", "posted", checking.id, 25);
  assert.equal(accountBalanceAfterTransactions(checking, [original], [{ ...original, amount: 35 }]), 90);
  assert.equal(accountBalanceAfterTransactions(checking, [{ ...original, status: "pending" }], [original]), 75);
  assert.equal(accountBalanceAfterTransactions(checking, [original], []), 125);
});

test("moving a posted transaction restores its former account and updates its new account", () => {
  const original = transaction("expense", "posted", checking.id);
  const savings = { id: "savings", type: "savings", balance: 50 };
  assert.equal(accountBalanceAfterTransactions(checking, [original], []), 125);
  assert.equal(accountBalanceAfterTransactions(savings, [], [{ ...original, accountId: savings.id }]), 25);
});

test("a large generated expense batch changes the starting balance by its net impact", () => {
  const expenses = Array.from({ length: 1000 }, () => transaction("expense", "posted", checking.id, 52));
  assert.equal(expenses.reduce((total, item) => total + item.amount, 0), 52000);
  assert.equal(accountBalanceAfterTransactions(checking, [], expenses), -51900);
});
