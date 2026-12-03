import type { Transaction } from "./types";

export function isCashFlowExpense(transaction: Transaction): boolean {
  return (transaction.type === "expense" || transaction.type === "refund")
    && (!transaction.status || transaction.status === "posted");
}

/** Scheduled expenses are shown for reference only; they never affect net cash flow. */
export function isScheduledExpense(transaction: Transaction): boolean {
  return (transaction.type === "expense" || transaction.type === "refund") && transaction.status === "scheduled";
}

export function cashFlowTotals(transactions: Transaction[]) {
  let income = 0;
  let expenses = 0;
  let scheduledExpenses = 0;
  let count = 0;
  for (const transaction of transactions) {
    if (transaction.type === "income" && (!transaction.status || transaction.status === "posted")) {
      income += transaction.amount;
      count += 1;
    } else if (isCashFlowExpense(transaction)) {
      expenses += transaction.type === "refund" ? -transaction.amount : transaction.amount;
      count += 1;
    } else if (isScheduledExpense(transaction)) {
      scheduledExpenses += transaction.type === "refund" ? -transaction.amount : transaction.amount;
    }
  }
  return { income, expenses, scheduledExpenses, count };
}
