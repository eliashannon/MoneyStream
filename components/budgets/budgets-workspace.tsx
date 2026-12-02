"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, CarFront, CircleDollarSign, House, Plane, Plus, ShoppingBag, Utensils } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { budgetOverview, budgetProgress } from "@/lib/budget";
import { currency } from "@/lib/finance";
import type { Account, Budget, Transaction } from "@/lib/types";

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function categoryIcon(category: string) {
  const value = category.toLocaleLowerCase();
  if (/home|housing|rent|mortgage/.test(value)) return House;
  if (/travel|vacation|flight/.test(value)) return Plane;
  if (/car|auto|vehicle|transport/.test(value)) return CarFront;
  if (/food|dining|restaurant|grocer/.test(value)) return Utensils;
  if (/shopping|retail/.test(value)) return ShoppingBag;
  return CircleDollarSign;
}

export function BudgetsWorkspace({ budgets, transactions, accounts, onAdd, onEdit, onDelete }: {
  budgets: Budget[];
  transactions: Transaction[];
  accounts: Account[];
  onAdd: () => void;
  onEdit: (budget: Budget) => void;
  onDelete: (budget: Budget) => void;
}) {
  const now = new Date();
  const thisMonth = monthKey(now);
  const title = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const progress = budgetProgress(budgets, transactions, thisMonth, accounts);
  const overview = budgetOverview(progress);

  return <section className="workspace budgets-workspace" id="budgets">
    <header className="page-head">
      <div><h1>Budgets</h1><p>Plan your spending and keep this month on track.</p></div>
      <div className="page-actions"><span className="dashboard-month">{title}</span><button className="button primary small" onClick={onAdd}><Plus size={16} aria-hidden /> Create budget</button></div>
    </header>
    <div className="metric-grid budget-metrics">
      <div className="metric"><span>Monthly budget</span><strong>{currency.format(overview.monthlyLimit)}</strong></div>
      <div className="metric"><span>Spent this month</span><strong>{currency.format(overview.spent)}</strong></div>
      <div className={`metric${overview.remaining < 0 ? " over-budget" : " featured"}`}><span>{overview.remaining < 0 ? "Over budget" : "Remaining"}</span><strong>{currency.format(Math.abs(overview.remaining))}{overview.remaining < 0 ? " over" : ""}</strong></div>
      <div className="metric"><span>Overall progress</span><strong>{overview.monthlyLimit ? `${Math.round(overview.percent)}%` : "—"}</strong></div>
    </div>
    {budgets.length > 0 && <div className="budget-overview-progress" aria-label={`${Math.round(overview.percent)} percent of monthly budget used`}>
      <div><span style={{ width: `${Math.min(100, overview.percent)}%` }} /></div>
      <p>{overview.overBudget ? `${overview.overBudget} ${overview.overBudget === 1 ? "category is" : "categories are"} over budget.` : `${currency.format(Math.max(0, overview.remaining))} remaining across ${budgets.length} ${budgets.length === 1 ? "budget" : "budgets"}.`}</p>
    </div>}
    {progress.length ? <div className="budget-card-grid">
      {progress.map((item) => {
        const Icon = categoryIcon(item.category);
        const over = item.remaining < 0;
        const near = !over && item.percent >= 80;
        const Trend = item.spent >= item.previousMonthSpent ? ArrowUpRight : ArrowDownRight;
        return <article className={`budget-card${over ? " over" : near ? " near" : ""}`} key={item.id}>
          <div className="budget-card-head"><span className="budget-icon"><Icon size={19} aria-hidden /></span><div className="budget-category"><h2>{item.category}</h2><span>{item.transactionCount} {item.transactionCount === 1 ? "expense" : "expenses"} this month</span></div><button className="text-button" onClick={() => onEdit(item)} aria-label={`Edit ${item.category} budget`}>Edit</button></div>
          <div className="budget-card-amounts"><strong>{currency.format(item.spent)}</strong><span>of {currency.format(item.monthlyLimit)}</span><b>{Math.round(item.percent)}%</b></div>
          <div className="progress budget-progress" role="progressbar" aria-label={`${item.category} budget used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(item.percent))}><span style={{ width: `${Math.min(100, item.percent)}%` }} /></div>
          <div className="budget-card-foot"><span className={over ? "negative" : near ? "warning-text" : ""}>{over ? `${currency.format(Math.abs(item.remaining))} over limit` : `${currency.format(item.remaining)} left`}</span><span className="budget-compare"><Trend size={14} aria-hidden /> Last month {currency.format(item.previousMonthSpent)}</span></div>
          {over && <p className="budget-alert" role="status">You’re over this category’s monthly limit.</p>}
          <div className="record-actions"><button onClick={() => onEdit(item)} aria-label={`Adjust ${item.category} budget`}>Adjust budget <ArrowRight size={14} aria-hidden /></button><button className="danger-link" onClick={() => onDelete(item)} aria-label={`Delete ${item.category} budget`}>Delete</button></div>
        </article>;
      })}
    </div> : <EmptyState icon={CircleDollarSign} title="No budgets yet" action={<button className="button primary small" onClick={onAdd}><Plus size={16} aria-hidden /> Create your first budget</button>}>Set monthly limits for categories like housing, food, and travel. Your existing expenses will be included automatically.</EmptyState>}
  </section>;
}
