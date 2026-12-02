import type { Account, Transaction } from "./types";

export function transactionBalanceDelta(transaction: Pick<Transaction, "status" | "type" | "amount" | "accountId" | "toAccountId" | "paymentSide">, account: Account): number {
  if (transaction.status !== "posted") return 0;
  if (transaction.type === "payment") {
    if (transaction.paymentSide === "outgoing") {
      return transaction.accountId === account.id && (account.type === "checking" || account.type === "savings") ? -transaction.amount : 0;
    }
    if (transaction.paymentSide === "incoming") {
      return transaction.accountId === account.id && account.type === "credit" ? -transaction.amount : 0;
    }
    if (!transaction.accountId || !transaction.toAccountId) return 0;
    if (transaction.accountId === account.id && (account.type === "checking" || account.type === "savings")) return -transaction.amount;
    if (transaction.toAccountId === account.id && account.type === "credit") return -transaction.amount;
    return 0;
  }
  if (transaction.type === "transfer") {
    if (!transaction.accountId || !transaction.toAccountId) return 0;
    if (transaction.accountId === account.id) return -transaction.amount;
    if (transaction.toAccountId === account.id) return transaction.amount;
    return 0;
  }
  if ((transaction.type !== "income" && transaction.type !== "expense" && transaction.type !== "refund") || transaction.accountId !== account.id) return 0;
  const isLiability = account.type === "credit" || account.type === "loan";
  const direction = transaction.type === "income" || transaction.type === "refund" ? 1 : -1;
  return direction * (isLiability ? -1 : 1) * transaction.amount;
}

export function accountBalanceAfterTransactions(account: Account, previous: Transaction[], next: Transaction[]): number {
  let deltaCents = 0;
  for (const item of previous) {
    deltaCents -= Math.round(transactionBalanceDelta(item, account) * 100);
  }
  for (const item of next) {
    deltaCents += Math.round(transactionBalanceDelta(item, account) * 100);
  }
  return (Math.round(account.balance * 100) + deltaCents) / 100;
}
