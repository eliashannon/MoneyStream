"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Budget } from "@/lib/types";

export function BudgetModal({ budget, userId, suggestions, existingCategories, onClose, onSave }: {
  budget?: Budget;
  userId: string;
  suggestions: string[];
  existingCategories: string[];
  onClose: () => void;
  onSave: (budget: Budget) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [category, setCategory] = useState(budget?.category ?? "");
  const [monthlyLimit, setMonthlyLimit] = useState(budget ? String(budget.monthlyLimit) : "");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  function requestClose() {
    if (dirty && !window.confirm("Discard your unsaved budget changes?")) return;
    onClose();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = category.trim();
    const amount = Number(monthlyLimit);
    if (!name || !Number.isFinite(amount) || amount <= 0) {
      setError("Enter a category and a monthly limit greater than zero.");
      return;
    }
    if (existingCategories.some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setError("A budget already exists for this category.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSave({
        id: budget?.id ?? crypto.randomUUID(),
        userId,
        category: name,
        monthlyLimit: Math.round(amount * 100) / 100,
        createdAt: budget?.createdAt ?? new Date().toISOString(),
      });
    } catch {
      setError("Could not save this budget. Check your browser storage and try again.");
    } finally {
      setSaving(false);
    }
  }

  return <dialog ref={dialog} className="modal" aria-labelledby="budget-title" onCancel={(event) => { event.preventDefault(); requestClose(); }}>
    <div className="modal-head"><div><div className="form-kicker">MONTHLY PLAN</div><h2 id="budget-title">{budget ? "Edit budget" : "Create a budget"}</h2><p className="muted">Budgets track expenses without changing account balances.</p></div><button type="button" className="icon-button" onClick={requestClose} aria-label="Close"><X size={20} /></button></div>
    <form onSubmit={submit} onChange={() => setDirty(true)}>
      <div className="form-grid">
        <div className="full"><label className="field-label" htmlFor="budget-category">Category</label><input id="budget-category" className="input" list="budget-categories" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="e.g. Housing" required /><datalist id="budget-categories">{suggestions.map((item) => <option value={item} key={item} />)}</datalist></div>
        <div className="full"><label className="field-label" htmlFor="budget-limit">Monthly limit</label><div className="budget-amount-input"><span aria-hidden="true">$</span><input id="budget-limit" className="input" type="number" min="0.01" step="0.01" inputMode="decimal" value={monthlyLimit} onChange={(event) => setMonthlyLimit(event.target.value)} placeholder="0.00" required /></div></div>
      </div>
      {error && <div role="alert" className="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={requestClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? <><span className="button-spinner" aria-hidden="true" /> Saving...</> : budget ? "Save changes" : "Create budget"}</button></div>
    </form>
  </dialog>;
}
