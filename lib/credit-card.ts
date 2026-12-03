import type { Account, CreditCardAccount, Transaction } from "./types";
import { transactionBalanceDelta } from "./transaction-balance.ts";

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function statementClosingDate(transactionDate: string, closingDate?: string): string | undefined {
  if (!validDate(transactionDate) || !closingDate || !validDate(closingDate)) return undefined;
  const [yearPart, monthPart, dayPart] = transactionDate.split("-").map(Number);
  const closingDay = Number(closingDate.slice(-2));
  if (!closingDay || closingDay > 31) return undefined;

  let year = yearPart;
  let month = monthPart;
  if (dayPart > closingDay) {
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  const lastDay = new Date(year, month, 0).getDate();
  const day = Math.min(closingDay, lastDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function latestStatementDate(today: string, closingDate?: string): string | undefined {
  if (!validDate(today) || !closingDate || !validDate(closingDate)) return undefined;
  const [year, month, day] = today.split("-").map(Number);
  const closingDay = Number(closingDate.slice(-2));
  if (!closingDay || closingDay > 31) return undefined;
  const lastDay = (targetYear: number, targetMonth: number) => new Date(targetYear, targetMonth, 0).getDate();
  let dateYear = year;
  let dateMonth = month;
  let dateDay = Math.min(closingDay, lastDay(dateYear, dateMonth));
  if (dateDay > day) {
    dateMonth -= 1;
    if (dateMonth === 0) { dateMonth = 12; dateYear -= 1; }
    dateDay = Math.min(closingDay, lastDay(dateYear, dateMonth));
  }
  return `${dateYear}-${String(dateMonth).padStart(2, "0")}-${String(dateDay).padStart(2, "0")}`;
}

export function statementBalanceAtClose(account: CreditCardAccount, transactions: Transaction[], closingDate: string): number {
  const transactionsAfterClose = transactions
    .filter((item) => item.date > closingDate && item.status === "posted")
    .reduce((delta, item) => delta + transactionBalanceDelta(item, account), 0);
  return Math.round((account.balance - transactionsAfterClose) * 100) / 100;
}

export function currentStatement(account: CreditCardAccount, transactions: Transaction[], today: string): { statementDate?: string; statementBalance: number } {
  const statementDate = latestStatementDate(today, account.closingDate);
  return {
    statementDate,
    statementBalance: statementDate ? statementBalanceAtClose(account, transactions, statementDate) : account.balance,
  };
}

function localDate(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

export function currentCycleBalance(account: CreditCardAccount, transactions: Transaction[], today = localDate()): number {
  if (!validDate(today)) throw new Error("Invalid date for the current statement.");
  const yesterday = new Date(`${today}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const previousClose = latestStatementDate(yesterday.toISOString().slice(0, 10), account.closingDate);
  if (!previousClose) return account.balance;

  const cents = transactions.reduce((sum, item) => {
    if (item.userId !== account.userId || item.date <= previousClose || item.date > today) return sum;
    return sum + Math.round(transactionBalanceDelta(item, account) * 100);
  }, 0);
  return Math.max(0, cents) / 100;
}

export function generateCardAutopayments(
  charges: Transaction[],
  accounts: Account[],
  createId: (index: number) => string = () => crypto.randomUUID(),
  today = localDate(),
): Transaction[] {
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const payments: Transaction[] = [];

  for (const charge of charges) {
    if (charge.type !== "expense" || (charge.status !== "posted" && !(charge.generatedOriginDate && charge.status === "scheduled")) || !charge.accountId) continue;
    const card = accountsById.get(charge.accountId);
    if (card?.type !== "credit" || !card.paymentAccountId || !accountsById.has(card.paymentAccountId)) continue;
    const source = accountsById.get(card.paymentAccountId);
    if (!source || (source.type !== "checking" && source.type !== "savings")) continue;
    const date = statementClosingDate(charge.date, card.closingDate);
    if (!date) continue;

    payments.push({
      id: createId(payments.length),
      userId: charge.userId,
      description: `Credit card autopay · ${charge.description}`,
      category: charge.category,
      type: "payment",
      amount: charge.amount,
      date,
      accountId: source.id,
      toAccountId: card.id,
      sourceTransactionId: charge.id,
      recurring: charge.recurring,
      status: date <= today ? "posted" : "scheduled",
    });
  }

  return payments;
}

export function matureScheduledCardPayments(transactions: Transaction[], today: string): Transaction[] {
  if (!validDate(today)) return [];

  const groups = new Map<string, Transaction[]>();
  const mature = new Map<string, Transaction>();

  for (const item of transactions) {
    if (item.type !== "payment" || !item.transferId) continue;
    const key = `${item.userId}\u0000${item.transferId}`;
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    const outgoing = group.find((item) => item.paymentSide === "outgoing");
    const incoming = group.find((item) => item.paymentSide === "incoming");
    if (group.length !== 2 || !outgoing || !incoming
      || outgoing.status !== "scheduled" || incoming.status !== "scheduled"
      || !validDate(outgoing.date) || !validDate(incoming.date)
      || outgoing.date > today || incoming.date > today
      || outgoing.userId !== incoming.userId
      || outgoing.linkedTransactionId !== incoming.id || incoming.linkedTransactionId !== outgoing.id
      || outgoing.amount !== incoming.amount || outgoing.sourceTransactionId !== incoming.sourceTransactionId
      || outgoing.date !== incoming.date || outgoing.generatedOriginDate !== incoming.generatedOriginDate
      || outgoing.accountId !== incoming.toAccountId || outgoing.toAccountId !== incoming.accountId) continue;
    mature.set(outgoing.id, { ...outgoing, status: "posted" });
    mature.set(incoming.id, { ...incoming, status: "posted" });
  }

  for (const item of transactions) {
    if (item.type === "payment" && !item.transferId && !item.paymentSide
      && item.status === "scheduled" && validDate(item.date) && item.date <= today) {
      mature.set(item.id, { ...item, status: "posted" });
    }
  }

  return [...mature.values()];
}
