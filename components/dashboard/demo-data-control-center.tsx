"use client";

import { ArrowDownLeft, ArrowRight, ArrowUpRight, CircleDollarSign } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { currency } from "@/lib/finance";
import type { Transaction } from "@/lib/types";

type Props = {
  transactions: Transaction[];
};

const transactionDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

export function DemoDataControlCenter({ transactions }: Props) {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const sections = [
    { type: "income", title: "Income", description: "Money coming into the demo account.", icon: ArrowDownLeft, amountClass: "demo-manager-income" },
    { type: "expense", title: "Expenses", description: "Spending recorded in the demo account.", icon: ArrowUpRight, amountClass: "demo-manager-expense" },
  ] as const;

  return <section className="workspace demo-manager-workspace">
    <header className="page-head demo-manager-heading">
      <div>
        <a className="demo-manager-back" href="#settings">Settings <ArrowRight size={14} aria-hidden /> Demo account</a>
        <h1>Demo Account Manager</h1>
        <p>Review the demo account&apos;s income and expenses. More account sections can be added here later.</p>
      </div>
      <span className="demo-manager-badge"><i aria-hidden="true" /> DEMO ACCOUNT</span>
    </header>
    <div className="demo-manager-sections">
      {sections.map(({ type, title, description, icon: Icon, amountClass }) => {
        const records = transactions
          .filter((item) => item.type === type)
          .sort((left, right) => right.date.localeCompare(left.date));
        const monthlyTotal = records
          .filter((item) => item.date.slice(0, 7) === month)
          .reduce((total, item) => total + item.amount, 0);

        return <section className="finance-panel demo-manager-panel" key={type} aria-labelledby={`demo-manager-${type}`}>
          <div className="finance-panel-head demo-manager-panel-head">
            <div>
              <h2 id={`demo-manager-${type}`}><span className={`demo-manager-icon ${amountClass}`}><Icon size={19} aria-hidden /></span>{title}</h2>
              <p className="panel-sub">{description}</p>
            </div>
            <div className={`demo-manager-total ${amountClass}`}>
              <span>This month</span>
              <strong>{currency.format(monthlyTotal)}</strong>
            </div>
          </div>
          <div className="demo-manager-records">
            {records.length ? records.slice(0, 6).map((item) => <div className="demo-manager-record" key={item.id}>
              <span className="demo-manager-record-icon"><CircleDollarSign size={17} aria-hidden /></span>
              <span className="demo-manager-record-copy"><strong>{item.description}</strong><small>{item.category} · {transactionDate.format(new Date(`${item.date}T00:00:00`))}</small></span>
              <strong className={amountClass}>{currency.format(item.amount)}</strong>
            </div>) : <EmptyState compact icon={Icon} title={`No ${title.toLowerCase()} yet`}>Demo {title.toLowerCase()} will appear here.</EmptyState>}
          </div>
          {records.length > 6 && <p className="demo-manager-footnote">Showing the 6 most recent of {records.length} {title.toLowerCase()}.</p>}
        </section>;
      })}
    </div>
  </section>;
}
