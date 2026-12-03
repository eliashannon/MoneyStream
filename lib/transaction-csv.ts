import { z } from "zod";
import type { Account, Transaction } from "./types";

const columns = ["id", "date", "description", "accountId", "toAccountId", "transferId", "linkedTransactionId", "paymentSide", "sourceTransactionId", "reconciled", "originalType", "originalAccountId", "originalToAccountId", "category", "type", "amount", "status", "recurring", "notes", "generatedOriginDate"] as const;
const precedingColumns = columns.slice(0, -1);
const previousColumns = ["id", "date", "description", "accountId", "toAccountId", "transferId", "linkedTransactionId", "paymentSide", "sourceTransactionId", "category", "type", "amount", "status", "recurring", "notes"] as const;
const legacyColumns = ["id", "date", "description", "accountId", "category", "type", "amount", "status", "recurring", "notes"] as const;
const schema = z.object({
  id: z.string().min(1), date: z.iso.date(), description: z.string().trim().min(1),
  accountId: z.string(), toAccountId: z.string().optional(), transferId: z.string().optional(), linkedTransactionId: z.string().optional(),
  paymentSide: z.enum(["", "outgoing", "incoming"]).optional(), sourceTransactionId: z.string().optional(),
  reconciled: z.enum(["", "true", "false"]).optional(), originalType: z.enum(["income", "expense", "transfer", "payment", "refund", ""]).optional(),
  originalAccountId: z.string().optional(), originalToAccountId: z.string().optional(),
  category: z.string(), type: z.enum(["income", "expense", "transfer", "payment", "refund"]),
  amount: z.string().min(1).refine((value) => Number.isFinite(Number(value)) && Number(value) >= 0),
  status: z.enum(["", "scheduled", "pending", "posted", "failed", "canceled"]), recurring: z.enum(["", "true", "false"]), notes: z.string(),
  generatedOriginDate: z.union([z.literal(""), z.iso.date()]).optional(),
});

function protect(value: string) {
  return /^'|^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
}

function unprotect(value: string) {
  return /^'(?:'|[\s]*[=+\-@]|[\t\r\n])/.test(value) ? value.slice(1) : value;
}

function quote(value: string) {
  return `"${protect(value).replaceAll('"', '""')}"`;
}

export function exportTransactionsCsv(transactions: Transaction[]) {
  const rows = transactions.map((item) => [
    item.id, item.date, item.description, item.accountId ?? "", item.toAccountId ?? "", item.transferId ?? "",
    item.linkedTransactionId ?? "", item.paymentSide ?? "", item.sourceTransactionId ?? "", item.reconciled === undefined ? "" : String(item.reconciled),
    item.originalType ?? "", item.originalAccountId ?? "", item.originalToAccountId ?? "", item.category, item.type,
    String(item.amount), item.status ?? "", item.recurring === undefined ? "" : String(item.recurring), item.notes ?? "", item.generatedOriginDate ?? "",
  ].map(quote).join(","));
  return [columns.join(","), ...rows].join("\r\n") + "\r\n";
}

function parseRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false, closed = false;
  for (let i = 0; i < input.length; i++) {
    const character = input[i];
    if (quoted) {
      if (character === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (character === '"') { quoted = false; closed = true; }
      else field += character;
    } else if (character === '"' && !field && !closed) quoted = true;
    else if (character === "," || character === "\n" || character === "\r") {
      row.push(field); field = ""; closed = false;
      if (character !== ",") {
        rows.push(row); row = [];
        if (character === "\r" && input[i + 1] === "\n") i++;
      }
    } else {
      if (closed || character === '"') throw new Error("Invalid CSV quoting.");
      field += character;
    }
  }
  if (quoted) throw new Error("Unclosed CSV field.");
  if (field || row.length || closed) { row.push(field); rows.push(row); }
  return rows;
}

export function importTransactionsCsv(input: string, userId: string, accounts: Account[], existing: Transaction[]): Transaction[] {
  const rows = parseRows(input.replace(/^\uFEFF/, ""));
  const headers = rows[0] ?? [];
  const selectedColumns = headers.length === columns.length && headers.every((value, index) => value === columns[index])
    ? columns
    : headers.length === precedingColumns.length && headers.every((value, index) => value === precedingColumns[index])
      ? precedingColumns
    : headers.length === previousColumns.length && headers.every((value, index) => value === previousColumns[index])
      ? previousColumns
      : headers.length === legacyColumns.length && headers.every((value, index) => value === legacyColumns[index]) ? legacyColumns : undefined;
  if (!selectedColumns) {
    throw new Error("CSV columns do not match the MoneyStream export format.");
  }
  if (rows.length === 1) throw new Error("CSV contains no transactions.");
  const accountIds = new Set(accounts.map((account) => account.id));
  const ids = new Set(existing.map((item) => item.id));
  return rows.slice(1).map((row, index) => {
    if (row.length !== selectedColumns.length) throw new Error(`Invalid column count on row ${index + 2}.`);
    const parsed = schema.safeParse(Object.fromEntries(selectedColumns.map((column, i) => [column, unprotect(row[i])])));
    if (!parsed.success) throw new Error(`Invalid transaction on row ${index + 2}.`);
    const item = parsed.data;
    if (ids.has(item.id)) throw new Error(`Duplicate transaction ID on row ${index + 2}.`);
    if ((item.accountId && !accountIds.has(item.accountId)) || (item.toAccountId && !accountIds.has(item.toAccountId))) throw new Error(`Unknown account on row ${index + 2}.`);
    ids.add(item.id);
    return {
      id: item.id, userId, date: item.date, description: item.description, accountId: item.accountId || undefined,
      category: item.category, type: item.type, amount: Number(item.amount), status: item.status || undefined,
      recurring: item.recurring === "" ? undefined : item.recurring === "true", notes: item.notes || undefined,
      ...(item.toAccountId ? { toAccountId: item.toAccountId } : {}),
      ...(item.transferId ? { transferId: item.transferId } : {}),
      ...(item.linkedTransactionId ? { linkedTransactionId: item.linkedTransactionId } : {}),
      ...(item.paymentSide ? { paymentSide: item.paymentSide } : {}),
      ...(item.sourceTransactionId ? { sourceTransactionId: item.sourceTransactionId } : {}),
      ...(item.reconciled ? { reconciled: item.reconciled === "true" } : {}),
      ...(item.originalType ? { originalType: item.originalType } : {}),
      ...(item.originalAccountId ? { originalAccountId: item.originalAccountId } : {}),
      ...(item.originalToAccountId ? { originalToAccountId: item.originalToAccountId } : {}),
      ...(item.generatedOriginDate ? { generatedOriginDate: item.generatedOriginDate } : {}),
    };
  });
}
