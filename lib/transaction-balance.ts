import type { Account, Transaction } from "./types";

export function transactionBalanceDelta(transaction: Pick<Transaction, "status" | "type" | "amount">, account: Account): number {
  if (transaction.status !== "posted" || (transaction.type !== "income" && transaction.type !== "expense")) return 0;
  const isLiability = account.type === "credit" || account.type === "loan";
  const direction = transaction.type === "income" ? 1 : -1;
  return direction * (isLiability ? -1 : 1) * transaction.amount;
}

export function accountBalanceAfterTransactions(account: Account, previous: Transaction[], next: Transaction[]): number {
  let deltaCents = 0;
  for (const item of previous) {
    if (item.accountId === account.id) deltaCents -= Math.round(transactionBalanceDelta(item, account) * 100);
  }
  for (const item of next) {
    if (item.accountId === account.id) deltaCents += Math.round(transactionBalanceDelta(item, account) * 100);
  }
  return (Math.round(account.balance * 100) + deltaCents) / 100;
}
