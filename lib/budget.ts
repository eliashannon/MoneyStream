import type { Account, Budget, Transaction } from "./types";
import { isCashFlowExpense } from "./cash-flow.ts";

export interface BudgetProgress extends Budget {
  spent: number;
  previousMonthSpent: number;
  remaining: number;
  percent: number;
  transactionCount: number;
}

export function budgetProgress(budgets: Budget[], transactions: Transaction[], month: string, accounts: Account[] = []): BudgetProgress[] {
  const [year, monthNumber] = month.split("-").map(Number);
  const previousDate = new Date(year, monthNumber - 2, 1);
  const previousMonth = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, "0")}`;
  const spending = new Map<string, { amount: number; previous: number; count: number }>();
  void accounts;
  for (const transaction of transactions) {
    if (!isCashFlowExpense(transaction)) continue;
    const transactionMonth = transaction.date.slice(0, 7);
    if (transactionMonth !== month && transactionMonth !== previousMonth) continue;
    const category = transaction.category.trim() || "Uncategorized";
    const current = spending.get(category) ?? { amount: 0, previous: 0, count: 0 };
    if (transactionMonth === month) {
      current.amount += transaction.type === "refund" ? -transaction.amount : transaction.amount;
      current.count += 1;
    } else current.previous += transaction.type === "refund" ? -transaction.amount : transaction.amount;
    spending.set(category, current);
  }

  return budgets.map((budget) => {
    const { amount = 0, previous = 0, count = 0 } = spending.get(budget.category.trim()) ?? {};
    const spent = Math.round(amount * 100) / 100;
    const previousMonthSpent = Math.round(previous * 100) / 100;
    return {
      ...budget,
      spent,
      previousMonthSpent,
      remaining: Math.round((budget.monthlyLimit - spent) * 100) / 100,
      percent: budget.monthlyLimit > 0 ? spent / budget.monthlyLimit * 100 : 0,
      transactionCount: count,
    };
  });
}

export function budgetOverview(items: BudgetProgress[]) {
  const monthlyLimit = Math.round(items.reduce((sum, item) => sum + item.monthlyLimit, 0) * 100) / 100;
  const spent = Math.round(items.reduce((sum, item) => sum + item.spent, 0) * 100) / 100;
  const remaining = Math.round((monthlyLimit - spent) * 100) / 100;
  return {
    monthlyLimit,
    spent,
    remaining,
    percent: monthlyLimit > 0 ? spent / monthlyLimit * 100 : 0,
    overBudget: items.filter((item) => item.remaining < 0).length,
  };
}
