"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { currency } from "@/lib/finance";
import { transactionBalanceDelta } from "@/lib/transaction-balance";
import { generateTransactionDates, type TransactionFrequency } from "@/lib/transaction-generator";
import { generateCardAutopayments } from "@/lib/credit-card";
import { accountPickerLabel } from "@/lib/account-labels";
import { CUSTOM_CATEGORY_VALUE } from "@/lib/categories";
import type { Account, Transaction } from "@/lib/types";

type Props = {
  userId: string;
  accounts: Account[];
  categories: string[];
  onClose: () => void;
  onGenerate: (transactions: Transaction[]) => Promise<void>;
};

function localDateValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function GenerateTransactionsModal({ userId, accounts, categories, onClose, onGenerate }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const today = localDateValue(new Date());
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<Transaction["type"]>("expense");
  const [category, setCategory] = useState("");
  const [categoryChoice, setCategoryChoice] = useState("");
  const [status, setStatus] = useState<Transaction["status"] | "">("posted");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [frequency, setFrequency] = useState<TransactionFrequency>("monthly");
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  const schedule = useMemo(() => {
    try {
      return { dates: generateTransactionDates(startDate, endDate, frequency), error: "" };
    } catch (reason) {
      return { dates: [], error: reason instanceof Error ? reason.message : "Could not create this schedule." };
    }
  }, [startDate, endDate, frequency]);
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const parsedAmount = Number(amount);
  const generatedTotal = Number.isFinite(parsedAmount) ? parsedAmount * schedule.dates.length : 0;
  const previewTransactions = useMemo(() => schedule.dates.map((date, index) => ({
    id: `preview-${index}`,
    userId,
    description,
    amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
    type,
    category: categoryChoice === CUSTOM_CATEGORY_VALUE ? category.trim() : categoryChoice,
    status: status || undefined,
    accountId: accountId || undefined,
    toAccountId: toAccountId || undefined,
    date,
    recurring: true,
  } satisfies Transaction)), [schedule.dates, userId, description, parsedAmount, type, categoryChoice, category, status, accountId, toAccountId]);
  const previewPayments = useMemo(() => generateCardAutopayments(previewTransactions, accounts, (index => `preview-payment-${index}`)), [previewTransactions, accounts]);
  const balanceDeltaCents = selectedAccount
    ? [...previewTransactions, ...previewPayments].reduce((total, item) => total + Math.round(transactionBalanceDelta(item, selectedAccount) * 100), 0)
    : 0;
  const projectedBalance = selectedAccount
    ? (Math.round(selectedAccount.balance * 100) + balanceDeltaCents) / 100
    : undefined;
  const linkedPaymentAccount = selectedAccount?.type === "credit" && selectedAccount.paymentAccountId
    ? accounts.find((account) => account.id === selectedAccount.paymentAccountId)
    : undefined;

  function requestClose() {
    if (generating) return;
    if (dirty && !window.confirm("Discard your unsaved transaction schedule?")) return;
    onClose();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedAmount = Number(amount);
    const selectedCategory = categoryChoice === CUSTOM_CATEGORY_VALUE ? category.trim() : categoryChoice;
    if (!description.trim() || !selectedCategory || !Number.isFinite(parsedAmount) || parsedAmount < 0 || !accounts.some((account) => account.id === accountId)) {
      setError("Enter a description, valid amount, category, and account.");
      return;
    }
    if (type === "payment") {
      const source = accounts.find((account) => account.id === accountId);
      const destination = accounts.find((account) => account.id === toAccountId);
      if ((source?.type !== "checking" && source?.type !== "savings") || destination?.type !== "credit") {
        setError("Choose a checking or savings account and a credit card for each payment.");
        return;
      }
    }
    if (type === "transfer") {
      const source = accounts.find((account) => account.id === accountId);
      const destination = accounts.find((account) => account.id === toAccountId);
      if ((source?.type !== "checking" && source?.type !== "savings") || (destination?.type !== "checking" && destination?.type !== "savings") || source?.id === destination?.id) {
        setError("Choose different checking or savings accounts for each transfer.");
        return;
      }
    }
    if (schedule.error || !schedule.dates.length) {
      setError(schedule.error || "Choose a date range that includes at least one transaction.");
      return;
    }

    const transactions: Transaction[] = schedule.dates.map((date) => ({
      id: crypto.randomUUID(),
      userId,
      description: description.trim(),
      amount: parsedAmount,
      type,
      category: selectedCategory,
      status: status || undefined,
      accountId,
      toAccountId: type === "payment" || type === "transfer" ? toAccountId : undefined,
      date,
      recurring: true,
    }));

    setGenerating(true);
    setError("");
    try {
      await onGenerate(transactions);
      setDirty(false);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not generate transactions. Check your browser storage and try again.");
    } finally {
      setGenerating(false);
    }
  }

  return <dialog ref={dialog} className="modal" onCancel={(event) => { event.preventDefault(); requestClose(); }} aria-labelledby="generate-transactions-title">
    <div className="modal-head"><div><h2 id="generate-transactions-title">Generate Transactions</h2><p className="muted">Create a recurring set of transactions in one step.</p></div><button type="button" className="icon-button" onClick={requestClose} aria-label="Close"><X size={20} /></button></div>
    <form onSubmit={(event) => void submit(event)} onChange={() => setDirty(true)}>
      <div className="form-grid">
        <div className="full"><label className="field-label" htmlFor="generated-description">Description</label><input className="input" id="generated-description" value={description} onChange={(event) => setDescription(event.target.value)} required /></div>
        <div><label className="field-label" htmlFor="generated-amount">Amount</label><input className="input" id="generated-amount" type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required /></div>
        <div><label className="field-label" htmlFor="generated-type">Type</label><select className="input" id="generated-type" value={type} onChange={(event) => setType(event.target.value as Transaction["type"])}><option value="expense">Expense</option><option value="income">Income</option><option value="refund">Refund</option><option value="transfer">Transfer</option><option value="payment">Credit card payment</option></select></div>
        <div><label className="field-label" htmlFor="generated-category">Category</label><select className="input" id="generated-category" value={categoryChoice} onChange={(event) => setCategoryChoice(event.target.value)} required><option value="">Choose a category</option>{categories.map((name) => <option value={name} key={name}>{name}</option>)}<option value={CUSTOM_CATEGORY_VALUE}>Custom</option></select>{categoryChoice === CUSTOM_CATEGORY_VALUE && <input className="input category-custom-input" id="generated-custom-category" value={category} onChange={(event) => setCategory(event.target.value)} maxLength={60} placeholder="Enter a category" aria-label="Custom category" required />}</div>
        <div><label className="field-label" htmlFor="generated-status">Status</label><select className="input" id="generated-status" value={status} onChange={(event) => setStatus(event.target.value as Transaction["status"] | "")}><option value="">Not recorded</option><option value="scheduled">Scheduled</option><option value="pending">Pending</option><option value="posted">Posted</option><option value="failed">Failed</option><option value="canceled">Canceled</option></select></div>
        <div><label className="field-label" htmlFor="generated-account">{type === "payment" ? "Pay from account" : type === "transfer" ? "Transfer from" : "Account"}</label><select className="input" id="generated-account" value={accountId} onChange={(event) => setAccountId(event.target.value)} required disabled={!accounts.length}><option value="">Choose an account</option>{accounts.filter((account) => type !== "payment" && type !== "transfer" || account.type === "checking" || account.type === "savings").map((account) => <option value={account.id} key={account.id}>{accountPickerLabel(account)}</option>)}</select></div>
        {(type === "payment" || type === "transfer") && <div><label className="field-label" htmlFor="generated-to-account">{type === "payment" ? "Pay credit card" : "Transfer to"}</label><select className="input" id="generated-to-account" value={toAccountId} onChange={(event) => setToAccountId(event.target.value)} required><option value="">Choose an account</option>{accounts.filter((account) => type === "payment" ? account.type === "credit" : account.type === "checking" || account.type === "savings").map((account) => <option value={account.id} key={account.id}>{accountPickerLabel(account)}</option>)}</select></div>}

        <fieldset className="generate-schedule full">
          <legend>Schedule</legend>
          <div className="generate-schedule-grid">
            <div><label className="field-label" htmlFor="generated-start-date">From</label><input className="input" id="generated-start-date" type="date" value={startDate} aria-invalid={Boolean(schedule.error) || undefined} onChange={(event) => setStartDate(event.target.value)} required /></div>
            <div><label className="field-label" htmlFor="generated-end-date">To</label><input className="input" id="generated-end-date" type="date" min={startDate || undefined} value={endDate} aria-invalid={Boolean(schedule.error) || undefined} onChange={(event) => setEndDate(event.target.value)} required /></div>
            <div><label className="field-label" htmlFor="generated-frequency">How often</label><select className="input" id="generated-frequency" value={frequency} onChange={(event) => setFrequency(event.target.value as TransactionFrequency)}><option value="weekly">Weekly</option><option value="biweekly">Bi-weekly</option><option value="monthly">Monthly</option><option value="annually">Annually</option></select></div>
          </div>
          {schedule.error
            ? <p role="alert" className="field-error generate-schedule-message">{schedule.error}</p>
            : <p className="form-note generate-schedule-message" aria-live="polite">{schedule.dates.length} transaction{schedule.dates.length === 1 ? "" : "s"} · {currency.format(generatedTotal)} total. {projectedBalance === undefined ? "Choose an account to preview its balance." : <>Estimated account balance: {currency.format(projectedBalance)} ({balanceDeltaCents >= 0 ? "+" : "−"}{currency.format(Math.abs(balanceDeltaCents) / 100)} impact).</>} {linkedPaymentAccount && previewPayments.length > 0 && <> {previewPayments.length} card payment{previewPayments.length === 1 ? "" : "s"} scheduled from {accountPickerLabel(linkedPaymentAccount)}. Scheduled payments do not change posted balances until marked posted.</>}</p>}
        </fieldset>
      </div>
      {!accounts.length && <div role="alert" className="alert">Add an account before generating transactions.</div>}
      {error && <div role="alert" className="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={requestClose} disabled={generating}>Cancel</button><button className="button primary" disabled={generating || !accounts.length || Boolean(schedule.error) || schedule.dates.length === 0}>{generating ? <><span className="button-spinner" aria-hidden="true" /> Generating...</> : <><Sparkles size={16} aria-hidden /> Generate {schedule.dates.length ? `${schedule.dates.length} Transaction${schedule.dates.length === 1 ? "" : "s"}` : "Transactions"}</>}</button></div>
    </form>
  </dialog>;
}
