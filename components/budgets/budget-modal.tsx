"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Budget } from "@/lib/types";
import { CUSTOM_CATEGORY_VALUE } from "@/lib/categories";

export function BudgetModal({ budget, userId, categories, existingCategories, onClose, onSave }: {
  budget?: Budget;
  userId: string;
  categories: string[];
  existingCategories: string[];
  onClose: () => void;
  onSave: (budget: Budget) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [categoryChoice, setCategoryChoice] = useState(budget?.category && categories.some((item) => item.toLocaleLowerCase() === budget.category.toLocaleLowerCase()) ? budget.category : budget?.category ? CUSTOM_CATEGORY_VALUE : "");
  const [customCategory, setCustomCategory] = useState(categoryChoice === CUSTOM_CATEGORY_VALUE ? budget?.category ?? "" : "");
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
    const name = (categoryChoice === CUSTOM_CATEGORY_VALUE ? customCategory : categoryChoice).trim();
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
        <div className="full"><label className="field-label" htmlFor="budget-category">Category</label><select id="budget-category" className="input" value={categoryChoice} onChange={(event) => setCategoryChoice(event.target.value)} required><option value="">Choose a category</option>{categories.map((item) => <option value={item} key={item}>{item}</option>)}<option value={CUSTOM_CATEGORY_VALUE}>Custom</option></select>{categoryChoice === CUSTOM_CATEGORY_VALUE && <input className="input category-custom-input" id="budget-custom-category" value={customCategory} onChange={(event) => setCustomCategory(event.target.value)} maxLength={60} placeholder="Enter a category" aria-label="Custom category" required />}</div>
        <div className="full"><label className="field-label" htmlFor="budget-limit">Monthly limit</label><div className="budget-amount-input"><span aria-hidden="true">$</span><input id="budget-limit" className="input" type="number" min="0.01" step="0.01" inputMode="decimal" value={monthlyLimit} onChange={(event) => setMonthlyLimit(event.target.value)} placeholder="0.00" required /></div></div>
      </div>
      {error && <div role="alert" className="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={requestClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? <><span className="button-spinner" aria-hidden="true" /> Saving...</> : budget ? "Save changes" : "Create budget"}</button></div>
    </form>
  </dialog>;
}
