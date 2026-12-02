import type { Account, Transaction } from "./types";

export type FinancialIssue = {
  code: "missing-account" | "unlinked-payment" | "broken-payment-link" | "possible-duplicate" | "missing-source";
  transactionIds: string[];
  message: string;
};

export type PaymentMatchSuggestion = {
  outgoingId: string;
  incomingId: string;
  amount: number;
  dateDifferenceDays: number;
};

function dayDifference(first: string, second: string): number {
  return Math.abs(Date.parse(`${first}T00:00:00Z`) - Date.parse(`${second}T00:00:00Z`)) / 86_400_000;
}

function paymentDescription(value: string) {
  return /\b(payment|autopay|card|credit)\b/i.test(value);
}

export function suggestPaymentMatches(transactions: Transaction[], accounts: Account[], maxDateDifferenceDays = 3): PaymentMatchSuggestion[] {
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const outgoing = transactions.filter((item) => {
    const account = item.accountId ? accountsById.get(item.accountId) : undefined;
    return (!item.status || item.status === "posted")
      && !item.transferId && !item.toAccountId
      && (item.type === "payment" || item.type === "expense")
      && (account?.type === "checking" || account?.type === "savings")
      && paymentDescription(item.description);
  });
  const incoming = transactions.filter((item) => {
    const account = item.accountId ? accountsById.get(item.accountId) : undefined;
    return (!item.status || item.status === "posted")
      && !item.transferId && !item.toAccountId
      && (item.type === "payment" || item.type === "income")
      && account?.type === "credit"
      && paymentDescription(item.description);
  });
  const suggestions: PaymentMatchSuggestion[] = [];
  for (const debit of outgoing) {
    for (const credit of incoming) {
      if (debit.userId !== credit.userId || Math.round(debit.amount * 100) !== Math.round(credit.amount * 100)) continue;
      const difference = dayDifference(debit.date, credit.date);
      if (difference > maxDateDifferenceDays) continue;
      suggestions.push({
        outgoingId: debit.id,
        incomingId: credit.id,
        amount: debit.amount,
        dateDifferenceDays: difference,
      });
    }
  }
  return suggestions.sort((left, right) => left.dateDifferenceDays - right.dateDifferenceDays || left.outgoingId.localeCompare(right.outgoingId));
}

export function validateFinancialData(accounts: Account[], transactions: Transaction[]): FinancialIssue[] {
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const transactionById = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  const groups = new Map<string, Transaction[]>();
  const issues: FinancialIssue[] = [];

  for (const item of transactions) {
    if ((item.accountId && !accountsById.has(item.accountId)) || (item.toAccountId && !accountsById.has(item.toAccountId))) {
      issues.push({ code: "missing-account", transactionIds: [item.id], message: "Transaction references an account that no longer exists." });
    }
    if (item.type === "payment") {
      if (!item.transferId || !item.paymentSide) {
        issues.push({ code: "unlinked-payment", transactionIds: [item.id], message: "Payment needs review because it has no linked counterpart." });
      } else {
        const group = groups.get(item.transferId) ?? [];
        group.push(item);
        groups.set(item.transferId, group);
      }
    }
    if (item.sourceTransactionId && !transactionById.has(item.sourceTransactionId)) {
      issues.push({ code: "missing-source", transactionIds: [item.id], message: "Scheduled card payment no longer has its source purchase." });
    }
  }

  for (const [transferId, group] of groups) {
    const outgoing = group.find((item) => item.paymentSide === "outgoing");
    const incoming = group.find((item) => item.paymentSide === "incoming");
    if (group.length !== 2 || !outgoing || !incoming || outgoing.linkedTransactionId !== incoming.id
      || incoming.linkedTransactionId !== outgoing.id || outgoing.amount !== incoming.amount
      || outgoing.status !== incoming.status || outgoing.accountId !== incoming.toAccountId
      || outgoing.toAccountId !== incoming.accountId) {
      issues.push({ code: "broken-payment-link", transactionIds: group.map((item) => item.id), message: `Payment link ${transferId} is incomplete or inconsistent.` });
    }
  }

  const seen = new Map<string, Transaction>();
  for (const item of transactions) {
    if (item.type !== "payment" || item.paymentSide !== "outgoing" || item.status !== "posted") continue;
    const key = `${item.accountId}:${item.toAccountId}:${Math.round(item.amount * 100)}:${item.date}`;
    const previous = seen.get(key);
    if (previous) {
      issues.push({ code: "possible-duplicate", transactionIds: [previous.id, item.id], message: "Possible duplicate card payment; review before changing either record." });
    } else seen.set(key, item);
  }

  return issues;
}
