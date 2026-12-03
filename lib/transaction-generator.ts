import type { Transaction } from "./types";

export type TransactionFrequency = "weekly" | "biweekly" | "monthly" | "annually";

export const MAX_GENERATED_TRANSACTIONS = 1000;

function parseDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Enter valid start and end dates.");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("Enter valid start and end dates.");
  }
  return date;
}

function dateAt(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month, day);
  return date;
}

function formatDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function generateTransactionDates(startDate: string, endDate: string, frequency: TransactionFrequency): string[] {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (start > end) throw new Error("The end date must be on or after the start date.");

  const dates: string[] = [];
  const anchorYear = start.getUTCFullYear();
  const anchorMonth = start.getUTCMonth();
  const anchorDay = start.getUTCDate();
  const intervalDays = frequency === "weekly" ? 7 : frequency === "biweekly" ? 14 : 0;

  for (let index = 0; ; index++) {
    let current: Date;
    if (intervalDays) {
      current = new Date(start);
      current.setUTCDate(anchorDay + intervalDays * index);
    } else if (frequency === "monthly") {
      const monthIndex = anchorYear * 12 + anchorMonth + index;
      const year = Math.floor(monthIndex / 12);
      const month = monthIndex % 12;
      const lastDay = dateAt(year, month + 1, 0).getUTCDate();
      current = dateAt(year, month, Math.min(anchorDay, lastDay));
    } else if (frequency === "annually") {
      const year = anchorYear + index;
      const lastDay = dateAt(year, anchorMonth + 1, 0).getUTCDate();
      current = dateAt(year, anchorMonth, Math.min(anchorDay, lastDay));
    } else {
      throw new Error("Choose a valid transaction frequency.");
    }

    if (current > end) break;
    dates.push(formatDate(current));
    if (dates.length > MAX_GENERATED_TRANSACTIONS) {
      throw new RangeError(`A maximum of ${MAX_GENERATED_TRANSACTIONS.toLocaleString()} transactions can be generated at once. Choose a shorter date range.`);
    }
  }

  return dates;
}

export function generatedPostingDate(originDate: string, frequency: TransactionFrequency): string {
  const origin = parseDate(originDate);
  if (frequency === "annually") {
    const year = origin.getUTCFullYear() + 1;
    const month = origin.getUTCMonth();
    return formatDate(dateAt(year, month, Math.min(origin.getUTCDate(), dateAt(year, month + 1, 0).getUTCDate())));
  }
  const days = frequency === "weekly" ? 7 : frequency === "biweekly" ? 14 : frequency === "monthly" ? 31 : undefined;
  if (days === undefined) throw new Error("Choose a valid transaction frequency.");
  origin.setUTCDate(origin.getUTCDate() + days);
  return formatDate(origin);
}

export function matureGeneratedTransactions(transactions: Transaction[], today: string): Transaction[] {
  parseDate(today);
  return transactions
    .filter((item) => item.generatedOriginDate && item.type !== "payment" && item.status === "scheduled" && item.date <= today)
    .map((item) => ({ ...item, status: "posted" }));
}
