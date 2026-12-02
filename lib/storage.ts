import { Account, ActivityEvent, BalanceSnapshot, Budget, CategoryList, Goal, Transaction, User } from "./types";
import { accountBalanceAfterTransactions } from "./transaction-balance";
import { addCategoryName, DEFAULT_CATEGORIES, deleteCategoryName, renameCategoryName, uniqueCategoryNames } from "./categories";
import { z } from "zod";

// This adapter is the browser-only boundary to replace with a backend repository later.
const DB_NAME = "moneystream";
const STORES = ["users", "accounts", "activity", "transactions", "goals", "budgets", "balanceSnapshots", "categoryLists"] as const;
type Store = (typeof STORES)[number];
let opening: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 7);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        for (const name of STORES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
        const tx = request.transaction!;
        if (event.oldVersion < 6) {
          for (const name of STORES) {
            const cursor = tx.objectStore(name).openCursor();
            cursor.onsuccess = () => {
              const record = cursor.result;
              if (!record) return;
              const value = record.value as { id?: string; userId?: string };
              if ((name === "users" && value.id === "demo") || value.userId === "demo") record.delete();
              record.continue();
            };
          }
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
    const tx = db.transaction(["accounts", "transactions", "categoryLists"], "readwrite");
    const accounts = tx.objectStore("accounts");
    const transactions = tx.objectStore("transactions");
    const categoryLists = tx.objectStore("categoryLists");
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

      const persistCategories = () => {
        const byUser = new Map<string, string[]>();
        for (const item of upserts) {
          const names = byUser.get(item.userId) ?? [];
          names.push(item.category);
          byUser.set(item.userId, names);
        }
        if (!byUser.size) {
          applyRecords();
          return;
        }

        let pendingLists = byUser.size;
        for (const [userId, newNames] of byUser) {
          const request = categoryLists.get(userId);
          request.onsuccess = () => {
            if (failure) return;
            const existing = request.result as CategoryList | undefined;
            categoryLists.put({
              id: userId,
              userId,
              names: uniqueCategoryNames([...(existing?.names ?? DEFAULT_CATEGORIES), ...newNames]),
            } satisfies CategoryList);
            pendingLists -= 1;
            if (!pendingLists) applyRecords();
          };
          request.onerror = () => abort(request.error ?? new Error("Could not read the category list."));
        }
      };

      if (!pendingAccounts) {
        persistCategories();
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
          if (pendingAccounts === 0) persistCategories();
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
  deleteTransaction: (id: string) => changeTransactions([], [id]),
  deleteTransactions: (ids: string[]) => changeTransactions([], ids),
  goals: async (userId: string) => (await all<Goal>("goals")).filter((item) => item.userId === userId),
  saveGoal: (item: Goal) => write("goals", item),
  deleteGoal: (id: string) => write("goals", id, true),
  budgets: async (userId: string) => (await all<Budget>("budgets")).filter((item) => item.userId === userId),
  saveBudget: async (item: Budget) => {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["budgets", "categoryLists"], "readwrite");
      const lists = tx.objectStore("categoryLists");
      const request = lists.get(item.userId);
      request.onsuccess = () => {
        const existing = request.result as CategoryList | undefined;
        lists.put({
          id: item.userId,
          userId: item.userId,
          names: uniqueCategoryNames([...(existing?.names ?? DEFAULT_CATEGORIES), item.category]),
        } satisfies CategoryList);
        tx.objectStore("budgets").put(item);
      };
      request.onerror = () => tx.abort();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not save the budget category."));
      tx.onabort = () => reject(tx.error ?? request.error ?? new Error("Could not save the budget category."));
    });
  },
  deleteBudget: (id: string) => write("budgets", id, true),
  categories: async (userId: string, existingNames: string[] = []) => {
    const db = await openDatabase();
    return new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction("categoryLists", "readwrite");
      const store = tx.objectStore("categoryLists");
      const request = store.get(userId);
      let names: string[] = [];
      request.onsuccess = () => {
        const existing = request.result as CategoryList | undefined;
        names = existing
          ? uniqueCategoryNames(existing.names)
          : uniqueCategoryNames([...DEFAULT_CATEGORIES, ...existingNames]);
        if (!existing) store.put({ id: userId, userId, names } satisfies CategoryList);
      };
      request.onerror = () => tx.abort();
      tx.oncomplete = () => resolve(names);
      tx.onerror = () => reject(tx.error ?? new Error("Could not load categories."));
      tx.onabort = () => reject(tx.error ?? request.error ?? new Error("Could not load categories."));
    });
  },
  addCategory: async (userId: string, name: string) => {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("categoryLists", "readwrite");
      const store = tx.objectStore("categoryLists");
      const request = store.get(userId);
      let failure: Error | undefined;
      request.onsuccess = () => {
        const existing = request.result as CategoryList | undefined;
        try {
          const names = addCategoryName(existing?.names ?? DEFAULT_CATEGORIES, name);
          store.put({ id: userId, userId, names } satisfies CategoryList);
        } catch (error) {
          failure = error instanceof Error ? error : new Error("Could not add the category.");
          tx.abort();
        }
      };
      request.onerror = () => { failure = request.error ?? new Error("Could not read the category list."); tx.abort(); };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(failure ?? tx.error ?? new Error("Could not add the category."));
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("Could not add the category."));
    });
  },
  renameCategory: async (userId: string, oldName: string, newName: string) => {
    const normalized = newName.trim();
    if (!normalized) throw new Error("Enter a category name.");
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["categoryLists", "transactions", "budgets"], "readwrite");
      const lists = tx.objectStore("categoryLists");
      const listRequest = lists.get(userId);
      const transactionRequest = tx.objectStore("transactions").getAll();
      const budgetRequest = tx.objectStore("budgets").getAll();
      let remaining = 3;
      let failure: Error | undefined;
      let done = false;
      const abort = (error: Error) => {
        failure = error;
        tx.abort();
      };
      const apply = () => {
        if (--remaining || done) return;
        const list = listRequest.result as CategoryList | undefined;
        let names: string[];
        try {
          names = renameCategoryName(list?.names ?? DEFAULT_CATEGORIES, oldName, normalized);
        } catch (error) {
          return abort(error instanceof Error ? error : new Error("Could not rename the category."));
        }
        lists.put({ id: userId, userId, names } satisfies CategoryList);
        for (const item of transactionRequest.result as Transaction[]) {
          if (item.userId === userId && item.category.toLocaleLowerCase() === oldName.toLocaleLowerCase()) {
            tx.objectStore("transactions").put({ ...item, category: normalized });
          }
        }
        for (const item of budgetRequest.result as Budget[]) {
          if (item.userId === userId && item.category.toLocaleLowerCase() === oldName.toLocaleLowerCase()) {
            tx.objectStore("budgets").put({ ...item, category: normalized });
          }
        }
        done = true;
      };
      listRequest.onsuccess = apply;
      transactionRequest.onsuccess = apply;
      budgetRequest.onsuccess = apply;
      listRequest.onerror = () => abort(listRequest.error ?? new Error("Could not read the category list."));
      transactionRequest.onerror = () => abort(transactionRequest.error ?? new Error("Could not read transactions."));
      budgetRequest.onerror = () => abort(budgetRequest.error ?? new Error("Could not read budgets."));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(failure ?? tx.error ?? new Error("Could not rename the category."));
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("Could not rename the category."));
    });
  },
  deleteCategory: async (userId: string, name: string) => {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["categoryLists", "transactions", "budgets"], "readwrite");
      const lists = tx.objectStore("categoryLists");
      const listRequest = lists.get(userId);
      const transactionRequest = tx.objectStore("transactions").getAll();
      const budgetRequest = tx.objectStore("budgets").getAll();
      let remaining = 3;
      let failure: Error | undefined;
      let done = false;
      const abort = (error: Error) => {
        failure = error;
        tx.abort();
      };
      const apply = () => {
        if (--remaining || done) return;
        const matches = (item: { userId: string; category: string }) => item.userId === userId && item.category.toLocaleLowerCase() === name.toLocaleLowerCase();
        if ((transactionRequest.result as Transaction[]).some(matches) || (budgetRequest.result as Budget[]).some(matches)) {
          return abort(new Error("This category is used by a transaction or budget. Rename it instead."));
        }
        const list = listRequest.result as CategoryList | undefined;
        let names: string[];
        try {
          names = deleteCategoryName(list?.names ?? DEFAULT_CATEGORIES, name);
        } catch (error) {
          return abort(error instanceof Error ? error : new Error("Could not delete the category."));
        }
        lists.put({ id: userId, userId, names } satisfies CategoryList);
        done = true;
      };
      listRequest.onsuccess = apply;
      transactionRequest.onsuccess = apply;
      budgetRequest.onsuccess = apply;
      listRequest.onerror = () => abort(listRequest.error ?? new Error("Could not read the category list."));
      transactionRequest.onerror = () => abort(transactionRequest.error ?? new Error("Could not read transactions."));
      budgetRequest.onerror = () => abort(budgetRequest.error ?? new Error("Could not read budgets."));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(failure ?? tx.error ?? new Error("Could not delete the category."));
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("Could not delete the category."));
    });
  },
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
const backupSchema = z.object({ version: z.literal(1), accounts: z.array(accountSchema), transactions: z.array(transactionSchema), goals: z.array(goalSchema), budgets: z.array(budgetSchema).optional(), categoryNames: z.array(z.string().trim().min(1)).optional() });

export async function exportBackup(userId: string) {
  const [accounts, transactions, goals, budgets, categoryNames] = await Promise.all([storage.accounts(userId), storage.transactions(userId), storage.goals(userId), storage.budgets(userId), storage.categories(userId)]);
  return { version: 1 as const, accounts, transactions, goals, budgets, categoryNames };
}

export async function replaceFinancialData(userId: string, input: unknown) {
  const backup = backupSchema.parse(input);
  const ids = new Set(backup.accounts.map((item) => item.id));
  const budgets = backup.budgets ?? [];
  const categoryNames = uniqueCategoryNames([
    ...(backup.categoryNames ?? DEFAULT_CATEGORIES),
    ...backup.transactions.map((item) => item.category),
    ...budgets.map((item) => item.category),
  ]);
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
    const tx = db.transaction(["accounts", "transactions", "goals", "budgets", "activity", "balanceSnapshots", "categoryLists"], "readwrite");
    for (const name of ["accounts", "transactions", "goals", "budgets", "activity", "balanceSnapshots", "categoryLists"] as const) {
      const store = tx.objectStore(name);
      const request = store.getAll();
      request.onsuccess = () => {
        for (const item of request.result as { id: string; userId: string }[]) if (item.userId === userId) store.delete(item.id);
        if (name === "accounts" || name === "transactions" || name === "goals" || name === "budgets") for (const item of records[name]) store.put(item);
        if (name === "categoryLists") store.put({ id: userId, userId, names: categoryNames } satisfies CategoryList);
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Data replacement was aborted."));
  });
}
