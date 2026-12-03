"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Account, Goal, Transaction } from "@/lib/types";
import { accountPickerLabel } from "@/lib/account-labels";
import { CUSTOM_CATEGORY_VALUE } from "@/lib/categories";

type Props = {
  userId: string;
  accounts: Account[];
  categories: string[];
  record: { kind: "goal"; value?: Goal } | { kind: "transaction"; value?: Transaction };
  onClose: () => void;
  onSave: (record: Goal | Transaction) => Promise<void>;
};

export function RecordModal({ userId, accounts, categories, record, onClose, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [transactionType, setTransactionType] = useState<Transaction["type"]>(record.kind === "transaction" ? record.value?.type ?? "expense" : "expense");
  const [formAccountId, setFormAccountId] = useState(record.kind === "transaction" ? record.value?.accountId ?? "" : "");
  const [formToAccountId, setFormToAccountId] = useState(record.kind === "transaction" ? record.value?.toAccountId ?? "" : "");
  const initialCategory = record.kind === "transaction" ? record.value?.category ?? "" : "";
  const [categoryChoice, setCategoryChoice] = useState(initialCategory && categories.some((item) => item.toLocaleLowerCase() === initialCategory.toLocaleLowerCase()) ? initialCategory : initialCategory ? CUSTOM_CATEGORY_VALUE : "");
  const [customCategory, setCustomCategory] = useState(categoryChoice === CUSTOM_CATEGORY_VALUE ? initialCategory : "");
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  function requestClose() {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    onClose();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const amount = Number(data.get("amount"));
    const second = Number(data.get("second"));
    const name = String(data.get("name") ?? "").trim();
    const monthlyTarget = String(data.get("monthlyTarget") ?? "").trim();
    const type = String(data.get("type") ?? (record.kind === "transaction" ? record.value?.type : undefined) ?? "expense") as Transaction["type"];
    const formAccountIdValue = String(data.get("accountId") || "") || undefined;
    const formToAccountIdValue = String(data.get("toAccountId") || "") || undefined;
    const accountId = record.kind === "transaction" && record.value?.paymentSide === "incoming" ? formToAccountIdValue : formAccountIdValue;
    const toAccountId = record.kind === "transaction" && record.value?.paymentSide === "incoming" ? formAccountIdValue : formToAccountIdValue;
    const category = String(data.get("category") ?? "") === CUSTOM_CATEGORY_VALUE
      ? String(data.get("customCategory") ?? "").trim()
      : String(data.get("category") ?? "").trim();
    if (!name || !Number.isFinite(amount) || amount < 0 || (record.kind === "goal" && (!Number.isFinite(second) || second <= 0 || (monthlyTarget !== "" && (!Number.isFinite(Number(monthlyTarget)) || Number(monthlyTarget) < 0))))) {
      setError("Enter a name and valid amounts. Goal targets must be greater than zero.");
      return;
    }
    if (record.kind === "transaction" && !category) {
      setError("Choose a category or enter a custom category.");
      return;
    }
    if (record.kind === "transaction" && type === "payment") {
      const source = accounts.find((account) => account.id === accountId);
      const destination = accounts.find((account) => account.id === toAccountId);
      if ((source?.type !== "checking" && source?.type !== "savings") || destination?.type !== "credit") {
        setError("Choose a checking or savings account and a credit card for this payment.");
        return;
      }
    }
    if (record.kind === "transaction" && type === "transfer") {
      const source = accounts.find((account) => account.id === formAccountIdValue);
      const destination = accounts.find((account) => account.id === formToAccountIdValue);
      if ((source?.type !== "checking" && source?.type !== "savings") || (destination?.type !== "checking" && destination?.type !== "savings") || source?.id === destination?.id) {
        setError("Choose different checking or savings accounts for this transfer.");
        return;
      }
    }
    const id = record.value?.id ?? crypto.randomUUID();
    const result: Goal | Transaction = record.kind === "goal"
      ? { id, userId, name, current: amount, target: second, description: String(data.get("description") ?? "").trim() || undefined, category: String(data.get("goalCategory") ?? "").trim() || undefined, targetDate: String(data.get("targetDate") ?? "") || undefined, monthlyTarget: monthlyTarget ? Number(monthlyTarget) : undefined, paused: data.get("paused") === "on" }
      : { id, userId, description: name, amount, category, type, date: String(data.get("date")), accountId: formAccountIdValue, toAccountId: formToAccountIdValue, sourceTransactionId: record.value?.sourceTransactionId, transferId: record.value?.transferId, paymentSide: record.value?.paymentSide, generatedOriginDate: record.value?.generatedOriginDate, notes: String(data.get("notes") ?? "").trim() || undefined, recurring: data.get("recurring") === "on", status: record.value?.generatedOriginDate ? record.value.status : String(data.get("status") || "") as Transaction["status"] || undefined };
    setSaving(true);
    setError("");
    try { await onSave(result); } catch { setError("Could not save this record. Check your browser storage and try again."); }
    finally { setSaving(false); }
  }

  return <dialog ref={dialog} className="modal" onCancel={(event) => { event.preventDefault(); requestClose(); }} aria-labelledby="record-title">
    <div className="modal-head"><div><h2 id="record-title">{record.value ? "Edit" : "Add"} {record.kind}</h2><p className="muted">Saved locally in this browser.</p></div><button type="button" className="icon-button" onClick={requestClose} aria-label="Close"><X size={20} /></button></div>
    <form onSubmit={submit} onChange={() => setDirty(true)}>
      <div className="form-grid">
        <div className="full"><label className="field-label" htmlFor="record-name">{record.kind === "goal" ? "Goal name" : "Description"}</label><input className="input" id="record-name" name="name" required defaultValue={record.kind === "goal" ? record.value?.name : record.value?.description} /></div>
        <div><label className="field-label" htmlFor="record-amount">{record.kind === "goal" ? "Current amount" : "Amount"}</label><input className="input" id="record-amount" name="amount" type="number" min="0" step="0.01" required defaultValue={record.kind === "goal" ? record.value?.current ?? 0 : record.value?.amount} /></div>
        {record.kind === "goal" ? <>
          <div><label className="field-label" htmlFor="record-target">Target amount</label><input className="input" id="record-target" name="second" type="number" min="0.01" step="0.01" required defaultValue={record.value?.target} /></div>
          <div className="full"><label className="field-label" htmlFor="goal-description">Description <span>optional</span></label><textarea className="input textarea" id="goal-description" name="description" defaultValue={record.value?.description} /></div>
          <div><label className="field-label" htmlFor="goal-category">Category <span>optional</span></label><input className="input" id="goal-category" name="goalCategory" defaultValue={record.value?.category} /></div>
          <div><label className="field-label" htmlFor="goal-date">Target date <span>optional</span></label><input className="input" id="goal-date" name="targetDate" type="date" defaultValue={record.value?.targetDate} /></div>
          <div><label className="field-label" htmlFor="goal-monthly">Monthly contribution target <span>optional</span></label><input className="input" id="goal-monthly" name="monthlyTarget" type="number" min="0" step="0.01" defaultValue={record.value?.monthlyTarget} /></div>
          <label className="check-row"><input type="checkbox" name="paused" defaultChecked={record.value?.paused} /> Pause this goal</label>
        </> : <>
          <div><label className="field-label" htmlFor="record-type">Type</label><select className="input" id="record-type" name="type" value={transactionType} disabled={record.kind === "transaction" && record.value?.type === "payment"} onChange={(event) => setTransactionType(event.target.value as Transaction["type"])}><option value="expense">Expense</option><option value="income">Income</option><option value="refund">Refund</option><option value="transfer">Transfer</option><option value="payment">Credit card payment</option></select></div>
          <div><label className="field-label" htmlFor="record-category">Category</label><select className="input" id="record-category" name="category" value={categoryChoice} onChange={(event) => setCategoryChoice(event.target.value)} required><option value="">Choose a category</option>{categories.map((category) => <option value={category} key={category}>{category}</option>)}<option value={CUSTOM_CATEGORY_VALUE}>Custom</option></select>{categoryChoice === CUSTOM_CATEGORY_VALUE && <input className="input category-custom-input" id="record-custom-category" name="customCategory" value={customCategory} onChange={(event) => setCustomCategory(event.target.value)} maxLength={60} placeholder="Enter a category" aria-label="Custom category" required />}</div>
          <div><label className="field-label" htmlFor="record-date">{record.value?.generatedOriginDate ? "Posting date" : "Date"}</label><input className="input" id="record-date" name="date" type="date" required readOnly={Boolean(record.value?.generatedOriginDate)} defaultValue={record.value?.date ?? new Date().toLocaleDateString("en-CA")} />{record.value?.generatedOriginDate && <p className="muted">Generated from {record.value.generatedOriginDate}.</p>}</div>
          <div><label className="field-label" htmlFor="record-account">{transactionType === "payment" ? (record.value?.paymentSide === "incoming" ? "Credit card" : "Pay from account") : transactionType === "transfer" ? "Transfer from" : "Account"} {transactionType !== "payment" && transactionType !== "transfer" && <span>optional</span>}</label><select className="input" id="record-account" name="accountId" value={formAccountId} onChange={(event) => setFormAccountId(event.target.value)} required={transactionType === "payment" || transactionType === "transfer"}><option value="">None</option>{accounts.filter((account) => transactionType === "payment" ? (record.value?.paymentSide === "incoming" ? account.type === "credit" : account.type === "checking" || account.type === "savings") : transactionType !== "transfer" || account.type === "checking" || account.type === "savings").map((account) => <option value={account.id} key={account.id}>{accountPickerLabel(account)}</option>)}</select></div>
          {(transactionType === "payment" || transactionType === "transfer") && <div><label className="field-label" htmlFor="record-to-account">{transactionType === "payment" ? (record.value?.paymentSide === "incoming" ? "Funding account" : "Pay credit card") : "Transfer to"}</label><select className="input" id="record-to-account" name="toAccountId" value={formToAccountId} onChange={(event) => { const selectedId = event.target.value; setFormToAccountId(selectedId); const selected = accounts.find((account) => account.id === selectedId); if (transactionType === "payment" && record.value?.paymentSide !== "incoming" && !formAccountId && selected?.type === "credit" && selected.paymentAccountId) setFormAccountId(selected.paymentAccountId); }} required><option value="">Choose an account</option>{accounts.filter((account) => transactionType === "payment" ? (record.value?.paymentSide === "incoming" ? account.type === "checking" || account.type === "savings" : account.type === "credit") : account.type === "checking" || account.type === "savings").map((account) => <option value={account.id} key={account.id}>{accountPickerLabel(account)}</option>)}</select></div>}
          <div><label className="field-label" htmlFor="record-status">Status</label><select className="input" id="record-status" name="status" disabled={Boolean(record.value?.generatedOriginDate)} defaultValue={record.value ? record.value.status ?? "" : "posted"}><option value="">Not recorded</option><option value="scheduled">Scheduled</option><option value="pending">Pending</option><option value="posted">Posted</option><option value="failed">Failed</option><option value="canceled">Canceled</option></select></div>
          <label className="check-row"><input type="checkbox" name="recurring" defaultChecked={record.value?.recurring} /> Recurring transaction</label>
          <div className="full"><label className="field-label" htmlFor="record-notes">Notes <span>optional</span></label><textarea className="input textarea" id="record-notes" name="notes" defaultValue={record.value?.notes} /></div>
          <p className="form-note full">Posted income and expenses update the selected account. Posted card payments reduce checking or savings and the linked card balance.</p>
        </>}
      </div>
      {error && <div role="alert" className="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={requestClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? <><span className="button-spinner" aria-hidden="true" /> Saving...</> : "Save"}</button></div>
    </form>
  </dialog>;
}
