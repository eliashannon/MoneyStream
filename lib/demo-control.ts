import type { Account, BalanceSnapshot, Transaction } from "./types";

export const demoExpenseCategories = [
  "Housing", "Groceries", "Restaurants", "Transportation", "Utilities", "Subscriptions",
  "Entertainment", "Shopping", "Healthcare", "Insurance", "Personal", "Miscellaneous",
] as const;

export const demoIncomeCategories = ["Salary", "Freelance", "Interest", "Other income"] as const;

export type DemoFrequency = "daily" | "weekly" | "monthly";

export interface DemoScenarioOptions {
  monthlyIncome: number;
  monthlyExpenses: number;
  startingCash: number;
  startingSavings: number;
  startingInvestments: number;
  startingLiabilities: number;
  incomeChange: number;
  expenseChange: number;
  monthlySavings: number;
  monthlyInvestments: number;
  months: number;
  startDate?: string;
}

export interface DemoScenarioMonth {
  date: string;
  income: number;
  expenses: number;
  cashFlow: number;
  projectedCash: number;
  projectedSavings: number;
  projectedInvestments: number;
  projectedNetWorth: number;
}

function parseDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function hash(value: string) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) result = Math.imul(result ^ value.charCodeAt(index), 16777619);
  return result >>> 0;
}

function randomFor(seed: string) {
  let value = hash(seed) || 1;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function cents(value: number) {
  return Math.round(value * 100) / 100;
}

export function generateDemoBalanceSnapshots(
  accounts: Account[],
  asOfDate: string,
  openingBalances: Record<string, number>,
): BalanceSnapshot[] {
  const today = parseDate(asOfDate);
  const yearStart = new Date(today.getFullYear(), 0, 1);
  const yearStartDate = formatDate(yearStart);
  const totalYearDays = Math.max(1, Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(yearStart.getFullYear(), 0, 1)) / 86_400_000));
  const snapshotDates = new Set([yearStartDate, asOfDate]);

  for (let month = 0; month <= today.getMonth(); month += 1) {
    const monthEnd = new Date(today.getFullYear(), month + 1, 0);
    if (monthEnd <= today) snapshotDates.add(formatDate(monthEnd));
  }

  return [...snapshotDates].sort().map((date) => {
    const snapshotDate = parseDate(date);
    const elapsedDays = Math.round((Date.UTC(snapshotDate.getFullYear(), snapshotDate.getMonth(), snapshotDate.getDate()) - Date.UTC(yearStart.getFullYear(), 0, 1)) / 86_400_000);
    const progress = Math.min(1, elapsedDays / totalYearDays);
    return {
      id: `demo:${date}`,
      userId: "demo",
      date,
      accounts: accounts.map((account) => {
        const openingBalance = openingBalances[account.id] ?? account.balance;
        return {
          accountId: account.id,
          name: account.name,
          type: account.type,
          balance: cents(openingBalance + (account.balance - openingBalance) * progress),
          includeInNetWorth: account.includeInNetWorth !== false,
        };
      }),
    };
  });
}

export function planCategoryAdjustment(options: {
  transactions: Transaction[];
  userId: string;
  idPrefix: string;
  accountId?: string;
  category: string;
  type: "income" | "expense";
  mode: "increase" | "decrease" | "set";
  amount: number;
  startDate: string;
  endDate: string;
}): { upserts: Transaction[]; deletes: string[]; totalChange: number } {
  const start = parseDate(options.startDate);
  const end = parseDate(options.endDate);
  const upserts = new Map<string, Transaction>();
  const deletes = new Set<string>();
  let totalChange = 0;
  const category = options.category.trim().toLocaleLowerCase();

  for (const month = new Date(start.getFullYear(), start.getMonth(), 1); month <= end; month.setMonth(month.getMonth() + 1)) {
    const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
    const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const periodStart = monthStart < start ? start : monthStart;
    const periodEnd = monthEnd > end ? end : monthEnd;
    const existing = options.transactions.filter((item) =>
      item.userId === options.userId
      && item.type === options.type
      && item.category.trim().toLocaleLowerCase() === category
      && item.date >= formatDate(periodStart)
      && item.date <= formatDate(periodEnd),
    );
    const current = cents(existing.reduce((sum, item) => sum + item.amount, 0));
    const target = options.mode === "increase"
      ? current + options.amount
      : options.mode === "decrease"
        ? Math.max(0, current - options.amount)
        : options.amount;
    let remaining = cents(Math.abs(target - current));
    totalChange += target - current;

    if (target > current) {
      const desiredDate = new Date(month.getFullYear(), month.getMonth(), Math.min(15, monthEnd.getDate()));
      const date = desiredDate < periodStart ? periodStart : desiredDate > periodEnd ? periodEnd : desiredDate;
      upserts.set(`${options.idPrefix}-${formatDate(month)}`, {
        id: `${options.idPrefix}-${formatDate(month)}`,
        userId: options.userId,
        description: `Demo adjustment · ${options.category}`,
        category: options.category.trim(),
        type: options.type,
        amount: remaining,
        date: formatDate(date),
        accountId: options.accountId,
        status: "posted",
      });
      continue;
    }

    for (const item of [...existing].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))) {
      if (remaining <= 0) break;
      const adjusted = cents(Math.max(0, item.amount - remaining));
      remaining = cents(remaining - (item.amount - adjusted));
      if (adjusted === 0) deletes.add(item.id);
      else upserts.set(item.id, { ...item, amount: adjusted });
    }
  }

  return { upserts: [...upserts.values()], deletes: [...deletes], totalChange: cents(totalChange) };
}

export function generateDemoTransactions(options: {
  userId: string;
  idPrefix: string;
  count: number;
  startDate: string;
  endDate: string;
  type: Transaction["type"];
  category: string;
  description: string;
  minimum: number;
  maximum: number;
  accountId?: string;
  recurring?: boolean;
  status?: "pending" | "posted";
}): Transaction[] {
  const start = parseDate(options.startDate);
  const end = parseDate(options.endDate);
  const days = Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000));
  return Array.from({ length: options.count }, (_, index) => {
    const random = randomFor(`${options.idPrefix}:${index}`);
    const date = new Date(start);
    date.setDate(date.getDate() + Math.floor(random() * (days + 1)));
    const amount = cents(options.minimum + random() * (options.maximum - options.minimum));
    return {
      id: `${options.idPrefix}-${index + 1}`,
      userId: options.userId,
      description: options.description.trim(),
      category: options.category.trim(),
      type: options.type,
      amount,
      date: formatDate(date),
      accountId: options.accountId,
      recurring: options.recurring,
      status: options.status ?? "posted",
    };
  });
}

export function generateRecurringTransactions(options: {
  userId: string;
  seriesId: string;
  description: string;
  category: string;
  type: Transaction["type"];
  amount: number;
  startDate: string;
  endDate: string;
  frequency: DemoFrequency;
  accountId?: string;
}): Transaction[] {
  const start = parseDate(options.startDate);
  const end = parseDate(options.endDate);
  const monthlyAnchorDay = start.getDate();
  const step = options.frequency === "daily" ? 1 : options.frequency === "weekly" ? 7 : 0;
  const seriesKey = hash(options.seriesId).toString(36);
  const transactions: Transaction[] = [];
  for (let date = new Date(start); date <= end && transactions.length < 500; ) {
    const dateKey = formatDate(date);
    transactions.push({
      id: `demo-recurring-${seriesKey}-${dateKey}`,
      userId: options.userId,
      description: options.description.trim(),
      category: options.category.trim(),
      type: options.type,
      amount: cents(options.amount),
      date: dateKey,
      accountId: options.accountId,
      recurring: true,
      status: "posted",
    });
    if (options.frequency === "monthly") {
      date = new Date(date.getFullYear(), date.getMonth() + 1, 1);
      date.setDate(Math.min(monthlyAnchorDay, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
    } else {
      date = new Date(date);
      date.setDate(date.getDate() + step);
    }
  }
  return transactions;
}

export function generateHistoricalTransactions(userId: string, startDate: string, endDate: string, accountId?: string): Transaction[] {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  const records: Transaction[] = [];
  const month = new Date(start.getFullYear(), start.getMonth(), 1);

  while (month <= end && records.length < 2_500) {
    const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
    const random = randomFor(`history:${monthKey}`);
    const rows: Array<{ day: number; description: string; category: string; type: Transaction["type"]; amount: number; recurring?: boolean }> = [
      { day: 5, description: "Monthly salary", category: "Salary", type: "income", amount: 5_200 + random() * 900, recurring: true },
      { day: 1, description: "Rent", category: "Housing", type: "expense", amount: 1_650 + random() * 300, recurring: true },
      { day: 3, description: "Utilities", category: "Utilities", type: "expense", amount: 115 + random() * 85, recurring: true },
      { day: 7, description: "Internet and subscriptions", category: "Subscriptions", type: "expense", amount: 65 + random() * 50, recurring: true },
      { day: 10, description: "Grocery market", category: "Groceries", type: "expense", amount: 90 + random() * 140 },
      { day: 14, description: "Local restaurant", category: "Restaurants", type: "expense", amount: 28 + random() * 95 },
      { day: 18, description: "Transit and fuel", category: "Transportation", type: "expense", amount: 45 + random() * 105 },
      { day: 21, description: "Personal purchase", category: month.getMonth() === 10 || month.getMonth() === 11 ? "Shopping" : "Personal", type: "expense", amount: 30 + random() * 180 },
      { day: 25, description: "Savings contribution", category: "Savings contribution", type: "transfer", amount: 250 + random() * 350 },
      { day: 30, description: "Interest earned", category: "Interest", type: "income", amount: 3 + random() * 18 },
    ];
    if (month.getMonth() % 2 === 0) rows.push({ day: 12, description: "Freelance project", category: "Freelance", type: "income", amount: 180 + random() * 620 });
    if (month.getMonth() % 3 === 0) rows.push({ day: 27, description: "Investment contribution", category: "Investment contribution", type: "transfer", amount: 100 + random() * 250 });
    if (month.getMonth() === 10 || month.getMonth() === 11) rows.push({ day: 28, description: "Seasonal gifts", category: "Shopping", type: "expense", amount: 110 + random() * 220 });

    for (const [index, row] of rows.entries()) {
      const date = new Date(month.getFullYear(), month.getMonth(), Math.min(row.day, new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()));
      const dateKey = formatDate(date);
      if (dateKey < startDate || dateKey > endDate) continue;
      records.push({
        id: `demo-history-${dateKey}-${index}`,
        userId,
        description: row.description,
        category: row.category,
        type: row.type,
        amount: cents(row.amount),
        date: dateKey,
        accountId,
        recurring: row.recurring,
        status: "posted",
      });
    }
    month.setMonth(month.getMonth() + 1);
  }
  return records;
}

export function simulateDemoScenario(options: DemoScenarioOptions): DemoScenarioMonth[] {
  let cash = options.startingCash;
  let savings = options.startingSavings;
  let investments = options.startingInvestments;
  const start = options.startDate ? parseDate(options.startDate) : new Date();
  start.setDate(1);
  if (!options.startDate) start.setMonth(start.getMonth() + 1);
  return Array.from({ length: options.months }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth() + index, 1);
    const income = cents(options.monthlyIncome * (1 + options.incomeChange / 100));
    const expenses = cents(options.monthlyExpenses * (1 + options.expenseChange / 100));
    const contribution = Math.max(0, options.monthlySavings);
    const investmentContribution = Math.max(0, options.monthlyInvestments);
    const cashFlow = cents(income - expenses);
    cash = cents(cash + cashFlow - contribution - investmentContribution);
    savings = cents(savings + contribution);
    investments = cents(investments + investmentContribution);
    return {
      date: formatDate(date),
      income,
      expenses,
      cashFlow,
      projectedCash: cash,
      projectedSavings: savings,
      projectedInvestments: investments,
      projectedNetWorth: cents(cash + savings + investments - options.startingLiabilities),
    };
  });
}
