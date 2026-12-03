export interface User {
  id: string;
  username: string;
  password: string;
  createdAt: string;
}

export interface Session {
  userId: string;
  username: string;
}

interface BaseAccount {
  id: string;
  userId: string;
  name: string;
  institution: string;
  balance: number;
  notes?: string;
  createdAt: string;
  includeInNetWorth?: boolean;
}

export interface CreditCardAccount extends BaseAccount {
  type: "credit";
  statementBalance: number;
  minimumPayment?: number;
  dueDate?: string;
  color?: string;
  creditLimit?: number;
  closingDate?: string;
  statementDate?: string;
  paymentAccountId?: string;
}

export interface BankAccount extends BaseAccount {
  type: "checking" | "savings" | "cash" | "investment" | "loan" | "other";
}

export type Account = CreditCardAccount | BankAccount;

export interface ActivityEvent {
  id: string;
  userId: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  userId: string;
  description: string;
  category: string;
  type: "income" | "expense" | "transfer" | "payment" | "refund";
  amount: number;
  date: string;
  accountId?: string;
  notes?: string;
  recurring?: boolean;
  status?: "scheduled" | "pending" | "posted" | "failed" | "canceled";
  generatedOriginDate?: string;
  toAccountId?: string;
  sourceTransactionId?: string;
  transferId?: string;
  linkedTransactionId?: string;
  paymentSide?: "outgoing" | "incoming";
  reconciled?: boolean;
  originalType?: Transaction["type"];
  originalAccountId?: string;
  originalToAccountId?: string;
}

/** One account's balance as it was recorded in a daily snapshot. */
export interface SnapshotAccount {
  accountId: string;
  name: string;
  type: Account["type"];
  balance: number;
  includeInNetWorth: boolean;
}

/**
 * The balances of all of a user's accounts on one calendar day. Recorded locally
 * whenever accounts load or change; the last recording of a day wins.
 */
export interface BalanceSnapshot {
  id: string;
  userId: string;
  date: string;
  accounts: SnapshotAccount[];
}

export interface Goal {
  id: string;
  userId: string;
  name: string;
  current: number;
  target: number;
  description?: string;
  targetDate?: string;
  category?: string;
  monthlyTarget?: number;
  paused?: boolean;
}

export interface Budget {
  id: string;
  userId: string;
  category: string;
  monthlyLimit: number;
  createdAt: string;
}

export interface CategoryList {
  id: string;
  userId: string;
  names: string[];
}
