"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Download, Plus, RotateCcw, Target, Upload } from "lucide-react";
import { budgetOverview, budgetProgress } from "@/lib/budget";
import { currency, netPosition } from "@/lib/finance";
import {
  demoExpenseCategories,
  demoIncomeCategories,
  generateDemoTransactions,
  generateHistoricalTransactions,
  generateRecurringTransactions,
  planCategoryAdjustment,
  simulateDemoScenario,
  type DemoScenarioMonth,
} from "@/lib/demo-control";
import { exportBackup, replaceFinancialData, storage } from "@/lib/storage";
import { Account, Budget, Goal, Transaction } from "@/lib/types";
import type { BalanceSnapshot } from "@/lib/types";

type Props = {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  snapshots: BalanceSnapshot[];
  onRefresh: () => Promise<void>;
  onAddAccount: () => void;
  onEditAccount: (account: Account) => void;
  onDeleteAccount: (account: Account) => void;
  onAddBudget: () => void;
  onEditBudget: (budget: Budget) => void;
  onDeleteBudget: (budget: Budget) => void;
  onAddGoal: () => void;
  onEditGoal: (goal: Goal) => void;
  onDeleteGoal: (goal: Goal) => void;
};

type Adjustment = {
  mode: "increase" | "decrease" | "set";
  scope: "current" | "future" | "history";
  type: "income" | "expense";
  category: string;
  amount: string;
};

type Generator = {
  count: string;
  type: Transaction["type"];
  category: string;
  description: string;
  amountMode: "range" | "fixed";
  minimum: string;
  maximum: string;
  startDate: string;
  endDate: string;
  accountId: string;
  status: "posted" | "pending";
};

type Recurring = {
  description: string;
  category: string;
  type: Transaction["type"];
  amount: string;
  startDate: string;
  endDate: string;
  frequency: "daily" | "weekly" | "monthly";
  accountId: string;
};

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function shiftedDate(value: string, months: number) {
  const [year, month, day] = value.split("-").map(Number);
  const first = new Date(year, month - 1 + months, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(day, lastDay));
  return localDate(first);
}

function monthStart(value: string) {
  return `${value.slice(0, 7)}-01`;
}

function monthEnd(value: string) {
  const [year, month] = value.split("-").map(Number);
  return localDate(new Date(year, month, 0));
}

function metricValue(value: number, style: "currency" | "number" | "percent" = "currency") {
  if (style === "currency") return currency.format(value);
  if (style === "percent") return `${value.toFixed(1)}%`;
  return new Intl.NumberFormat("en-US").format(value);
}

function ControlSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="settings-group demo-control-section"><div className="demo-control-section-heading"><div><h3>{title}</h3><p className="finance-muted">{description}</p></div></div>{children}</section>;
}

export function DemoDataControlCenter({
  accounts,
  transactions,
  budgets,
  goals,
  snapshots,
  onRefresh,
  onAddAccount,
  onEditAccount,
  onDeleteAccount,
  onAddBudget,
  onEditBudget,
  onDeleteBudget,
  onAddGoal,
  onEditGoal,
  onDeleteGoal,
}: Props) {
  const [simulationDate, setSimulationDate] = useState(localDate());
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [adjustment, setAdjustment] = useState<Adjustment>({ mode: "increase", scope: "current", type: "expense", category: "Groceries", amount: "50" });
  const [adjustmentPreview, setAdjustmentPreview] = useState<ReturnType<typeof planCategoryAdjustment>>();
  const [adjustmentPreviewKey, setAdjustmentPreviewKey] = useState("");
  const [generator, setGenerator] = useState<Generator>({
    count: "12", type: "expense", category: "Groceries", description: "Demo purchase", amountMode: "range",
    minimum: "12", maximum: "120", startDate: shiftedDate(localDate(), -1), endDate: localDate(),
    accountId: "", status: "posted",
  });
  const [generatedPreview, setGeneratedPreview] = useState<Transaction[]>([]);
  const [recurring, setRecurring] = useState<Recurring>({
    description: "Monthly salary", category: "Salary", type: "income", amount: "5800",
    startDate: shiftedDate(localDate(), -6), endDate: localDate(), frequency: "monthly", accountId: "",
  });
  const [recurringPreview, setRecurringPreview] = useState<Transaction[]>([]);
  const [historyStart, setHistoryStart] = useState(shiftedDate(localDate(), -6));
  const [historyEnd, setHistoryEnd] = useState(localDate());
  const [historyPreview, setHistoryPreview] = useState<Transaction[]>([]);
  const [goalAmounts, setGoalAmounts] = useState<Record<string, string>>({});
  const [goalActions, setGoalActions] = useState<Record<string, "add" | "remove">>({});
  const [scenarioOptions, setScenarioOptions] = useState({
    incomeChange: "10", expenseChange: "0", monthlySavings: "500", monthlyInvestments: "150", months: "6",
  });
  const [scenarioRun, setScenarioRun] = useState<{ id: string; results: DemoScenarioMonth[]; savings: number; investments: number }>();

  const earliest = [...transactions.map((item) => item.date), ...snapshots.map((snapshot) => snapshot.date)].reduce<string | undefined>((value, date) => !value || date < value ? date : value, undefined);
  const latest = transactions.reduce<string | undefined>((value, item) => !value || item.date > value ? item.date : value, undefined);
  const selectedMonth = simulationDate.slice(0, 7);
  const monthTransactions = transactions.filter((item) => item.date.slice(0, 7) === selectedMonth);
  const monthlyIncome = monthTransactions.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0);
  const monthlyExpenses = monthTransactions.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0);
  const includedAccounts = accounts.filter((account) => account.includeInNetWorth !== false);
  const assets = includedAccounts.filter((account) => account.type !== "credit" && account.type !== "loan").reduce((sum, account) => sum + account.balance, 0);
  const liabilities = includedAccounts.filter((account) => account.type === "credit" || account.type === "loan").reduce((sum, account) => sum + account.balance, 0);
  const currentNetWorth = netPosition(accounts);
  const budgetItems = budgetProgress(budgets, transactions, selectedMonth);
  const budgetTotals = budgetOverview(budgetItems);
  const estimatedMonthly = useMemo(() => {
    const months = Array.from({ length: 3 }, (_, index) => shiftedDate(`${selectedMonth}-01`, -index).slice(0, 7));
    const flows = months.map((month) => {
      const current = transactions.filter((item) => item.date.slice(0, 7) === month);
      return {
        income: current.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0),
        expenses: current.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0),
      };
    });
    return {
      income: flows.reduce((sum, item) => sum + item.income, 0) / flows.length,
      expenses: flows.reduce((sum, item) => sum + item.expenses, 0) / flows.length,
    };
  }, [selectedMonth, transactions]);
  const scenarioResults = scenarioRun?.results;
  const latestScenario = scenarioResults?.at(-1);
  const historyPreviewRange = historyPreview.reduce<{ start: string; end: string } | undefined>((range, item) => ({
    start: !range || item.date < range.start ? item.date : range.start,
    end: !range || item.date > range.end ? item.date : range.end,
  }), undefined);
  const accountForHistory = accounts.find((account) => account.type === "checking")?.id ?? accounts[0]?.id;
  const existingIds = useMemo(() => new Set(transactions.map((item) => item.id)), [transactions]);

  async function finishOperation(success: string, operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await operation();
      await onRefresh();
      setNotice(success);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The demo data operation could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  function adjustmentRange() {
    if (adjustment.scope === "current") return { start: monthStart(simulationDate), end: simulationDate };
    if (adjustment.scope === "future") {
      const start = monthStart(shiftedDate(simulationDate, 1));
      const end = monthEnd(shiftedDate(simulationDate, 3));
      return { start, end };
    }
    return { start: earliest ?? shiftedDate(simulationDate, -6), end: simulationDate };
  }

  function previewAdjustment() {
    setError("");
    const amount = Number(adjustment.amount);
    if (!adjustment.category.trim() || !Number.isFinite(amount) || amount < 0) {
      setError("Enter a category and a valid non-negative amount.");
      return;
    }
    const range = adjustmentRange();
    const key = JSON.stringify([adjustment, simulationDate, transactions]);
    const plan = planCategoryAdjustment({
      transactions, userId: "demo", idPrefix: `demo-adjustment-${crypto.randomUUID()}`,
      accountId: accountForHistory, category: adjustment.category, type: adjustment.type,
      mode: adjustment.mode, amount, startDate: range.start, endDate: range.end,
    });
    setAdjustmentPreview(plan);
    setAdjustmentPreviewKey(key);
  }

  async function applyAdjustment() {
    if (!adjustmentPreview) return;
    const key = JSON.stringify([adjustment, simulationDate, transactions]);
    if (key !== adjustmentPreviewKey) {
      setError("The demo records changed since this preview. Preview the adjustment again before applying it.");
      return;
    }
    if (!adjustmentPreview.upserts.length && !adjustmentPreview.deletes.length) {
      setError("No matching transactions need this adjustment.");
      return;
    }
    const verb = adjustmentPreview.totalChange >= 0 ? "add" : "remove";
    if (!window.confirm(`Apply this adjustment to demo ${adjustment.type} transactions? It will ${verb} ${currency.format(Math.abs(adjustmentPreview.totalChange))} across the selected date range.`)) return;
    await finishOperation("Demo category adjustments were applied.", async () => {
      await storage.replaceDemoTransactions(adjustmentPreview.upserts, adjustmentPreview.deletes);
      setAdjustmentPreview(undefined);
    });
  }

  function previewGeneratedTransactions() {
    setError("");
    const count = Number(generator.count);
    const minimum = Number(generator.amountMode === "fixed" ? generator.minimum : generator.minimum);
    const maximum = Number(generator.amountMode === "fixed" ? generator.minimum : generator.maximum);
    if (!Number.isInteger(count) || count < 1 || count > 500 || !generator.description.trim() || !generator.category.trim()
      || !Number.isFinite(minimum) || minimum < 0 || !Number.isFinite(maximum) || maximum < minimum
      || generator.startDate > generator.endDate) {
      setError("Choose 1–500 transactions, valid amounts, and a valid date range.");
      return;
    }
    setGeneratedPreview(generateDemoTransactions({
      userId: "demo", idPrefix: `demo-generated-${crypto.randomUUID()}`, count,
      type: generator.type, category: generator.category, description: generator.description,
      minimum, maximum, startDate: generator.startDate, endDate: generator.endDate,
      accountId: generator.accountId || undefined, status: generator.status,
    }));
  }

  async function saveGeneratedTransactions() {
    const newItems = generatedPreview.filter((item) => !existingIds.has(item.id));
    if (!newItems.length) {
      setError("This preview contains no new transactions.");
      return;
    }
    await finishOperation(`${newItems.length} generated transactions were saved.`, async () => {
      await storage.addTransactions(newItems);
      setGeneratedPreview([]);
    });
  }

  function previewRecurring() {
    setError("");
    const amount = Number(recurring.amount);
    if (!recurring.description.trim() || !recurring.category.trim() || !Number.isFinite(amount) || amount <= 0 || recurring.startDate > recurring.endDate) {
      setError("Enter a description, category, positive amount, and valid recurring date range.");
      return;
    }
    const seriesId = [recurring.description.trim(), recurring.category.trim(), recurring.type, amount, recurring.frequency, recurring.accountId].join("|");
    const generated = generateRecurringTransactions({
      userId: "demo", seriesId, description: recurring.description, category: recurring.category,
      type: recurring.type, amount, startDate: recurring.startDate, endDate: recurring.endDate,
      frequency: recurring.frequency, accountId: recurring.accountId || undefined,
    });
    setRecurringPreview(generated.filter((item) => !existingIds.has(item.id)));
  }

  async function saveRecurring() {
    if (!recurringPreview.length) {
      setError("All occurrences in this recurring series already exist.");
      return;
    }
    await finishOperation(`${recurringPreview.length} recurring transactions were saved.`, async () => {
      await storage.addTransactions(recurringPreview);
      setRecurringPreview([]);
    });
  }

  function previewHistory(start = historyStart, end = historyEnd) {
    setError("");
    if (!start || !end || start > end) {
      setError("Choose a valid historical date range.");
      return;
    }
    const generated = generateHistoricalTransactions("demo", start, end, accountForHistory);
    setHistoryPreview(generated.filter((item) => !existingIds.has(item.id)));
  }

  async function saveHistory() {
    if (!historyPreview.length) {
      setError("The selected historical period already exists or contains no generated activity.");
      return;
    }
    if (!window.confirm(`Add ${historyPreview.length} generated transactions from ${historyStart} through ${historyEnd}?`)) return;
    await finishOperation(`${historyPreview.length} historical demo transactions were added.`, async () => {
      await storage.addTransactions(historyPreview);
      setHistoryPreview([]);
    });
  }

  async function contributeToGoal(goal: Goal) {
    const amount = Number(goalAmounts[goal.id] ?? "");
    const action = goalActions[goal.id] ?? "add";
    if (!Number.isFinite(amount) || amount <= 0 || (action === "remove" && amount > goal.current)) {
      setError(action === "remove" ? "Enter a positive amount no greater than the goal’s current progress." : "Enter a positive contribution amount.");
      return;
    }
    const delta = action === "add" ? amount : -amount;
    const transaction: Transaction = {
      id: crypto.randomUUID(), userId: "demo",
      description: `${action === "add" ? "Contribution" : "Contribution removal"} · ${goal.name}`,
      category: action === "add" ? "Savings contribution" : "Savings contribution reversal",
      type: "transfer", amount, date: simulationDate, accountId: accounts.find((account) => account.type === "savings")?.id,
      notes: `Goal ${action === "add" ? "contribution" : "contribution removal"} for ${goal.name}.`,
    };
    await finishOperation(`Goal progress updated for ${goal.name}.`, async () => {
      await storage.saveGoalContribution({ ...goal, current: Math.round((goal.current + delta) * 100) / 100 }, transaction);
      setGoalAmounts((current) => ({ ...current, [goal.id]: "" }));
    });
  }

  function runScenario() {
    setError("");
    const months = Number(scenarioOptions.months);
    const values = [scenarioOptions.incomeChange, scenarioOptions.expenseChange, scenarioOptions.monthlySavings, scenarioOptions.monthlyInvestments].map(Number);
    if (!Number.isInteger(months) || months < 1 || months > 24 || values.some((value) => !Number.isFinite(value))
      || Number(scenarioOptions.incomeChange) < -100 || Number(scenarioOptions.expenseChange) < -100
      || Number(scenarioOptions.monthlySavings) < 0 || Number(scenarioOptions.monthlyInvestments) < 0) {
      setError("Choose a 1–24 month duration and valid scenario values.");
      return;
    }
    const getTotal = (types: Account["type"][]) => includedAccounts.filter((account) => types.includes(account.type)).reduce((sum, account) => sum + account.balance, 0);
    const results = simulateDemoScenario({
      monthlyIncome: estimatedMonthly.income,
      monthlyExpenses: estimatedMonthly.expenses,
      startingCash: getTotal(["checking", "cash", "other"]),
      startingSavings: getTotal(["savings"]),
      startingInvestments: getTotal(["investment"]),
      startingLiabilities: getTotal(["credit", "loan"]),
      incomeChange: Number(scenarioOptions.incomeChange),
      expenseChange: Number(scenarioOptions.expenseChange),
      monthlySavings: Number(scenarioOptions.monthlySavings),
      monthlyInvestments: Number(scenarioOptions.monthlyInvestments),
      months,
      startDate: shiftedDate(simulationDate, 1),
    });
    setScenarioRun({
      id: crypto.randomUUID(), results,
      savings: Number(scenarioOptions.monthlySavings),
      investments: Number(scenarioOptions.monthlyInvestments),
    });
  }

  async function applyScenario() {
    if (!scenarioRun) return;
    if (!window.confirm(`Apply this ${scenarioRun.results.length}-month projection to the demo transaction history? This will add posted income, expense, and contribution records; it will not change non-demo data.`)) return;
    const rows = scenarioRun.results.flatMap((item) => {
      const values: Transaction[] = [
        { id: `${scenarioRun.id}-${item.date}-income`, userId: "demo", description: "Scenario income", category: "Salary", type: "income", amount: item.income, date: item.date, status: "posted" },
        { id: `${scenarioRun.id}-${item.date}-expenses`, userId: "demo", description: "Scenario expenses", category: "Miscellaneous", type: "expense", amount: item.expenses, date: item.date, status: "posted" },
      ];
      if (scenarioRun.savings > 0) values.push({ id: `${scenarioRun.id}-${item.date}-savings`, userId: "demo", description: "Scenario savings contribution", category: "Savings contribution", type: "transfer", amount: scenarioRun.savings, date: item.date, accountId: accounts.find((account) => account.type === "savings")?.id });
      if (scenarioRun.investments > 0) values.push({ id: `${scenarioRun.id}-${item.date}-investments`, userId: "demo", description: "Scenario investment contribution", category: "Investment contribution", type: "transfer", amount: scenarioRun.investments, date: item.date, accountId: accounts.find((account) => account.type === "investment")?.id });
      return values;
    });
    await finishOperation("Scenario results were explicitly applied to demo transactions.", async () => {
      await storage.addTransactions(rows);
      setScenarioRun(undefined);
    });
  }

  async function downloadDemoData() {
    await finishOperation("Demo data export is ready.", async () => {
      const backup = await exportBackup("demo");
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "moneystream-demo-data.json";
      anchor.click();
      URL.revokeObjectURL(url);
    });
  }

  async function importDemoData(file?: File) {
    if (!file) return;
    if (!window.confirm("Importing this backup replaces demo accounts, transactions, goals, and budgets only. Other local profiles will not be changed. Continue?")) return;
    await finishOperation("Demo data was imported and validated.", async () => {
      await replaceFinancialData("demo", JSON.parse(await file.text()));
    });
  }

  async function resetDemo() {
    if (!window.confirm("Restore the original demo accounts, goals, budgets, and May–November 2026 activity? All current demo records will be replaced. Other profiles are untouched.")) return;
    await finishOperation("The original demo dataset was restored.", async () => {
      await storage.resetDemoData();
      setGeneratedPreview([]);
      setRecurringPreview([]);
      setHistoryPreview([]);
      setScenarioRun(undefined);
    });
  }

  async function clearTransactions() {
    if (!window.confirm("Delete all demo transactions and demo balance history? Demo accounts, budgets, and goals will remain. Other profiles are untouched.")) return;
    await finishOperation("Demo transactions and balance history were cleared.", () => storage.clearDemoTransactions());
  }

  async function restoreBalances() {
    if (!window.confirm("Restore the original balances for the seeded demo accounts? A balance-adjustment transaction will be recorded for each changed account. Other profiles are untouched.")) return;
    await finishOperation("Original demo account balances were restored.", () => storage.restoreDemoBalances());
  }

  const scenarioMax = Math.max(1, ...(scenarioResults ?? []).map((item) => Math.max(item.income, item.expenses)));

  return <section className="demo-control-center" aria-labelledby="demo-control-title">
    <header className="demo-control-header">
      <div><span className="demo-control-kicker">DEVELOPMENT WORKSPACE</span><h2 id="demo-control-title">Demo Data Control Center</h2><p>Adjust, generate, and simulate activity without touching other local profiles.</p></div>
      <span className="demo-account-badge"><i aria-hidden="true" /> DEMO ACCOUNT</span>
    </header>
    <div className="demo-control-overview">
      <div className="demo-control-overview-head">
        <div><h3>Demo environment</h3><p>Actual values from the current demo records.</p></div>
        <label className="demo-simulation-date"><span>Simulation date</span><input className="input" type="date" value={simulationDate} onChange={(event) => setSimulationDate(event.target.value)} /></label>
      </div>
      <div className="demo-overview-grid">
        <div><span>Total assets</span><strong>{currency.format(assets)}</strong></div>
        <div><span>Total liabilities</span><strong>{currency.format(liabilities)}</strong></div>
        <div className="featured"><span>Net worth</span><strong>{currency.format(currentNetWorth)}</strong></div>
        <div><span>Monthly income</span><strong>{currency.format(monthlyIncome)}</strong></div>
        <div><span>Monthly expenses</span><strong>{currency.format(monthlyExpenses)}</strong></div>
        <div><span>Net cash flow</span><strong className={monthlyIncome >= monthlyExpenses ? "positive" : "negative"}>{currency.format(monthlyIncome - monthlyExpenses)}</strong></div>
        <div><span>Total transactions</span><strong>{metricValue(transactions.length, "number")}</strong></div>
        <div><span>Current data period</span><strong>{earliest ?? "No history"} – {latest ?? simulationDate}</strong></div>
        <div><span>Historical data start</span><strong>{earliest ?? "Not available"}</strong></div>
      </div>
      <p className="demo-control-note">Monthly totals use income and expense transactions dated in {new Date(`${selectedMonth}-01T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}. Transfers and card payments are excluded from cash flow.</p>
    </div>

    <div className="demo-control-grid">
      <ControlSection title="Quick financial adjustments" description="Increase, reduce, or set a category total using demo transaction records.">
        <div className="demo-form-grid">
          <label>Metric<select className="input" value={adjustment.type} onChange={(event) => { setAdjustment({ ...adjustment, type: event.target.value as Adjustment["type"] }); setAdjustmentPreview(undefined); }}><option value="income">Income</option><option value="expense">Expense</option></select></label>
          <label>Category<input className="input" list={`demo-${adjustment.type}-categories`} value={adjustment.category} onChange={(event) => { setAdjustment({ ...adjustment, category: event.target.value }); setAdjustmentPreview(undefined); }} /><datalist id="demo-expense-categories">{demoExpenseCategories.map((category) => <option value={category} key={category} />)}</datalist><datalist id="demo-income-categories">{demoIncomeCategories.map((category) => <option value={category} key={category} />)}</datalist></label>
          <label>Action<select className="input" value={adjustment.mode} onChange={(event) => { setAdjustment({ ...adjustment, mode: event.target.value as Adjustment["mode"] }); setAdjustmentPreview(undefined); }}><option value="increase">Increase by</option><option value="decrease">Decrease by</option><option value="set">Set monthly total to</option></select></label>
          <label>Amount per month<input className="input" type="number" min="0" step="0.01" value={adjustment.amount} onChange={(event) => { setAdjustment({ ...adjustment, amount: event.target.value }); setAdjustmentPreview(undefined); }} /></label>
          <label className="full">Apply to<select className="input" value={adjustment.scope} onChange={(event) => { setAdjustment({ ...adjustment, scope: event.target.value as Adjustment["scope"] }); setAdjustmentPreview(undefined); }}><option value="current">Current month to simulation date</option><option value="future">Next three simulated months</option><option value="history">Entire available history</option></select></label>
        </div>
        <div className="demo-control-actions"><button className="button secondary small" onClick={previewAdjustment}>Preview adjustment</button>{adjustmentPreview && <button className="button primary small" disabled={busy} onClick={() => void applyAdjustment()}>Apply preview</button>}</div>
        {adjustmentPreview && <p className="demo-control-preview" role="status">{adjustmentPreview.upserts.length} transaction updates and {adjustmentPreview.deletes.length} removals · {adjustmentPreview.totalChange >= 0 ? "+" : "-"}{currency.format(Math.abs(adjustmentPreview.totalChange))} total change.</p>}
      </ControlSection>

      <ControlSection title="Transaction generator" description="Preview a batch before saving it to demo transaction history.">
        <div className="demo-form-grid">
          <label>Number of transactions<input className="input" type="number" min="1" max="500" value={generator.count} onChange={(event) => setGenerator({ ...generator, count: event.target.value })} /></label>
          <label>Type<select className="input" value={generator.type} onChange={(event) => setGenerator({ ...generator, type: event.target.value as Transaction["type"] })}><option value="income">Income</option><option value="expense">Expense</option><option value="transfer">Transfer</option><option value="payment">Credit card payment</option></select></label>
          <label>Category<input className="input" value={generator.category} onChange={(event) => setGenerator({ ...generator, category: event.target.value })} /></label>
          <label>Merchant or description<input className="input" value={generator.description} onChange={(event) => setGenerator({ ...generator, description: event.target.value })} /></label>
          <label>Amount mode<select className="input" value={generator.amountMode} onChange={(event) => setGenerator({ ...generator, amountMode: event.target.value as Generator["amountMode"] })}><option value="range">Random range</option><option value="fixed">Fixed amount</option></select></label>
          <label>{generator.amountMode === "fixed" ? "Fixed amount" : "Minimum amount"}<input className="input" type="number" min="0" step="0.01" value={generator.minimum} onChange={(event) => setGenerator({ ...generator, minimum: event.target.value })} /></label>
          {generator.amountMode === "range" && <label>Maximum amount<input className="input" type="number" min="0" step="0.01" value={generator.maximum} onChange={(event) => setGenerator({ ...generator, maximum: event.target.value })} /></label>}
          <label>Start date<input className="input" type="date" value={generator.startDate} onChange={(event) => setGenerator({ ...generator, startDate: event.target.value })} /></label>
          <label>End date<input className="input" type="date" value={generator.endDate} onChange={(event) => setGenerator({ ...generator, endDate: event.target.value })} /></label>
          <label>Account<select className="input" value={generator.accountId} onChange={(event) => setGenerator({ ...generator, accountId: event.target.value })}><option value="">No account</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
          <label>Status<select className="input" value={generator.status} onChange={(event) => setGenerator({ ...generator, status: event.target.value as Generator["status"] })}><option value="posted">Posted</option><option value="pending">Pending</option></select></label>
        </div>
        <div className="demo-control-actions"><button className="button secondary small" onClick={previewGeneratedTransactions}>Generate preview</button>{generatedPreview.length > 0 && <button className="button primary small" disabled={busy} onClick={() => void saveGeneratedTransactions()}>Confirm and save</button>}</div>
        {generatedPreview.length > 0 && <div className="demo-control-preview" role="status"><strong>{generatedPreview.length} transactions</strong><span>Income {currency.format(generatedPreview.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0))}</span><span>Expenses {currency.format(generatedPreview.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0))}</span><span>Cash-flow impact {currency.format(generatedPreview.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0) - generatedPreview.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0))}</span><span>Account: {accounts.find((account) => account.id === generator.accountId)?.name ?? "None"}</span><small>Account balances remain manual, matching MoneyStream’s existing transaction model. Use recorded account adjustments below to change a balance.</small></div>}
      </ControlSection>

      <ControlSection title="Recurring transaction simulator" description="Generate dated recurring activity. Repeating the same series skips existing occurrence IDs.">
        <div className="demo-form-grid">
          <label>Description<input className="input" value={recurring.description} onChange={(event) => setRecurring({ ...recurring, description: event.target.value })} /></label>
          <label>Category<input className="input" value={recurring.category} onChange={(event) => setRecurring({ ...recurring, category: event.target.value })} /></label>
          <label>Type<select className="input" value={recurring.type} onChange={(event) => setRecurring({ ...recurring, type: event.target.value as Transaction["type"] })}><option value="income">Income</option><option value="expense">Expense</option><option value="transfer">Transfer</option><option value="payment">Credit card payment</option></select></label>
          <label>Amount<input className="input" type="number" min="0.01" step="0.01" value={recurring.amount} onChange={(event) => setRecurring({ ...recurring, amount: event.target.value })} /></label>
          <label>Frequency<select className="input" value={recurring.frequency} onChange={(event) => setRecurring({ ...recurring, frequency: event.target.value as Recurring["frequency"] })}><option value="monthly">Monthly</option><option value="weekly">Weekly</option><option value="daily">Daily</option></select></label>
          <label>Account<select className="input" value={recurring.accountId} onChange={(event) => setRecurring({ ...recurring, accountId: event.target.value })}><option value="">No account</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
          <label>Start date<input className="input" type="date" value={recurring.startDate} onChange={(event) => setRecurring({ ...recurring, startDate: event.target.value })} /></label>
          <label>End date<input className="input" type="date" value={recurring.endDate} onChange={(event) => setRecurring({ ...recurring, endDate: event.target.value })} /></label>
        </div>
        <div className="demo-control-actions"><button className="button secondary small" onClick={previewRecurring}>Preview recurring series</button>{recurringPreview.length > 0 && <button className="button primary small" disabled={busy} onClick={() => void saveRecurring()}>Confirm and save</button>}</div>
        {recurringPreview.length > 0 && <p className="demo-control-preview" role="status">{recurringPreview.length} new occurrences · {currency.format(recurringPreview.reduce((sum, item) => sum + item.amount, 0))} total.</p>}
      </ControlSection>

      <ControlSection title="Historical data controls" description="Create realistic varied history across income, expenses, transfers, savings, and investments.">
        <div className="demo-control-actions demo-period-actions">{[1, 3, 6, 12].map((months) => <button className="button secondary small" key={months} onClick={() => { setHistoryStart(shiftedDate(simulationDate, -months)); setHistoryEnd(simulationDate); setHistoryPreview([]); }}>{months} month{months === 1 ? "" : "s"}</button>)}</div>
        <div className="demo-form-grid">
          <label>Start date<input className="input" type="date" value={historyStart} onChange={(event) => setHistoryStart(event.target.value)} /></label>
          <label>End date<input className="input" type="date" value={historyEnd} onChange={(event) => setHistoryEnd(event.target.value)} /></label>
        </div>
        <div className="demo-control-actions"><button className="button secondary small" onClick={() => previewHistory()}>Preview historical activity</button>{historyPreview.length > 0 && <button className="button primary small" disabled={busy} onClick={() => void saveHistory()}>Confirm and generate</button>}</div>
        {historyPreview.length > 0 && historyPreviewRange && <p className="demo-control-preview" role="status">{historyPreview.length} new historical transactions · {historyPreviewRange.start} through {historyPreviewRange.end}.</p>}
      </ControlSection>

      <ControlSection title="Account management" description="Edit or remove demo accounts. Balance changes are recorded as adjustment transactions.">
        <div className="demo-control-actions"><button className="button primary small" onClick={onAddAccount}><Plus size={15} aria-hidden /> Add demo account</button></div>
        {accounts.length ? accounts.map((account) => <div className="demo-record-row" key={account.id}><div><strong>{account.name}</strong><small>{account.type} · {account.institution} · Active</small></div><strong>{currency.format(account.balance)}</strong><div className="record-actions"><button onClick={() => onEditAccount(account)}>Edit / adjust</button><button className="danger-link" onClick={() => onDeleteAccount(account)}>Delete</button></div></div>) : <p className="finance-muted">No demo accounts have been created.</p>}
      </ControlSection>

      <ControlSection title="Budget control center" description="Budget progress is calculated from demo expense transactions only.">
        <div className="demo-control-actions"><button className="button primary small" onClick={onAddBudget}><Plus size={15} aria-hidden /> Create budget</button></div>
        {budgetItems.length ? budgetItems.map((budget) => <div className="demo-record-row" key={budget.id}><div><strong>{budget.category}</strong><small>{currency.format(budget.spent)} spent · {currency.format(budget.remaining)} remaining · {Math.round(budget.percent)}% used</small></div><strong>Limit {currency.format(budget.monthlyLimit)}</strong><div className="record-actions"><button onClick={() => onEditBudget(budget)}>Edit</button><button className="danger-link" onClick={() => onDeleteBudget(budget)}>Delete</button></div></div>) : <p className="finance-muted">No demo budgets. Add one to set a category target.</p>}
        {budgetItems.length > 0 && <p className="demo-control-note">{budgetTotals.overBudget} categories over budget · {currency.format(budgetTotals.remaining)} remaining in {selectedMonth}.</p>}
      </ControlSection>

      <ControlSection title="Savings goal management" description="Goal contributions and removals are stored as transfer records as well as goal progress updates.">
        <div className="demo-control-actions"><button className="button primary small" onClick={onAddGoal}><Plus size={15} aria-hidden /> Create savings goal</button></div>
        {goals.length ? goals.map((goal) => <div className="demo-goal-row" key={goal.id}>
          <div className="demo-goal-heading"><div><strong><Target size={15} aria-hidden /> {goal.name}</strong><small>{currency.format(goal.current)} of {currency.format(goal.target)} · {Math.round(goal.current / goal.target * 100)}% · {currency.format(Math.max(0, goal.target - goal.current))} remaining</small></div><div className="record-actions"><button onClick={() => onEditGoal(goal)}>Edit</button><button className="danger-link" onClick={() => onDeleteGoal(goal)}>Delete</button></div></div>
          <div className="demo-goal-contribution"><select className="input" aria-label={`${goal.name} contribution action`} value={goalActions[goal.id] ?? "add"} onChange={(event) => setGoalActions((current) => ({ ...current, [goal.id]: event.target.value as "add" | "remove" }))}><option value="add">Add contribution</option><option value="remove">Remove contribution</option></select><input className="input" aria-label={`${goal.name} contribution amount`} type="number" min="0.01" step="0.01" placeholder="Amount" value={goalAmounts[goal.id] ?? ""} onChange={(event) => setGoalAmounts((current) => ({ ...current, [goal.id]: event.target.value }))} /><button className="button secondary small" disabled={busy} onClick={() => void contributeToGoal(goal)}>Record</button></div>
        </div>) : <p className="finance-muted">No demo savings goals have been created.</p>}
      </ControlSection>
    </div>

    <ControlSection title="Financial scenario simulator" description="Test hypothetical monthly changes. Results remain isolated until you explicitly apply them.">
      <div className="demo-form-grid">
        <label>Income change (%)<input className="input" type="number" step="0.1" value={scenarioOptions.incomeChange} onChange={(event) => setScenarioOptions({ ...scenarioOptions, incomeChange: event.target.value })} /></label>
        <label>Expense change (%)<input className="input" type="number" step="0.1" value={scenarioOptions.expenseChange} onChange={(event) => setScenarioOptions({ ...scenarioOptions, expenseChange: event.target.value })} /></label>
        <label>Monthly savings contribution<input className="input" type="number" min="0" step="0.01" value={scenarioOptions.monthlySavings} onChange={(event) => setScenarioOptions({ ...scenarioOptions, monthlySavings: event.target.value })} /></label>
        <label>Monthly investment contribution<input className="input" type="number" min="0" step="0.01" value={scenarioOptions.monthlyInvestments} onChange={(event) => setScenarioOptions({ ...scenarioOptions, monthlyInvestments: event.target.value })} /></label>
        <label>Duration (months)<input className="input" type="number" min="1" max="24" value={scenarioOptions.months} onChange={(event) => setScenarioOptions({ ...scenarioOptions, months: event.target.value })} /></label>
      </div>
      <div className="demo-control-actions"><button className="button secondary small" onClick={runScenario}>Run simulation</button>{scenarioRun && <><button className="button primary small" disabled={busy} onClick={() => void applyScenario()}>Apply scenario</button><button className="button secondary small" onClick={() => setScenarioRun(undefined)}>Discard scenario</button></>}</div>
      {scenarioRun && latestScenario && <div className="demo-scenario-results">
        <div className="demo-scenario-summary"><span>Current net worth <strong>{currency.format(currentNetWorth)}</strong></span><span>Projected net worth <strong>{currency.format(latestScenario.projectedNetWorth)}</strong></span><span>Projected monthly cash flow <strong>{currency.format(latestScenario.cashFlow)}</strong></span></div>
        <div className="demo-scenario-chart" aria-label="Projected monthly income and expenses">{scenarioResults?.map((month) => <div className="demo-scenario-month" key={month.date}><div className="demo-scenario-bars"><i className="income" style={{ height: `${Math.max(3, month.income / scenarioMax * 100)}%` }} /><i className="expense" style={{ height: `${Math.max(3, month.expenses / scenarioMax * 100)}%` }} /></div><small>{new Date(`${month.date}T12:00:00`).toLocaleDateString("en-US", { month: "short" })}</small><strong>{currency.format(month.projectedNetWorth)}</strong></div>)}</div>
        <p className="demo-control-note">Projected savings {currency.format(latestScenario.projectedSavings)} · projected investments {currency.format(latestScenario.projectedInvestments)} · {scenarioRun.results.length} simulated months. No actual records changed.</p>
      </div>}
    </ControlSection>

    <ControlSection title="Reset and data management" description="All actions below are scoped to the demo user. Backups are plain-text JSON files.">
      <div className="demo-control-actions">
        <button className="button secondary" disabled={busy} onClick={() => void downloadDemoData()}><Download size={16} aria-hidden /> Export demo JSON</button>
        <label className={`button secondary${busy ? " disabled" : ""}`}><Upload size={16} aria-hidden /> Import demo JSON<input className="sr-only" type="file" accept="application/json,.json" disabled={busy} onChange={(event) => { void importDemoData(event.target.files?.[0]); event.target.value = ""; }} /></label>
        <button className="button secondary" disabled={busy} onClick={() => void restoreBalances()}><RotateCcw size={16} aria-hidden /> Restore original balances</button>
        <button className="button destructive" disabled={busy} onClick={() => void clearTransactions()}><ArrowDown size={16} aria-hidden /> Clear demo transactions</button>
        <button className="button primary" disabled={busy} onClick={() => void resetDemo()}><ArrowUp size={16} aria-hidden /> Regenerate demo data</button>
      </div>
      <p className="demo-control-note">Reset restores the original demo profiles and seeded May 30–November 30, 2026 activity. Clear transactions keeps demo account, budget, and goal definitions. Other local user records are not modified.</p>
    </ControlSection>
    {busy && <p className="demo-control-working" role="status"><span className="button-spinner" aria-hidden="true" /> Saving demo changes…</p>}
    {error && <div role="alert" className="alert">{error}</div>}
    {notice && <p role="status" className="status-message">{notice}</p>}
  </section>;
}
