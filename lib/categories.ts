export const DEFAULT_CATEGORIES = [
  "Salary",
  "Housing",
  "Utilities",
  "Groceries",
  "Gas",
  "Car Payments",
  "Insurance",
  "Health",
  "Other",
] as const;

export const CUSTOM_CATEGORY_VALUE = "__moneystream_custom_category__";

export function uniqueCategoryNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const rawName of names) {
    const name = rawName.trim();
    const key = name.toLocaleLowerCase();
    if (!name || name === CUSTOM_CATEGORY_VALUE || seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }

  return result;
}

export function addCategoryName(names: readonly string[], rawName: string): string[] {
  const name = rawName.trim();
  if (!name || name.length > 60) throw new Error("Enter a category name up to 60 characters.");
  if (uniqueCategoryNames(names).some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    throw new Error("A category with that name already exists.");
  }
  return [...uniqueCategoryNames(names), name];
}

export function renameCategoryName(names: readonly string[], oldName: string, rawName: string): string[] {
  const name = rawName.trim();
  if (!name || name.length > 60) throw new Error("Enter a category name up to 60 characters.");
  const next = uniqueCategoryNames(names);
  const index = next.findIndex((item) => item.toLocaleLowerCase() === oldName.toLocaleLowerCase());
  if (index < 0) throw new Error("That category is no longer available.");
  if (next.some((item, position) => position !== index && item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    throw new Error("A category with that name already exists.");
  }
  next[index] = name;
  return next;
}

export function deleteCategoryName(names: readonly string[], name: string): string[] {
  const next = uniqueCategoryNames(names);
  if (!next.some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    throw new Error("That category is no longer available.");
  }
  return next.filter((item) => item.toLocaleLowerCase() !== name.toLocaleLowerCase());
}
