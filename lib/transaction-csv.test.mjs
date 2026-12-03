import { strict as assert } from "node:assert";
import { test } from "node:test";
import { exportTransactionsCsv, importTransactionsCsv } from "./transaction-csv.ts";

const transaction = { id: "1", userId: "u", date: "2026-01-01", description: "=test,\"quoted\"", category: "'food", type: "expense", amount: 10, accountId: "a", status: "pending", recurring: true, notes: "line one\nline two" };
const accounts = [{ id: "a" }];

test("CSV round-trips quoted, multiline and spreadsheet-sensitive fields", () => {
  const csv = exportTransactionsCsv([transaction]);
  assert.match(csv, /"'=test/);
  assert.deepEqual(importTransactionsCsv(csv, "u", accounts, []), [transaction]);
});

test("CSV rejects duplicates, missing accounts and malformed input", () => {
  const csv = exportTransactionsCsv([transaction]);
  assert.throws(() => importTransactionsCsv(csv, "u", accounts, [transaction]), /Duplicate/);
  assert.throws(() => importTransactionsCsv(csv, "u", [], []), /Unknown account/);
  assert.throws(() => importTransactionsCsv('id,date\n"unclosed', "u", accounts, []), /Unclosed/);
});

test("CSV preserves generated transaction origin and accepts exports without that column", () => {
  const generated = { ...transaction, status: "scheduled", date: "2026-02-01", generatedOriginDate: "2026-01-01" };
  assert.deepEqual(importTransactionsCsv(exportTransactionsCsv([generated]), "u", accounts, []), [generated]);
  const oldCsv = exportTransactionsCsv([transaction]).replace(",generatedOriginDate", "").replace(/,""\r\n$/, "\r\n");
  assert.deepEqual(importTransactionsCsv(oldCsv, "u", accounts, []), [transaction]);
});
