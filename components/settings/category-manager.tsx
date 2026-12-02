"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";

export function CategoryManager({ categories, usage, onAdd, onRename, onDelete }: {
  categories: string[];
  usage: Record<string, number>;
  onAdd: (name: string) => Promise<void>;
  onRename: (oldName: string, newName: string) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
}) {
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<string>();
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update categories.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="settings-group wide-row" aria-labelledby="settings-categories">
    <h2 id="settings-categories">Categories</h2>
    <p className="finance-muted">Choose from these categories when recording transactions. Rename updates matching transactions and budgets.</p>
    <form className="category-add-form" onSubmit={(event) => {
      event.preventDefault();
      const name = newName.trim();
      if (!name) return;
      void run(async () => { await onAdd(name); setNewName(""); });
    }}>
      <label className="sr-only" htmlFor="new-category">New category name</label>
      <input className="input" id="new-category" value={newName} maxLength={60} onChange={(event) => setNewName(event.target.value)} placeholder="Add a category" required />
      <button className="button primary small" disabled={busy || !newName.trim()}><Plus size={16} aria-hidden /> Add category</button>
    </form>
    {categories.length ? <ul className="category-manager-list">
      {categories.map((category) => <li key={category}>
        {editing === category
          ? <form className="category-edit-form" onSubmit={(event) => {
            event.preventDefault();
            const name = editName.trim();
            if (!name || name === category) { setEditing(undefined); return; }
            void run(async () => { await onRename(category, name); setEditing(undefined); });
          }}>
            <label className="sr-only" htmlFor={`edit-category-${categories.indexOf(category)}`}>Rename {category}</label>
            <input className="input" id={`edit-category-${categories.indexOf(category)}`} value={editName} maxLength={60} onChange={(event) => setEditName(event.target.value)} autoFocus required />
            <button type="submit" className="icon-button" disabled={busy} aria-label={`Save ${category}`}><Check size={17} aria-hidden /></button>
            <button type="button" className="icon-button" disabled={busy} onClick={() => setEditing(undefined)} aria-label={`Cancel renaming ${category}`}><X size={17} aria-hidden /></button>
          </form>
          : <>
            <span className="category-manager-name">{category}</span>
            <span className="category-manager-usage">{usage[category] ?? 0} in use</span>
            <div className="category-manager-actions">
              <button type="button" className="icon-button" disabled={busy} onClick={() => { setEditing(category); setEditName(category); setError(""); }} aria-label={`Rename ${category}`}><Pencil size={16} aria-hidden /></button>
              <button type="button" className="icon-button danger-link" disabled={busy || (usage[category] ?? 0) > 0} title={(usage[category] ?? 0) > 0 ? "Rename this category to keep its transaction and budget history." : undefined} onClick={() => void run(() => onDelete(category))} aria-label={`Delete ${category}`}><Trash2 size={16} aria-hidden /></button>
            </div>
          </>}
      </li>)}
    </ul> : <p className="category-manager-empty">No categories yet. Add one above or choose Custom while recording a transaction.</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </section>;
}
