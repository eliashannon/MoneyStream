"use client";

import { useState } from "react";
import { CreditCard, Landmark, PiggyBank, Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { currency, accountOverview, availableCredit, creditUtilization } from "@/lib/finance";
import { accountDisplay, accountTypeLabels } from "@/lib/account-labels";
import { currentCycleBalance } from "@/lib/credit-card";
import { suggestPaymentMatches, validateFinancialData } from "@/lib/financial-validation";
import type { Account, Transaction } from "@/lib/types";

export function AccountsWorkspace({ accounts, transactions, onAdd, onEdit, onDelete, onOpenTransaction, onMatchPayment, onUnmatchPayment }: {
  accounts: Account[];
  transactions: Transaction[];
  onAdd: () => void;
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
  onOpenTransaction: (transaction: Transaction) => void;
  onMatchPayment: (outgoingId: string, incomingId: string) => void;
  onUnmatchPayment: (transferId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const overview = accountOverview(accounts);
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const suggestions = suggestPaymentMatches(transactions, accounts).slice(0, 5);
  const issues = validateFinancialData(accounts, transactions);
  const term = search.trim().toLocaleLowerCase();
  const visible = accounts.filter((account) => (!type || account.type === type) && (!term || `${account.name} ${account.institution}`.toLocaleLowerCase().includes(term)));

  return <section className="workspace" id="accounts">
    <header className="page-head">
      <div><h1>Accounts</h1><p>Balances update with posted income and expenses, and can also be adjusted manually.</p></div>
      <div className="page-actions"><button className="button primary small" onClick={onAdd}><Plus size={16} aria-hidden /> Add account</button></div>
    </header>
    <div className="metric-grid">
      <div className="metric"><span>Checking</span><strong>{currency.format(overview.checking)}</strong></div>
      <div className="metric"><span>Savings</span><strong>{currency.format(overview.savings)}</strong></div>
      <div className="metric"><span>Credit card debt</span><strong>{currency.format(overview.credit)}</strong></div>
      <div className="metric featured"><span>Net position</span><strong>{currency.format(overview.netPosition)}</strong></div>
    </div>
    <p className="section-note">Net position includes all accounts selected for net position, including other assets and loans. Statement balances are not added to current card debt.</p>
    {(suggestions.length > 0 || issues.length > 0) && <section className="finance-panel" aria-labelledby="financial-review-title">
      <div className="finance-panel-head"><h2 id="financial-review-title">Financial review</h2></div>
      {issues.length > 0 && <div role="status" className="section-note">{issues.length} item{issues.length === 1 ? "" : "s"} need review. {issues.slice(0, 3).map((issue) => issue.message).join(" ")}</div>}
      {suggestions.map((suggestion) => {
        const outgoing = transactions.find((item) => item.id === suggestion.outgoingId);
        const incoming = transactions.find((item) => item.id === suggestion.incomingId);
        const source = outgoing?.accountId ? accountById.get(outgoing.accountId) : undefined;
        const card = incoming?.accountId ? accountById.get(incoming.accountId) : undefined;
        return <div className="finance-row" key={`${suggestion.outgoingId}:${suggestion.incomingId}`}>
          <div className="row-body"><strong>Possible card payment match · {currency.format(suggestion.amount)}</strong><small>{outgoing?.date} / {incoming?.date} · {source ? accountDisplay(source).title : "Unknown account"} → {card ? accountDisplay(card).title : "Unknown card"} · {suggestion.dateDifferenceDays} day difference</small></div>
          <button className="button secondary small" onClick={() => onMatchPayment(suggestion.outgoingId, suggestion.incomingId)}>Match</button>
        </div>;
      })}
    </section>}
    <section className="finance-panel" aria-labelledby="account-list-title">
      <div className="finance-panel-head"><h2 id="account-list-title"><Landmark size={20} aria-hidden /> All accounts</h2></div>
      <div className="account-filters"><label>Search accounts<input className="input" type="search" placeholder="Name or institution" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label>Account type<select className="input" value={type} onChange={(event) => setType(event.target.value)}><option value="">All account types</option>{Object.entries(accountTypeLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label></div>
      {visible.length ? visible.map((account) => <div className="finance-row account-workspace-row" key={account.id}>
        <span className="finance-icon" aria-hidden="true">{account.type === "credit" ? <CreditCard size={18} /> : account.type === "savings" ? <PiggyBank size={18} /> : <Landmark size={18} />}</span>
        <div className="row-body"><strong>{accountDisplay(account).title}</strong><small>{accountDisplay(account).subtitle}{account.includeInNetWorth === false ? " · Excluded from net position" : ""}</small>
          {account.type === "credit" && <small>Statement {currency.format(currentCycleBalance(account, transactions))}{account.creditLimit !== undefined ? ` · Limit ${currency.format(account.creditLimit)}` : ""}{availableCredit(account) !== undefined ? ` · Available ${currency.format(availableCredit(account)!)}` : ""}{creditUtilization(account) !== undefined ? ` · Utilization ${Math.round(creditUtilization(account)!)}%` : ""}{account.dueDate ? ` · Due ${account.dueDate}` : ""}</small>}
          {account.type === "credit" && <details className="account-payment-history">
            <summary>Payment history</summary>
            {transactions.filter((item) => item.type === "payment" && item.accountId === account.id && item.paymentSide === "incoming").sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10).map((payment) => {
              const fundingAccount = payment.toAccountId ? accountById.get(payment.toAccountId) : undefined;
              const fundingRecord = payment.linkedTransactionId ? transactions.find((item) => item.id === payment.linkedTransactionId) : undefined;
              return <div className="account-payment-row" key={payment.id}>
                <span>{payment.date} · {currency.format(payment.amount)} · {fundingAccount ? accountDisplay(fundingAccount).title : "Funding account unavailable"} · {payment.status ?? "Not recorded"}</span>
                <div className="record-actions"><button onClick={() => onOpenTransaction(payment)}>Open card record</button>{fundingRecord && <button onClick={() => onOpenTransaction(fundingRecord)}>Open funding record</button>}{payment.reconciled && payment.transferId && <button className="danger-link" onClick={() => { if (window.confirm("Unmatch these historical records? Their original dates, types, and balances will be restored.")) onUnmatchPayment(payment.transferId!); }}>Unmatch</button>}</div>
              </div>;
            })}
            {!transactions.some((item) => item.type === "payment" && item.accountId === account.id && item.paymentSide === "incoming") && <p className="muted">No linked payments recorded yet.</p>}
          </details>}
          <div className="record-actions"><button onClick={() => onEdit(account)} aria-label={`Details / edit, ${account.name}`}>Details / edit</button><button className="danger-link" onClick={() => onDelete(account)} aria-label={`Delete ${account.name}`}>Delete</button></div>
        </div>
        <strong>{account.type === "credit" ? "Full balance " : ""}{currency.format(account.balance)}</strong>
      </div>) : accounts.length
        ? <EmptyState icon={Search} title="No matching accounts." action={<button className="button secondary small" onClick={() => { setSearch(""); setType(""); }}>Clear filters</button>}>Try a different name, institution or account type.</EmptyState>
        : <EmptyState icon={Landmark} title="No accounts yet" action={<button className="button primary small" onClick={onAdd}><Plus size={16} aria-hidden /> Add account</button>}>Add your checking, savings and credit card accounts to see them together.</EmptyState>}
    </section>
  </section>;
}
