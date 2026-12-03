"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, ArrowUpFromLine, BarChart3, Bell, CalendarDays, CircleDollarSign, CreditCard, Download, Ellipsis, Eye, EyeOff, Home, House, Landmark, LogOut, Minus, Moon, PiggyBank, Plus, Search, Settings, Shield, Sun, Target, Trash2, Trees, TrendingUp, Upload, Wallet, X } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { AccountModal } from "@/components/accounts/account-modal";
import { AccountsWorkspace } from "@/components/accounts/accounts-workspace";
import { BudgetModal } from "@/components/budgets/budget-modal";
import { BudgetsWorkspace } from "@/components/budgets/budgets-workspace";
import { categoryColor } from "@/components/analytics/chart-kit";
import { BrandLogo } from "@/components/brand-logo";
import { RecordModal } from "./record-modal";
import { Transactions } from "./transactions";
import { GoalsWorkspace } from "./goals-workspace";
import { CategoryManager } from "@/components/settings/category-manager";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { clearSavedLayouts } from "@/lib/analytics-layout";
import { ChartTooltip } from "./chart-tooltip";
import { amountChange, availableCredit, cashFlow, cashFlowByDay, cashFlowByWeek, creditUtilization, currency, netPosition, snapshotNetPositionInRange } from "@/lib/finance";
import { categorySlots, spendingByCategory, totals } from "@/lib/analytics";
import { currentCycleBalance, generateCardAutopayments } from "@/lib/credit-card";
import { getOverviewComparisonRanges, getOverviewRange, overviewRangeLabels, type OverviewRange } from "@/lib/overview-range";
import { exportBackup, replaceFinancialData, storage } from "@/lib/storage";
import { accountDisplay } from "@/lib/account-labels";
import { Account, BalanceSnapshot, Budget, Goal, Session, Transaction } from "@/lib/types";

type Editor = { kind: "goal"; value?: Goal } | { kind: "transaction"; value?: Transaction };
type CashFlowPeriod = 1 | 3 | 6 | 12 | "1W";
const nav = [
  { id: "overview", label: "Dashboard", icon: Home },
  { id: "transactions", label: "Transactions", icon: ArrowLeftRight },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "accounts", label: "Accounts", icon: Landmark },
  { id: "budgets", label: "Budgets", icon: CircleDollarSign },
  { id: "goals", label: "Goals", icon: Target },
  { id: "settings", label: "Settings", icon: Settings },
];
const mobileNav = [
  { id: "overview", label: "Home", icon: Home },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "accounts", label: "Accounts", icon: Landmark },
  { id: "more", label: "More", icon: Ellipsis },
];
const morePages = nav.filter(({ id }) => ["transactions", "budgets", "goals", "settings"].includes(id));
const moreDescriptions: Record<string, string> = {
  transactions: "Review and manage your transactions",
  budgets: "Plan spending by category",
  goals: "Track progress toward your goals",
  settings: "Manage your profile and preferences",
};
const accountIconTone = (type: Account["type"]) => `account-icon account-icon-${type}`;

function PeriodChange({ current, previous, inverse = false, unit = "currency", comparisonLabel = "compared with the prior period" }: {
  current?: number;
  previous?: number;
  inverse?: boolean;
  unit?: "currency" | "percentagePoints";
  comparisonLabel?: string;
}) {
  if (current === undefined || previous === undefined) {
    return <div className="dashboard-stat-change neutral" role="status">Comparison unavailable</div>;
  }

  const { amount, percentage } = amountChange(current, previous);
  const direction = amount > 0 ? "up" : amount < 0 ? "down" : "unchanged";
  const favorable = amount === 0 ? "neutral" : (amount > 0) !== inverse ? "positive" : "negative";
  const Icon = direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : Minus;
  const percentLabel = percentage === null ? "New" : `${Math.abs(percentage).toFixed(1)}%`;
  const amountValue = unit === "percentagePoints" ? `${Math.abs(amount).toFixed(1)} percentage points` : currency.format(Math.abs(amount));
  const amountLabel = unit === "percentagePoints"
    ? `${amount > 0 ? "+" : amount < 0 ? "-" : ""}${Math.abs(amount).toFixed(1)} pp`
    : amount > 0 ? `+${currency.format(amount)}` : amount < 0 ? `-${currency.format(Math.abs(amount))}` : currency.format(0);
  const accessibleChange = amount === 0
    ? "unchanged"
    : `${amount > 0 ? "increased" : "decreased"} by ${amountValue}`;

  return <div className={`dashboard-stat-change ${favorable}`} aria-label={`${percentLabel}, ${accessibleChange} ${comparisonLabel}`}>
    <Icon size={14} aria-hidden="true" />
    <span>{percentLabel}</span><span aria-hidden="true">·</span><span>{amountLabel}</span>
  </div>;
}

function SpendingDonutCenter({ total }: { total: string }) {
  const centerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const center = centerRef.current;
    const container = center?.parentElement;
    const amount = center?.querySelector("strong");
    if (!container || !amount) return;

    const fitAmount = () => {
      if (!container.clientWidth) return;
      const maxFontSize = 14;
      amount.style.fontSize = `${maxFontSize}px`;
      const range = document.createRange();
      range.selectNodeContents(amount);
      const textWidth = range.getBoundingClientRect().width;
      if (!textWidth) return;
      const availableWidth = container.clientWidth * 0.38;
      amount.style.fontSize = `${Math.min(maxFontSize, maxFontSize * availableWidth / textWidth)}px`;
    };

    if (typeof ResizeObserver === "undefined") {
      fitAmount();
      window.addEventListener("resize", fitAmount);
      return () => window.removeEventListener("resize", fitAmount);
    }

    const observer = new ResizeObserver(fitAmount);
    observer.observe(container);
    fitAmount();
    return () => observer.disconnect();
  }, [total]);

  return <div ref={centerRef} className="spending-donut-center"><span>Total</span><strong>{total}</strong></div>;
}

function subscribeToHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function Dashboard({ session, dark, theme, setTheme, toggleTheme, onSignOut }: { session: Session; dark: boolean; theme: "system" | "light" | "dark"; setTheme: (theme: "system" | "light" | "dark") => void; toggleTheme: () => void; onSignOut: () => void }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categoryNames, setCategoryNames] = useState<string[]>([]);
  const [snapshots, setSnapshots] = useState<BalanceSnapshot[]>([]);
  const [snapshotError, setSnapshotError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [accountEditor, setAccountEditor] = useState<Account | null | undefined>();
  const [editor, setEditor] = useState<Editor>();
  const [period, setPeriod] = useState<CashFlowPeriod>(6);
  const [overviewRange, setOverviewRange] = useState<OverviewRange>("month");
  const [budgetEditor, setBudgetEditor] = useState<Budget | null | undefined>();
  const [search, setSearch] = useState("");
  const [focusedCategories, setFocusedCategories] = useState<string[]>([]);
  const [transactionFilterReset, setTransactionFilterReset] = useState(0);
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash, () => "");
  const active = nav.some((item) => `#${item.id}` === hash) ? hash.slice(1) : hash === "#more" ? "more" : "overview";
  const mobileActive = ["transactions", "budgets", "goals", "settings"].includes(active) ? "more" : active;
  const activeIndex = Math.max(0, nav.findIndex((item) => item.id === active));
  const [profile, setProfile] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [workflowRuns, setWorkflowRuns] = useState<{ completed: number; latest: string; status: string } | null>(null);
  const [workflowLoading, setWorkflowLoading] = useState(true);
  const menus = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const content = document.querySelector<HTMLElement>(".finance-content");
    if (window.matchMedia("(max-width: 1023px)").matches && content) content.scrollTo(0, 0);
    else window.scrollTo(0, 0);
  }, [active]);

  // Close header menus on Escape or a click outside them.
  useEffect(() => {
    if (!profile && !notifications) return;
    function close() { setProfile(false); setNotifications(false); }
    function onPointer(event: PointerEvent) { if (!menus.current?.contains(event.target as Node)) close(); }
    function onKey(event: KeyboardEvent) { if (event.key === "Escape") close(); }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [profile, notifications]);

  // Records today's balances, then reloads the history used by the net worth chart.
  // A failure here only affects analytics, so it never blocks the rest of the app.
  const syncSnapshots = useCallback(async (current: Account[]) => {
    try {
      await storage.recordSnapshot(session.userId, current);
      setSnapshots(await storage.snapshots(session.userId));
      setSnapshotError("");
    } catch {
      setSnapshotError("Balance history could not be read from browser storage. Other charts are unaffected.");
    }
  }, [session.userId]);

  const refresh = useCallback(async () => {
    await storage.closeStatements(session.userId);
    const [nextAccounts, nextTransactions, nextGoals, nextBudgets] = await Promise.all([storage.accounts(session.userId), storage.transactions(session.userId), storage.goals(session.userId), storage.budgets(session.userId)]);
    setAccounts(nextAccounts); setTransactions(nextTransactions); setGoals(nextGoals); setBudgets(nextBudgets);
    setCategoryNames(await storage.categories(session.userId, [...nextTransactions.map((item) => item.category), ...nextBudgets.map((item) => item.category)]));
    await syncSnapshots(nextAccounts);
  }, [session.userId, syncSnapshots]);

  useEffect(() => {
    storage.closeStatements(session.userId)
      .then(() => Promise.all([storage.accounts(session.userId), storage.transactions(session.userId), storage.goals(session.userId), storage.budgets(session.userId)]))
      .then(async ([nextAccounts, nextTransactions, nextGoals, nextBudgets]) => {
        setAccounts(nextAccounts); setTransactions(nextTransactions); setGoals(nextGoals); setBudgets(nextBudgets);
        setCategoryNames(await storage.categories(session.userId, [...nextTransactions.map((item) => item.category), ...nextBudgets.map((item) => item.category)]));
        await syncSnapshots(nextAccounts);
      })
      .catch(() => setError("Could not load local data. Check your browser storage settings."))
      .finally(() => setLoading(false));
  }, [session.userId, syncSnapshots]);

  useEffect(() => {
    let lastDate = new Date().toDateString();
    let refreshing = false;
    let timer: ReturnType<typeof setTimeout>;
    const checkDate = () => {
      const now = new Date();
      const date = now.toDateString();
      if (date !== lastDate && !refreshing) {
        refreshing = true;
        void refresh().then(() => { lastDate = date; }).catch(() => {
          setError("Scheduled transactions could not be updated. Reload the page to retry.");
        }).finally(() => { refreshing = false; });
      }
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      clearTimeout(timer);
      timer = setTimeout(checkDate, tomorrow.getTime() - now.getTime() + 100);
    };
    const onVisibilityChange = () => { if (!document.hidden) checkDate(); };
    checkDate();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibilityChange); };
  }, [refresh]);

  useEffect(() => {
    let active = true;

    async function loadWorkflowRuns() {
      try {
        const response = await fetch("https://api.github.com/repos/eliashannon/MoneyStream/actions/runs?status=completed&per_page=1", {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (!response.ok) throw new Error("Could not load workflow runs");
        const data = await response.json();
        const latest = data.workflow_runs?.[0];
        if (active) {
          setWorkflowRuns({
            completed: data.total_count ?? 0,
            latest: latest?.name ?? "No workflow runs",
            status: latest?.conclusion ?? "unknown",
          });
        }
      } catch {
        if (active) setWorkflowRuns(null);
      } finally {
        if (active) setWorkflowLoading(false);
      }
    }

    void loadWorkflowRuns();
    const interval = window.setInterval(() => void loadWorkflowRuns(), 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  async function saveAccount(account: Account) {
    await storage.saveAccount(account);
    await refresh();
    setAccountEditor(undefined);
  }
  function cardPaymentSchedules(items: Transaction[]) {
    const linkedSources = new Set(items.filter((item) => item.type === "payment" && item.sourceTransactionId).map((item) => item.sourceTransactionId));
    return generateCardAutopayments(items, accounts).filter((item) => !item.sourceTransactionId || !linkedSources.has(item.sourceTransactionId));
  }
  async function saveRecord(item: Goal | Transaction) {
    if ("target" in item) {
      await storage.saveGoal(item);
    }
    else await storage.saveTransactionAndPayments(item, generateCardAutopayments([item], accounts));
    await refresh();
    setEditor(undefined);
  }
  async function matchPayment(outgoingId: string, incomingId: string) {
    try {
      await storage.reconcilePaymentPair(outgoingId, incomingId);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not match these payment records.");
    }
  }
  async function unmatchPayment(transferId: string) {
    try {
      await storage.unmatchPayment(transferId);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not unmatch this payment.");
    }
  }
  function openTransaction(item: Transaction) {
    window.location.hash = "transactions";
    setEditor({ kind: "transaction", value: item });
  }
  async function saveBudget(budget: Budget) {
    if (budgets.some((item) => item.id !== budget.id && item.category.toLocaleLowerCase() === budget.category.toLocaleLowerCase())) {
      throw new Error("A budget already exists for this category.");
    }
    await storage.saveBudget(budget);
    await refresh();
    setBudgetEditor(undefined);
  }
  async function addCategory(name: string) {
    await storage.addCategory(session.userId, name);
    await refresh();
  }
  async function renameCategory(oldName: string, newName: string) {
    await storage.renameCategory(session.userId, oldName, newName);
    await refresh();
  }
  async function deleteCategory(name: string) {
    await storage.deleteCategory(session.userId, name);
    await refresh();
  }
  async function remove(kind: "account" | "transaction" | "goal" | "budget", id: string, name: string) {
    const message = kind === "account"
      ? `Delete ${name}? Associated transactions will be kept but will no longer be linked to this account. This cannot be undone.`
      : `Delete ${name}${kind === "budget" ? " budget" : ""}? This cannot be undone.`;
    if (!window.confirm(message)) return;
    try {
      if (kind === "account") await storage.deleteAccount(id);
      else if (kind === "goal") await storage.deleteGoal(id);
      else if (kind === "budget") await storage.deleteBudget(id);
      else await storage.deleteTransaction(id);
      await refresh();
    } catch { setError(`Could not delete ${name}. Please try again.`); }
  }
  async function removeSelectedTransactions(items: Transaction[]): Promise<boolean> {
    if (!items.length || !window.confirm(`Remove ${items.length} selected transaction${items.length === 1 ? "" : "s"}? This cannot be undone.`)) return false;
    try {
      await storage.deleteTransactions(items.map((item) => item.id));
    } catch (error) {
      const reason = error instanceof Error ? ` ${error.message}` : "";
      setError(`Could not remove the selected transactions.${reason} Check your browser storage and try again.`);
      return false;
    }
    try { await refresh(); } catch {
      setError("The selected transactions were removed, but the display could not be refreshed. Reload the page to see the changes.");
    }
    return true;
  }
  async function download() {
    try {
      const backup = await exportBackup(session.userId);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "moneystream-backup.json"; anchor.click();
      URL.revokeObjectURL(url);
    } catch { setError("Could not export your local data."); }
  }
  async function upload(file: File | undefined) {
    if (!file || !window.confirm("Importing replaces your current financial data. Continue?")) return;
    try {
      await replaceFinancialData(session.userId, JSON.parse(await file.text()));
      await refresh();
    } catch { setError("Could not import backup. Check that it is a valid MoneyStream backup."); }
  }
  async function erase() {
    if (!window.confirm("Erase all accounts, transactions, budgets, goals, balance history, and activity for this local user? This cannot be undone.")) return;
    try {
      await replaceFinancialData(session.userId, { version: 1, accounts: [], transactions: [], goals: [] });
      await refresh();
    } catch { setError("Could not erase local data."); }
  }
  async function eraseAll() {
    if (!window.confirm("Erase ALL local profiles, passwords, accounts, transactions, goals, and activity in this browser? The demo profile will also be removed. This cannot be undone.")) return;
    try {
      await storage.clearAll();
      localStorage.removeItem("moneystream-theme");
      setTheme("system");
      clearSavedLayouts();
      onSignOut();
    } catch { setError("Could not erase all local data."); }
  }
  const recent = [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  const chart = period === "1W"
    ? cashFlowByDay(transactions, new Date(), accounts)
    : period === 1
      ? cashFlowByWeek(transactions, new Date(), accounts)
      : cashFlow(transactions, period, new Date(), accounts);
  const current = cashFlow(transactions, 2, new Date(), accounts);
  const change = (current[1].income - current[1].expenses) - (current[0].income - current[0].expenses);
  const historyBounds = transactions.reduce<{ start: string; end: string } | undefined>((range, item) => ({
    start: !range || item.date < range.start ? item.date : range.start,
    end: !range || item.date > range.end ? item.date : range.end,
  }), undefined);
  const comparisonRanges = getOverviewComparisonRanges(overviewRange, new Date(), historyBounds);
  const overviewRangeDescription = overviewRange === "allTime"
    ? "all time"
    : overviewRange === "ytd"
      ? "year to date"
      : overviewRangeLabels[overviewRange].toLocaleLowerCase();
  const selectedTransactions = transactions.filter((item) => item.date >= comparisonRanges.current.start && item.date <= comparisonRanges.current.end);
  const previousTransactions = transactions.filter((item) => item.date >= comparisonRanges.previous.start && item.date <= comparisonRanges.previous.end);
  const selectedFlow = totals(selectedTransactions, accounts);
  const previousFlow = totals(previousTransactions, accounts);
  const spending = spendingByCategory(selectedTransactions, categorySlots(transactions), { groupSmall: true }, accounts);
  const spendingTotal = currency.format(spending.total);
  const savingsRate = selectedFlow.income ? selectedFlow.net / selectedFlow.income * 100 : 0;
  const previousSavingsRate = previousFlow.income ? previousFlow.net / previousFlow.income * 100 : 0;
  const yearStart = getOverviewRange("year").start;
  const yearStartBalance = snapshotNetPositionInRange(snapshots, { start: yearStart, end: yearStart });
  const currentBalance = netPosition(accounts);
  const categoryUsage = Object.fromEntries(categoryNames.map((name) => [name, transactions.filter((item) => item.category.toLocaleLowerCase() === name.toLocaleLowerCase()).length + budgets.filter((item) => item.category.toLocaleLowerCase() === name.toLocaleLowerCase()).length]));

  return <div className="app-shell finance-shell">
    <aside className="sidebar">
      <a className="finance-brand" href="#overview"><BrandLogo /></a>
      <nav className="side-nav finance-nav" aria-label="Main navigation">
        <span className="finance-nav-indicator" aria-hidden="true" style={{ transform: `translateY(${activeIndex * 52}px)` }} />
        {nav.map(({ id, label, icon: Icon }) => <a key={id} href={`#${id}`} aria-current={active === id ? "page" : undefined} className={active === id ? "selected" : ""}><Icon size={19} aria-hidden />{label}</a>)}
      </nav>
      <div className="sidebar-bottom"><div className="goal-promo"><TrendingUp size={26} aria-hidden /><strong>Reach your goals faster with MoneyStream</strong><button className="button secondary small" onClick={() => setEditor({ kind: "goal" })}>Set a Goal <ArrowRight size={15} aria-hidden /></button></div><button className="theme-toggle" onClick={toggleTheme}>{dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}{dark ? "Light mode" : "Dark mode"}</button></div>
    </aside>
    <div className="main-wrap">
      <header className="topbar finance-topbar">
        <a className="finance-brand mobile-brand" href="#overview"><BrandLogo /></a>
        <form className="header-search" role="search" onSubmit={(event) => { event.preventDefault(); window.location.hash = "transactions"; }}><Search size={18} aria-hidden /><label className="sr-only" htmlFor="global-search">Search transactions</label><input id="global-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search transactions..." /></form>
        <div className="topbar-actions" ref={menus}><a className="icon-button mobile-search" href="#transactions" aria-label="Search transactions"><Search size={20} /></a><span className="local-pill">Manual · Local only</span><div className="menu-wrap"><button className="icon-button" aria-label="Notifications" aria-expanded={notifications} aria-haspopup="true" onClick={() => { setNotifications(!notifications); setProfile(false); }}><Bell size={20} /></button>{notifications && <div className="dropdown"><p>No new notifications.</p></div>}</div><div className="menu-wrap"><button className="avatar finance-avatar" aria-label="Profile menu" aria-expanded={profile} aria-haspopup="true" onClick={() => { setProfile(!profile); setNotifications(false); }}>{session.username.slice(0, 2).toUpperCase()}</button>{profile && <div className="dropdown"><strong>{session.username}</strong><a href="#settings" onClick={() => setProfile(false)}><Settings size={15} aria-hidden /> Profile &amp; account settings</a><button onClick={onSignOut}><LogOut size={15} aria-hidden /> Sign out</button></div>}</div></div>
      </header>
      <main className="content finance-content">
        {error && <div role="alert" className="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}
        <div className="dashboard-view" hidden={active !== "overview"}>
        <section id="overview">
          <header className="finance-intro dashboard-intro">
            <div className="dashboard-intro-copy"><h1>Good to see you, {session.username}</h1><p>Here’s your financial picture.</p><span>Balances are entered manually; there are no bank connections.</span></div>
            <div className="dashboard-intro-actions"><label className="dashboard-month"><CalendarDays size={17} aria-hidden /><span className="sr-only">Dashboard date range</span><select className="overview-range-select" aria-label="Dashboard date range" value={overviewRange} onChange={(event) => setOverviewRange(event.target.value as OverviewRange)}>{Object.entries(overviewRangeLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><span className="local-pill dashboard-live"><i aria-hidden="true" /> Live data</span><button className="button primary small" onClick={() => setEditor({ kind: "transaction" })}><Plus size={16} aria-hidden /> Add transaction</button></div>
          </header>
          {loading ? <div className="finance-stats" aria-busy="true"><p className="sr-only" role="status">Loading your local data...</p>{[0, 1, 2, 3, 4].map((n) => <div className="skeleton stat-skeleton" key={n} />)}</div> : <div className="finance-stats">
            <div className="finance-stat dashboard-stat dashboard-total-stat"><div><span className="finance-icon" aria-hidden="true"><Wallet size={19} /></span><strong>Net position</strong><button className="net-visibility dashboard-balance-toggle" type="button" aria-label={balanceVisible ? "Hide net position" : "Show net position"} aria-pressed={!balanceVisible} onClick={() => setBalanceVisible(!balanceVisible)}>{balanceVisible ? <Eye size={17} /> : <EyeOff size={17} />}</button></div><b>{balanceVisible ? currency.format(currentBalance) : "••••••"}</b><small>Assets minus liabilities · year-to-date change</small>{balanceVisible ? <PeriodChange current={currentBalance} previous={yearStartBalance} comparisonLabel="since the start of the year" /> : <div className="dashboard-stat-change neutral" aria-label="Net position comparison hidden">Net position comparison hidden</div>}</div>
            <a className="finance-stat dashboard-stat dashboard-trend-stat" href="#transactions"><div><span className="finance-icon" aria-hidden="true"><TrendingUp size={19} /></span><strong>Income</strong></div><b>{currency.format(selectedFlow.income)}</b><small>{overviewRangeLabels[overviewRange]}</small><PeriodChange current={selectedFlow.income} previous={previousFlow.income} /></a>
            <a className="finance-stat dashboard-stat dashboard-trend-stat" href="#transactions"><div><span className="finance-icon dashboard-expense-icon" aria-hidden="true"><ArrowUpFromLine size={19} /></span><strong>Expenses</strong></div><b>{currency.format(selectedFlow.expenses)}</b><small>{overviewRangeLabels[overviewRange]}</small><PeriodChange current={selectedFlow.expenses} previous={previousFlow.expenses} inverse /></a>
            <div className="finance-stat dashboard-stat"><div><span className="finance-icon" aria-hidden="true"><PiggyBank size={19} /></span><strong>Savings rate</strong></div><b>{savingsRate.toFixed(1)}%</b><small>{selectedFlow.income ? "Income remaining after expenses" : "Add income to calculate your rate"}</small><PeriodChange current={savingsRate} previous={previousSavingsRate} unit="percentagePoints" /></div>
            <div className="finance-stat dashboard-stat"><div><span className="finance-icon" aria-hidden="true"><ArrowLeftRight size={19} /></span><strong>Net cash flow</strong></div><b className={selectedFlow.net >= 0 ? "positive" : "negative"}>{currency.format(selectedFlow.net)}</b><small>{overviewRangeLabels[overviewRange]}</small><PeriodChange current={selectedFlow.net} previous={previousFlow.net} /></div>
          </div>}
        </section>
        <div className="finance-middle">
          <p className="sr-only">Cash flow by selected period: {chart.map((point) => `${point.name}: income ${currency.format(point.income)}, expenses ${currency.format(point.expenses)}.`).join(" ")}</p>
          <section className="finance-panel dashboard-cash-flow"><div className="finance-panel-head"><div><h2><BarChart3 size={20} aria-hidden /> Cash Flow</h2><p className="panel-sub">Track your income and spending over time.</p></div><div className="periods" role="group" aria-label="Cash flow period">{(["1W", 1, 3, 6, 12] as const).map((range) => <button key={range} className={period === range ? "active" : ""} aria-pressed={period === range} onClick={() => setPeriod(range)}>{range === "1W" ? range : range === 12 ? "1Y" : `${range}M`}</button>)}</div></div><div className="chart-legend dashboard-chart-legend"><span><i /> Income</span><span><i /> Expenses</span></div><div className="finance-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{ top: 10, right: 5, left: 0, bottom: 0 }}><defs><linearGradient id="dashboard-income-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-income)" stopOpacity={0.24} /><stop offset="95%" stopColor="var(--chart-income)" stopOpacity={0.02} /></linearGradient><linearGradient id="dashboard-expense-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--danger)" stopOpacity={0.14} /><stop offset="95%" stopColor="var(--danger)" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--chart-grid)" /><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--chart-label)" }} /><YAxis width={55} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--chart-label)" }} tickFormatter={(value: number) => `$${value >= 1000 ? `${value / 1000}k` : value}`} /><ChartTooltip formatter={(value) => currency.format(Number(value))} /><Area type="monotone" dataKey="income" name="Income" stroke="var(--chart-income)" fill="url(#dashboard-income-fill)" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} /><Area type="monotone" dataKey="expenses" name="Expenses" stroke="var(--danger)" fill="url(#dashboard-expense-fill)" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} /></AreaChart></ResponsiveContainer></div><p className="finance-muted">Transfers and card payments are excluded from cash flow.</p></section>
          <section className="finance-panel dashboard-spending">
            <div className="finance-panel-head"><div><h2><CreditCard size={20} aria-hidden /> Spending Breakdown</h2><p className="panel-sub">Where your money goes · {overviewRangeDescription}.</p><PeriodChange current={selectedFlow.expenses} previous={previousFlow.expenses} inverse /></div></div>
            {spending.slices.length ? (
              <div className="spending-overview">
                <div className="spending-donut" aria-hidden="true">
                  {spending.slices.length === 1
                    ? <div className="spending-donut-ring" style={{ borderColor: categoryColor(spending.slices[0].slot) }} />
                    : <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={spending.slices} dataKey="amount" nameKey="category" innerRadius="62%" outerRadius="88%" paddingAngle={2} stroke="var(--surface)" strokeWidth={2}>{spending.slices.map((slice) => <Cell key={slice.category} fill={categoryColor(slice.slot)} />)}</Pie></PieChart></ResponsiveContainer>}
                  <SpendingDonutCenter total={spendingTotal} />
                </div>
                <ul className="spending-legend">{spending.slices.map((slice) => <li key={slice.category}><button type="button" className="spending-category-action" aria-label={`View transactions for ${slice.category}`} onClick={() => { setFocusedCategories(slice.members); setSearch(""); setTransactionFilterReset((key) => key + 1); window.location.hash = "transactions"; }}><span className="spending-category"><i style={{ background: categoryColor(slice.slot) }} />{slice.category}</span><ArrowRight size={14} aria-hidden /></button><strong>{currency.format(slice.amount)}</strong><small>{Math.round(slice.share * 100)}%</small></li>)}</ul>
              </div>
            ) : <p className="spending-empty">No expenses recorded for {overviewRangeDescription}.</p>}
          </section>
        </div>
        <div className="finance-bottom">
          <section className="finance-panel"><div className="finance-panel-head"><h2><ArrowLeftRight size={20} aria-hidden /> Recent Transactions</h2><a className="text-button" href="#transactions">View all <ArrowRight size={14} aria-hidden /></a></div>{recent.length ? recent.map((item) => <TransactionRow key={item.id} item={item} onEdit={() => setEditor({ kind: "transaction", value: item })} />) : <EmptyState compact icon={ArrowLeftRight} title="No transactions yet" action={<button className="button secondary small" onClick={() => setEditor({ kind: "transaction" })}><Plus size={15} aria-hidden /> Add transaction</button>} />}</section>
          <section className="finance-panel"><div className="finance-panel-head"><h2><Wallet size={20} aria-hidden /> Your Accounts</h2><div className="account-heading-actions"><a className="text-button" href="#accounts">View all</a><button className="text-button" onClick={() => setAccountEditor(null)}><Plus size={15} aria-hidden /> Add</button></div></div>{accounts.length ? accounts.slice(0, 4).map((account) => <div className="finance-row" key={account.id}><div className={`finance-icon ${accountIconTone(account.type)}`} aria-hidden="true">{account.type === "credit" ? <CreditCard size={18} /> : account.type === "savings" ? <PiggyBank size={18} /> : <Landmark size={18} />}</div><div className="row-body"><strong>{accountDisplay(account).title}</strong><small>{accountDisplay(account).subtitle}</small>{account.type === "credit" && <small>Statement {currency.format(currentCycleBalance(account, transactions))}{account.dueDate ? ` · Due ${account.dueDate}` : ""}{creditUtilization(account) !== undefined ? ` · Utilization ${Math.round(creditUtilization(account)!)}%` : ""}{availableCredit(account) !== undefined ? ` · Available ${currency.format(availableCredit(account)!)}` : ""}</small>}<div className="record-actions"><button onClick={() => setAccountEditor(account)} aria-label={`Edit / details, ${account.name}`}>Edit / details</button><button className="danger-link" onClick={() => remove("account", account.id, account.name)} aria-label={`Delete ${account.name}`}>Delete</button></div></div><strong>{account.type === "credit" ? "Full balance " : ""}{currency.format(account.balance)}</strong></div>) : <EmptyState compact icon={Wallet} title="No accounts yet" action={<button className="button secondary small" onClick={() => setAccountEditor(null)}><Plus size={15} aria-hidden /> Add account</button>}>Add one to get started.</EmptyState>}</section>
        </div>
        <div className="finance-after">
          <section className="finance-panel dashboard-goals"><div className="finance-panel-head"><h2><Target size={20} aria-hidden /> Your Goals</h2><div className="account-heading-actions"><a className="text-button" href="#goals">View all <ArrowRight size={14} aria-hidden /></a><button className="text-button" onClick={() => setEditor({ kind: "goal" })}><Plus size={15} aria-hidden /> Add goal</button></div></div><div className="goal-list">{goals.length ? goals.map((goal) => {
            const name = goal.name.toLowerCase();
            const Icon = name.includes("home") ? House : name.includes("emergency") ? Shield : name.includes("retirement") ? Trees : Target;
            const pct = Math.round(goal.current / goal.target * 100);
            return <div className="goal-row" key={goal.id}><span className="finance-icon" aria-hidden="true"><Icon size={19} /></span><div className="goal-details"><div className="goal-line"><strong>{goal.name}</strong><span>{pct}%</span></div><p><b>{currency.format(goal.current)}</b> / {currency.format(goal.target)}</p><div className="progress" aria-hidden="true"><span style={{ width: `${Math.min(100, goal.current / goal.target * 100)}%` }} /></div><div className="record-actions"><button onClick={() => setEditor({ kind: "goal", value: goal })} aria-label={`Edit ${goal.name}`}>Edit</button><button className="danger-link" onClick={() => remove("goal", goal.id, goal.name)} aria-label={`Delete ${goal.name}`}>Delete</button></div></div></div>;
          }) : <EmptyState compact icon={Target} title="No goals yet" action={<button className="button secondary small" onClick={() => setEditor({ kind: "goal" })}><Plus size={15} aria-hidden /> Add goal</button>}>Add a goal to track your progress.</EmptyState>}</div></section>
          <section className="finance-panel insight"><TrendingUp size={22} aria-hidden /><h2>Your cash flow</h2><p>{change >= 0 ? "Net cash flow is up" : "Net cash flow is down"} {currency.format(Math.abs(change))} compared with last month.</p><a className="button primary small" href="#analytics">View Details <ArrowRight size={15} aria-hidden /></a></section>
        </div>
        </div>
        <div hidden={active !== "transactions"}><Transactions key={transactionFilterReset} transactions={transactions} accounts={accounts} categories={categoryNames} userId={session.userId} search={search} setSearch={setSearch} focusedCategories={focusedCategories} setFocusedCategories={setFocusedCategories} onAdd={() => setEditor({ kind: "transaction" })} onEdit={(item) => setEditor({ kind: "transaction", value: item })} onDelete={(item) => void remove("transaction", item.id, item.description)} onDeleteSelected={removeSelectedTransactions} onImport={async (items) => { await storage.addTransactionsAndPayments(items, cardPaymentSchedules(items)); try { await refresh(); } catch { setError("Transactions were imported, but the display could not be refreshed. Reload the page to see them."); } }} onGenerate={async (items) => { await storage.addTransactionsAndPayments(items, cardPaymentSchedules(items)); try { await refresh(); } catch { setError("Transactions were generated and saved, but the display could not be refreshed. Reload the page to see them."); } }} /></div>
        <div hidden={active !== "accounts"}><AccountsWorkspace accounts={accounts} transactions={transactions} onAdd={() => setAccountEditor(null)} onEdit={setAccountEditor} onDelete={(account) => void remove("account", account.id, account.name)} onOpenTransaction={openTransaction} onMatchPayment={(outgoingId, incomingId) => void matchPayment(outgoingId, incomingId)} onUnmatchPayment={(transferId) => void unmatchPayment(transferId)} /></div>
        <div hidden={active !== "budgets"}><BudgetsWorkspace budgets={budgets} transactions={transactions} accounts={accounts} onAdd={() => setBudgetEditor(null)} onEdit={setBudgetEditor} onDelete={(budget) => void remove("budget", budget.id, budget.category)} /></div>
        <div hidden={active !== "goals"}><GoalsWorkspace goals={goals} onAdd={() => setEditor({ kind: "goal" })} onEdit={(goal) => setEditor({ kind: "goal", value: goal })} onDelete={(goal) => void remove("goal", goal.id, goal.name)} /></div>
        <div hidden={active !== "analytics"}><AnalyticsWorkspace userId={session.userId} accounts={accounts} transactions={transactions} snapshots={snapshots} loading={loading} snapshotError={snapshotError} /></div>
        <div hidden={active !== "more"}><section className="workspace more-workspace"><header className="page-head"><div><h1>More</h1><p>Transactions, budgets, goals, and settings.</p></div></header><nav className="more-links" aria-label="More destinations">{morePages.map(({ id, label, icon: Icon }) => <a className="more-link" key={id} href={`#${id}`}><span className="more-link-icon"><Icon size={20} aria-hidden /></span><span className="more-link-copy"><strong>{label}</strong><small>{moreDescriptions[id]}</small></span><ArrowRight size={18} aria-hidden /></a>)}</nav></section></div>
        <div hidden={active !== "settings"}>
        <section className="workspace" id="settings">
          <header className="page-head"><div><h1>Settings</h1><p>Local profile: <strong>{session.username}</strong>. Settings and records are stored in this browser.</p></div></header>
          <div className="settings-grid">
          <section className="settings-group" aria-labelledby="settings-appearance">
            <h2 id="settings-appearance">Appearance</h2>
            <p className="finance-muted">Theme changes apply immediately across MoneyStream.</p>
            <div className="settings-actions" role="group" aria-label="Theme"><button className="button secondary small" aria-pressed={theme === "system"} onClick={() => setTheme("system")}><Settings size={16} aria-hidden /> System</button><button className="button secondary small" aria-pressed={theme === "light"} onClick={() => setTheme("light")}><Sun size={16} aria-hidden /> Light</button><button className="button secondary small" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}><Moon size={16} aria-hidden /> Dark</button></div>
          </section>
          <section className="settings-group" aria-labelledby="settings-session">
            <h2 id="settings-session">Session</h2>
            <p className="finance-muted">Sign out of this local profile. Your records stay in this browser.</p>
            <div className="settings-actions"><button className="button secondary small" onClick={onSignOut}><LogOut size={16} aria-hidden /> Sign out</button></div>
          </section>
          <CategoryManager categories={categoryNames} usage={categoryUsage} onAdd={addCategory} onRename={renameCategory} onDelete={deleteCategory} />
          <section className="settings-group wide-row" aria-labelledby="settings-data">
            <h2 id="settings-data">Data and privacy</h2>
            <p className="finance-muted">This prototype stores data in your browser without encryption. Do not enter bank credentials or sensitive financial information. Backups contain financial data in plain text. Import replaces this profile&apos;s accounts, transactions, budgets and goals, and clears its balance history.</p>
            <div className="settings-actions"><button className="button secondary" onClick={download}><Download size={16} aria-hidden /> Export backup</button><label className="button secondary"><Upload size={16} aria-hidden /> Import backup<input className="sr-only" type="file" accept="application/json,.json" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} /></label></div>
          </section>
          <section className="settings-group danger-zone wide-row" aria-labelledby="settings-danger">
            <h2 id="settings-danger">Erase data</h2>
            <p className="finance-muted">These actions permanently remove data from this browser and cannot be undone. You will be asked to confirm first.</p>
            <div className="settings-actions"><button className="button destructive" onClick={erase}><Trash2 size={16} aria-hidden /> Erase local financial data</button><button className="button destructive" onClick={eraseAll}><Trash2 size={16} aria-hidden /> Erase all local data</button></div>
          </section>
          </div>
          <div className="workflow-tracker" role="status" aria-live="polite"><div className="workflow-tracker-title"><span className="workflow-tracker-icon"><BarChart3 size={19} /></span><div><strong>Workflow activity</strong><small>GitHub Actions · read-only</small></div></div><div className="workflow-tracker-count"><strong>{workflowLoading ? "—" : workflowRuns?.completed ?? "Unavailable"}</strong><span>completed runs</span></div><div className="workflow-tracker-latest"><span className={`workflow-status-dot ${workflowRuns?.status ?? ""}`} /><div><small>Latest result</small><strong>{workflowLoading ? "Checking GitHub…" : workflowRuns ? `${workflowRuns.latest} · ${workflowRuns.status}` : "Could not load workflow status"}</strong></div></div></div>
        </section>
        </div>
      </main>
    </div>
    <nav className="mobile-nav finance-mobile-nav" aria-label="Mobile navigation">{mobileNav.map(({ id, label, icon: Icon }) => <a key={id} href={`#${id}`} aria-current={mobileActive === id ? "page" : undefined}><Icon size={20} aria-hidden />{label}</a>)}</nav>
    {accountEditor !== undefined && <AccountModal account={accountEditor ?? undefined} accounts={accounts} userId={session.userId} onClose={() => setAccountEditor(undefined)} onSave={saveAccount} />}
    {editor && <RecordModal record={editor} userId={session.userId} accounts={accounts} categories={categoryNames} onClose={() => setEditor(undefined)} onSave={saveRecord} />}
    {budgetEditor !== undefined && <BudgetModal budget={budgetEditor ?? undefined} userId={session.userId} categories={categoryNames} existingCategories={budgets.filter((budget) => budget.id !== budgetEditor?.id).map((budget) => budget.category)} onClose={() => setBudgetEditor(undefined)} onSave={saveBudget} />}
  </div>;
}

function TransactionRow({ item, onEdit, onDelete }: { item: Transaction; onEdit: () => void; onDelete?: () => void }) {
  const label = item.type === "payment" ? item.paymentSide === "incoming" ? "Payment received" : "Card payment" : item.type === "refund" ? "Refund" : item.type;
  const positive = item.type === "income" || item.type === "refund" || (item.type === "payment" && item.paymentSide === "incoming");
  const negative = item.type === "expense" || (item.type === "payment" && item.paymentSide === "outgoing");
  return <div className="finance-row"><div className="finance-icon" aria-hidden="true"><ArrowLeftRight size={17} /></div><div className="row-body"><strong>{item.description}</strong><small>{item.date} · {item.category} · {label}</small><div className="record-actions"><button onClick={onEdit} aria-label={`Details / edit, ${item.description}`}>Details / edit</button>{onDelete && <button className="danger-link" onClick={onDelete}>Delete</button>}</div></div><strong className={positive ? "positive" : negative ? "negative" : ""}>{positive ? "+" : negative ? "−" : ""}{currency.format(item.amount)}</strong></div>;
}
