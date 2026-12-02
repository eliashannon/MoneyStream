import { demoAccounts, demoActivity, demoBudgets, demoGoals, demoSnapshots, demoTransactions, demoUser } from "./demoData";
import { Account, ActivityEvent, BalanceSnapshot, Budget, Goal, Transaction, User } from "./types";
import { accountBalanceAfterTransactions } from "./transaction-balance";
import { z } from "zod";

// This adapter is the browser-only boundary to replace with a backend repository later.
const DB_NAME = "moneystream";
const STORES = ["users", "accounts", "activity", "transactions", "goals", "budgets", "balanceSnapshots"] as const;
type Store = (typeof STORES)[number];
let opening: Promise<IDBDatabase> | undefined;

function addIfMissing<T extends { id: string }>(store: IDBObjectStore, item: T) {
  const request = store.get(item.id);
  request.onsuccess = () => {
    if (request.result === undefined) store.add(item);
  };
}

function openDatabase(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 5);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        for (const name of STORES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
        const tx = request.transaction!;
        if (event.oldVersion === 0) {
          tx.objectStore("users").add(demoUser);
          demoAccounts.forEach((account) => tx.objectStore("accounts").add(account));
          demoActivity.forEach((event) => tx.objectStore("activity").add(event));
          demoBudgets.forEach((budget) => tx.objectStore("budgets").add(budget));
        }
        // Demo transactions and goals arrived with version 2. Adding them again on a
        // later upgrade would hit existing keys and abort the whole upgrade.
        if (event.oldVersion < 2) {
          demoTransactions.forEach((item) => tx.objectStore("transactions").add(item));
          demoGoals.forEach((item) => tx.objectStore("goals").add(item));
        }
        if (event.oldVersion >= 2 && event.oldVersion < 5) {
          for (const item of demoTransactions) addIfMissing(tx.objectStore("transactions"), item);
        }
        if (event.oldVersion < 5) {
          for (const snapshot of demoSnapshots) addIfMissing(tx.objectStore("balanceSnapshots"), snapshot);
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); opening = undefined; };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Database upgrade is blocked by another tab."));
    }).catch((error) => { opening = undefined; throw error; });
  }
  return opening!;
}

async function all<T>(store: Store): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error);
  });
}

async function write(store: Store, value: unknown, remove = false): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    if (remove) tx.objectStore(store).delete(value as IDBValidKey);
    else tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function changeTransactions(upserts: Transaction[], deletes: string[], addOnly = false): Promise<void> {
  const ids = [...upserts.map((item) => item.id), ...deletes];
  if (new Set(ids).size !== ids.length) throw new Error("A transaction can only be changed once per operation.");

  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["accounts", "transactions"], "readwrite");
    const accounts = tx.objectStore("accounts");
    const transactions = tx.objectStore("transactions");
    const previousById = new Map<string, Transaction>();
    let failure: Error | undefined;
    let pendingTransactions = addOnly ? 0 : ids.length;

    const abort = (error: Error) => {
      failure = error;
      tx.abort();
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(failure ?? tx.error ?? new Error("Transaction update failed."));
    tx.onabort = () => reject(failure ?? tx.error ?? new Error("Transaction update was aborted."));

    function updateBalancesAndRecords() {
      const balanceChanges = new Map<string, { previous: Transaction[]; next: Transaction[] }>();
      const addBalanceChange = (item: Transaction | undefined, direction: "previous" | "next") => {
        if (!item || !item.accountId || item.status !== "posted" || item.amount === 0 || (item.type !== "income" && item.type !== "expense")) return;
        const change = balanceChanges.get(item.accountId) ?? { previous: [], next: [] };
        change[direction].push(item);
        balanceChanges.set(item.accountId, change);
      };

      for (const id of ids) addBalanceChange(previousById.get(id), "previous");
      for (const item of upserts) addBalanceChange(item, "next");

      const accountIds = [...balanceChanges.keys()];
      let pendingAccounts = accountIds.length;

      const applyRecords = () => {
        for (const id of deletes) transactions.delete(id);
        for (const item of upserts) {
          if (addOnly) transactions.add(item);
          else transactions.put(item);
        }
      };

      if (!pendingAccounts) {
        applyRecords();
        return;
      }

      for (const accountId of accountIds) {
        const request = accounts.get(accountId);
        request.onsuccess = () => {
          if (failure) return;
          const account = request.result as Account | undefined;
          const changes = balanceChanges.get(accountId)!;
          if (!account) {
            abort(new Error(`Transaction references missing account ${accountId}.`));
            return;
          }
          if ([...changes.previous, ...changes.next].some((item) => item.userId !== account.userId)) {
            abort(new Error("Transaction and account ownership does not match."));
            return;
          }

          const balance = accountBalanceAfterTransactions(account, changes.previous, changes.next);
          if (balance !== account.balance) accounts.put({ ...account, balance });
          pendingAccounts -= 1;
          if (pendingAccounts === 0) applyRecords();
        };
        request.onerror = () => abort(request.error ?? new Error("Could not read the transaction account."));
      }
    }

    if (addOnly) {
      updateBalancesAndRecords();
      return;
    }

    if (!pendingTransactions) {
      updateBalancesAndRecords();
      return;
    }

    for (const id of ids) {
      const request = transactions.get(id);
      request.onsuccess = () => {
        if (failure) return;
        const previous = request.result as Transaction | undefined;
        const next = upserts.find((item) => item.id === id);
        if (previous && next && previous.userId !== next.userId) {
          abort(new Error("Transaction ownership cannot be changed."));
          return;
        }
        if (previous) previousById.set(id, previous);
        pendingTransactions -= 1;
        if (pendingTransactions === 0) updateBalancesAndRecords();
      };
      request.onerror = () => abort(request.error ?? new Error("Could not read the transaction."));
    }
  });
}

async function deleteAccount(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["accounts", "transactions"], "readwrite");
    const accounts = tx.objectStore("accounts");
    const request = accounts.get(id);
    request.onsuccess = () => {
      const account = request.result as Account | undefined;
      if (!account) return;
      accounts.delete(id);
      const transactions = tx.objectStore("transactions");
      const cursor = transactions.openCursor();
      cursor.onsuccess = () => {
        const item = cursor.result;
        if (!item) return;
        const transaction = item.value as Transaction;
        if (transaction.userId === account.userId && transaction.accountId === id) item.update({ ...transaction, accountId: undefined });
        item.continue();
      };
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Account deletion was aborted."));
  });
}

function requireDemoUser(userId: string) {
  if (userId !== "demo") throw new Error("Demo data operations are restricted to the demo account.");
}

async function clearDemoTransactions(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["transactions", "balanceSnapshots"], "readwrite");
    for (const name of ["transactions", "balanceSnapshots"] as const) {
      const store = tx.objectStore(name);
      const request = store.getAll();
      request.onsuccess = () => {
        for (const item of request.result as { id: string; userId: string }[]) if (item.userId === "demo") store.delete(item.id);
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Demo transaction clearing was aborted."));
  });
}

async function resetDemoData(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const names = ["accounts", "activity", "transactions", "goals", "budgets", "balanceSnapshots"] as const;
    const tx = db.transaction([...names], "readwrite");
    let remaining = names.length;
    for (const name of names) {
      const store = tx.objectStore(name);
      const request = store.getAll();
      request.onsuccess = () => {
        for (const item of request.result as { id: string; userId: string }[]) if (item.userId === "demo") store.delete(item.id);
        remaining -= 1;
        if (remaining === 0) {
          for (const account of demoAccounts) tx.objectStore("accounts").put(account);
          for (const event of demoActivity) tx.objectStore("activity").put(event);
          for (const item of demoTransactions) tx.objectStore("transactions").put(item);
          for (const snapshot of demoSnapshots) tx.objectStore("balanceSnapshots").put(snapshot);
          for (const goal of demoGoals) tx.objectStore("goals").put(goal);
          for (const budget of demoBudgets) tx.objectStore("budgets").put(budget);
        }
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Demo reset was aborted."));
  });
}

async function saveAccountWithAdjustment(account: Account, adjustment?: Transaction): Promise<void> {
  requireDemoUser(account.userId);
  if (adjustment && adjustment.userId !== account.userId) throw new Error("Account adjustment ownership does not match.");
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const stores = adjustment ? ["accounts", "transactions"] : ["accounts"];
    const tx = db.transaction(stores, "readwrite");
    tx.objectStore("accounts").put(account);
    if (adjustment) tx.objectStore("transactions").add(adjustment);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Account adjustment was aborted."));
  });
}

async function replaceDemoTransactions(upserts: Transaction[], deletes: string[]): Promise<void> {
  if (upserts.some((item) => item.userId !== "demo")) throw new Error("Demo transactions cannot be written for another user.");
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("transactions", "readwrite");
    const store = tx.objectStore("transactions");
    const request = store.getAll();
    request.onsuccess = () => {
      const demoIds = new Set((request.result as Transaction[]).filter((item) => item.userId === "demo").map((item) => item.id));
      for (const id of deletes) if (demoIds.has(id)) store.delete(id);
      for (const item of upserts) store.put(item);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Demo transaction update was aborted."));
  });
}

async function saveGoalContribution(goal: Goal, transaction: Transaction): Promise<void> {
  requireDemoUser(goal.userId);
  if (transaction.userId !== goal.userId || transaction.type !== "transfer") throw new Error("Goal contributions must be demo-account transfers.");
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["goals", "transactions"], "readwrite");
    tx.objectStore("goals").put(goal);
    tx.objectStore("transactions").add(transaction);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Goal contribution was aborted."));
  });
}

export const storage = {
  users: () => all<User>("users"),
  saveUser: (user: User) => write("users", user),
  accounts: async (userId: string) => (await all<Account>("accounts")).filter((a) => a.userId === userId),
  saveAccount: (account: Account) => write("accounts", account),
  deleteAccount,
  activity: async (userId: string) => (await all<ActivityEvent>("activity")).filter((event) => event.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  saveActivity: (event: ActivityEvent) => write("activity", event),
  transactions: async (userId: string) => (await all<Transaction>("transactions")).filter((item) => item.userId === userId),
  saveTransaction: (item: Transaction) => changeTransactions([item], []),
  addTransactions: async (items: Transaction[]) => {
    await changeTransactions(items, [], true);
  },
  clearDemoTransactions,
  resetDemoData,
  saveAccountWithAdjustment,
  replaceDemoTransactions,
  saveGoalContribution,
  restoreDemoBalances: async () => {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["accounts", "transactions"], "readwrite");
      const accountsStore = tx.objectStore("accounts");
      const accountsRequest = accountsStore.getAll();
      accountsRequest.onsuccess = () => {
        const existing = (accountsRequest.result as Account[]).filter((account) => account.userId === "demo");
        const byId = new Map(existing.map((account) => [account.id, account]));
        for (const original of demoAccounts) {
          const current = byId.get(original.id);
          const restored = current ? { ...current, balance: original.balance } as Account : original;
          accountsStore.put(restored);
          if (current && current.balance !== original.balance) {
            tx.objectStore("transactions").put({
              id: crypto.randomUUID(),
              userId: "demo",
              description: `Restored original balance: ${original.name}`,
              category: "Balance adjustment",
              type: "transfer",
              amount: Math.abs(original.balance - current.balance),
              date: localDate(),
              accountId: original.id,
              notes: `Balance restored from ${current.balance} to ${original.balance}.`,
            } satisfies Transaction);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error("Balance restoration was aborted."));
    });
  },
  deleteTransaction: (id: string) => changeTransactions([], [id]),
  deleteTransactions: (ids: string[]) => changeTransactions([], ids),
  goals: async (userId: string) => (await all<Goal>("goals")).filter((item) => item.userId === userId),
  saveGoal: (item: Goal) => write("goals", item),
  deleteGoal: (id: string) => write("goals", id, true),
  budgets: async (userId: string) => (await all<Budget>("budgets")).filter((item) => item.userId === userId),
  saveBudget: (item: Budget) => write("budgets", item),
  deleteBudget: (id: string) => write("budgets", id, true),
  snapshots: async (userId: string) => (await all<BalanceSnapshot>("balanceSnapshots")).filter((item) => item.userId === userId).sort((a, b) => a.date.localeCompare(b.date)),
  /** Records today's balances for every account, replacing any earlier recording from the same day. */
  recordSnapshot: (userId: string, accounts: Account[], date = localDate()) => write("balanceSnapshots", {
    id: `${userId}:${date}`, userId, date,
    accounts: accounts.map((account) => ({ accountId: account.id, name: account.name, type: account.type, balance: account.balance, includeInNetWorth: account.includeInNetWorth !== false })),
  } satisfies BalanceSnapshot),
  clearAll: async () => {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([...STORES], "readwrite");
      for (const name of STORES) tx.objectStore(name).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error("Data deletion was aborted."));
    });
  },
};

function localDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const money = z.number().finite();
const baseAccount = z.object({
  id: z.string().min(1), userId: z.string(), name: z.string().min(1), institution: z.string(),
  balance: money, createdAt: z.string(), notes: z.string().optional(), includeInNetWorth: z.boolean().optional(),
});
const accountSchema = z.discriminatedUnion("type", [
  baseAccount.extend({ type: z.literal("credit"), statementBalance: money.nonnegative(), minimumPayment: money.nonnegative().optional(), dueDate: z.string().optional(), availableCredit: money.nonnegative().optional(), color: z.string().optional(), creditLimit: money.nonnegative().optional(), paymentsTowardStatement: money.nonnegative().optional(), closingDate: z.string().optional() }),
  baseAccount.extend({ type: z.enum(["checking", "savings", "cash", "investment", "loan", "other"]) }),
]);
const transactionSchema = z.object({
  id: z.string().min(1), userId: z.string(), description: z.string().min(1), category: z.string(),
  type: z.enum(["income", "expense", "transfer", "payment"]), amount: money.nonnegative(),
  date: z.iso.date(), accountId: z.string().optional(), notes: z.string().optional(),
  recurring: z.boolean().optional(), status: z.enum(["pending", "posted"]).optional(),
});
const goalSchema = z.object({
  id: z.string().min(1), userId: z.string(), name: z.string().min(1), current: money.nonnegative(), target: money.positive(),
  description: z.string().optional(), targetDate: z.iso.date().optional(), category: z.string().optional(),
  monthlyTarget: money.nonnegative().optional(), paused: z.boolean().optional(),
});
const budgetSchema = z.object({ id: z.string().min(1), userId: z.string(), category: z.string().trim().min(1), monthlyLimit: money.positive(), createdAt: z.string() });
const backupSchema = z.object({ version: z.literal(1), accounts: z.array(accountSchema), transactions: z.array(transactionSchema), goals: z.array(goalSchema), budgets: z.array(budgetSchema).optional() });

export async function exportBackup(userId: string) {
  const [accounts, transactions, goals, budgets] = await Promise.all([storage.accounts(userId), storage.transactions(userId), storage.goals(userId), storage.budgets(userId)]);
  return { version: 1 as const, accounts, transactions, goals, budgets };
}

export async function replaceFinancialData(userId: string, input: unknown) {
  const backup = backupSchema.parse(input);
  const ids = new Set(backup.accounts.map((item) => item.id));
  const budgets = backup.budgets ?? [];
  if (ids.size !== backup.accounts.length || new Set(backup.transactions.map((item) => item.id)).size !== backup.transactions.length || new Set(backup.goals.map((item) => item.id)).size !== backup.goals.length || new Set(budgets.map((item) => item.id)).size !== budgets.length || backup.transactions.some((item) => item.accountId && !ids.has(item.accountId))) {
    throw new Error("Backup contains duplicate IDs or references a missing account.");
  }
  const accountIds = new Map(backup.accounts.map((item) => [item.id, crypto.randomUUID()]));
  const records = {
    accounts: backup.accounts.map((item) => ({ ...item, id: accountIds.get(item.id)!, userId })),
    transactions: backup.transactions.map((item) => ({ ...item, id: crypto.randomUUID(), userId, accountId: item.accountId ? accountIds.get(item.accountId) : undefined })),
    goals: backup.goals.map((item) => ({ ...item, id: crypto.randomUUID(), userId })),
    budgets: budgets.map((item) => ({ ...item, id: crypto.randomUUID(), userId })),
  };
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    // Balance history describes the records being replaced, so it is cleared with them.
    const tx = db.transaction(["accounts", "transactions", "goals", "budgets", "activity", "balanceSnapshots"], "readwrite");
    for (const name of ["accounts", "transactions", "goals", "budgets", "activity", "balanceSnapshots"] as const) {
      const store = tx.objectStore(name);
      const request = store.getAll();
      request.onsuccess = () => {
        for (const item of request.result as { id: string; userId: string }[]) if (item.userId === userId) store.delete(item.id);
        if (name === "accounts" || name === "transactions" || name === "goals" || name === "budgets") for (const item of records[name]) store.put(item);
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Data replacement was aborted."));
  });
}
