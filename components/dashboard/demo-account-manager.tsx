"use client";

import { ArrowRight, Plus, Repeat } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { currency } from "@/lib/finance";
import type { Account, Transaction } from "@/lib/types";

type Props = {
  accounts: Account[];
  transactions: Transaction[];
  onAdd: () => void;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
};

export function DemoAccountManager({ accounts, transactions, onAdd, onEdit, onDelete }: Props) {
  const recurringTransactions = transactions
    .filter((transaction) => transaction.recurring === true)
    .sort((left, right) => right.date.localeCompare(left.date));
  const accountsById = new Map(accounts.map((account) => [account.id, account]));

  return <section className="workspace demo-manager-workspace">
    <header className="page-head demo-manager-heading">
      <div>
        <a className="demo-manager-back" href="#settings">Settings <ArrowRight size={14} aria-hidden /> Demo account</a>
        <h1>Demo Account Manager</h1>
        <p>Manage recurring transactions for the demo account.</p>
      </div>
      <span className="demo-manager-badge"><i aria-hidden="true" /> DEMO ACCOUNT</span>
    </header>
    <section className="finance-panel demo-manager-panel" aria-labelledby="demo-manager-recurring">
      <div className="finance-panel-head demo-manager-panel-head">
        <h2 id="demo-manager-recurring"><Repeat size={20} aria-hidden /> Recurring Transactions</h2>
        <button type="button" className="button primary small" onClick={onAdd}><Plus size={16} aria-hidden /> Add recurring transaction</button>
      </div>
      {recurringTransactions.length ? <div className="transaction-table-wrap">
        <table className="transaction-table">
          <caption className="sr-only">Recurring transactions on the demo account</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Account</th><th scope="col">Category</th><th scope="col">Type</th><th scope="col" className="num">Amount</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{recurringTransactions.map((transaction) => <tr key={transaction.id}>
            <td data-label="Date">{transaction.date}</td>
            <td data-label="Description"><span>{transaction.description}</span><span className="badge plain transaction-recurring">Recurring</span></td>
            <td data-label="Account">{transaction.accountId ? accountsById.get(transaction.accountId)?.name ?? "Unavailable" : "None"}</td>
            <td data-label="Category">{transaction.category}</td>
            <td data-label="Type">{transaction.type === "payment" ? "Card payment" : transaction.type}</td>
            <td data-label="Amount" className={`num ${transaction.type === "income" ? "positive" : transaction.type === "expense" ? "negative" : ""}`}>
              {transaction.type === "income" ? "+" : transaction.type === "expense" ? "−" : ""}{currency.format(transaction.amount)}
            </td>
            <td data-label="Status"><span className={`badge ${transaction.status === "posted" ? "success" : transaction.status === "pending" ? "warning" : ""}`}>
              {transaction.status === "posted" ? "Posted" : transaction.status === "pending" ? "Pending" : "Not recorded"}
            </span></td>
            <td data-label="Actions"><div className="record-actions">
              <button type="button" onClick={() => onEdit(transaction)} aria-label={`Details / edit, ${transaction.description}`}>Details / edit</button>
              <button type="button" className="danger-link" onClick={() => onDelete(transaction)} aria-label={`Delete ${transaction.description}`}>Delete</button>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState icon={Repeat} title="No recurring transactions yet" action={<button type="button" className="button primary small" onClick={onAdd}><Plus size={16} aria-hidden /> Add recurring transaction</button>}>
        Add one to start managing recurring activity on this account.
      </EmptyState>}
    </section>
  </section>;
}
