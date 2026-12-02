import type { Account, BalanceSnapshot, CreditCardAccount, Goal, SnapshotAccount, Transaction } from "./types";
import { isCashFlowExpense } from "./cash-flow.ts";

export const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function amountChange(current: number, previous: number) {
  const amount = current - previous;
  return { amount, percentage: previous === 0 ? (current === 0 ? 0 : null) : amount / Math.abs(previous) * 100 };
}

export function availableCredit(account: CreditCardAccount): number | undefined {
  return account.creditLimit === undefined ? undefined : Math.max(0, account.creditLimit - account.balance);
}

export function creditUtilization(account: CreditCardAccount): number | undefined {
  const limit = account.creditLimit;
  return limit && limit > 0 ? account.balance / limit * 100 : undefined;
}

function netPositionFromBalances(accounts: (Pick<SnapshotAccount, "type" | "balance"> & { includeInNetWorth?: boolean })[]): number {
  return accounts.filter((account) => account.includeInNetWorth !== false).reduce(
    (total, account) => total + (account.type === "credit" || account.type === "loan" ? -account.balance : account.balance), 0,
  );
}

export function netPosition(accounts: Account[]): number {
  return netPositionFromBalances(accounts);
}

export function snapshotNetPositionInRange(snapshots: BalanceSnapshot[], range: { start: string; end: string }): number | undefined {
  let latest: BalanceSnapshot | undefined;
  for (const snapshot of snapshots) {
    if (snapshot.date >= range.start && snapshot.date <= range.end && (!latest || snapshot.date > latest.date)) latest = snapshot;
  }
  return latest ? netPositionFromBalances(latest.accounts) : undefined;
}

export function accountOverview(accounts: Account[]) {
  const total = (type: Account["type"]) => accounts.filter((account) => account.type === type).reduce((sum, account) => sum + account.balance, 0);
  return { checking: total("checking"), savings: total("savings"), credit: total("credit"), netPosition: netPosition(accounts) };
}

export function goalOverview(goals: Goal[]) {
  return goals.reduce((totals, goal) => ({
    current: totals.current + goal.current,
    target: totals.target + goal.target,
    completed: totals.completed + (goal.current >= goal.target ? 1 : 0),
  }), { current: 0, target: 0, completed: 0 });
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function cashFlowForRange(transactions: Transaction[], start: string, end: string, accounts: Account[] = []) {
  const items = transactions.filter((item) => item.date >= start && item.date <= end);
  void accounts;
  return {
    income: items.filter((item) => item.type === "income" && (!item.status || item.status === "posted")).reduce((sum, item) => sum + item.amount, 0),
    expenses: items.filter(isCashFlowExpense).reduce((sum, item) => sum + (item.type === "refund" ? -item.amount : item.amount), 0),
  };
}

export function cashFlow(transactions: Transaction[], months: number, now = new Date(), accounts: Account[] = []) {
  return Array.from({ length: months }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - months + index + 1, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    return {
      name: date.toLocaleDateString("en-US", { month: "short", ...(months > 6 ? { year: "2-digit" } : {}) }),
      ...cashFlowForRange(transactions, `${key}-01`, dateKey(monthEnd), accounts),
    };
  });
}

export function cashFlowByWeek(transactions: Transaction[], now = new Date(), accounts: Account[] = []) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const firstDay = new Date(end);
  firstDay.setDate(firstDay.getDate() - 27);
  return Array.from({ length: 4 }, (_, index) => {
    const start = new Date(firstDay);
    start.setDate(start.getDate() + index * 7);
    const stop = new Date(start);
    stop.setDate(stop.getDate() + 6);
    const startLabel = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const endLabel = start.getMonth() === stop.getMonth()
      ? String(stop.getDate())
      : stop.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return {
      name: `${startLabel}–${endLabel}`,
      ...cashFlowForRange(transactions, dateKey(start), dateKey(stop), accounts),
    };
  });
}

export function cashFlowByDay(transactions: Transaction[], now = new Date(), accounts: Account[] = []) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const firstDay = new Date(end);
  firstDay.setDate(firstDay.getDate() - 6);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDay);
    date.setDate(date.getDate() + index);
    return {
      name: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      ...cashFlowForRange(transactions, dateKey(date), dateKey(date), accounts),
    };
  });
}
