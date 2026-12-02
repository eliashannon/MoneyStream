import type { Account } from "./types";

export const accountTypeLabels: Record<Account["type"], string> = {
  credit: "Credit card",
  checking: "Checking",
  savings: "Savings",
  cash: "Cash",
  investment: "Investment",
  loan: "Loan",
  other: "Other",
};

export function accountDisplay(account: Account) {
  return {
    title: account.institution,
    subtitle: `${accountTypeLabels[account.type]} · ${account.name}`,
  };
}

export function accountPickerLabel(account: Pick<Account, "institution" | "name">): string {
  return `${account.institution} - ${account.name}`;
}
