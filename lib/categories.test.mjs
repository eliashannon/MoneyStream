import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  addCategoryName,
  CUSTOM_CATEGORY_VALUE,
  DEFAULT_CATEGORIES,
  deleteCategoryName,
  renameCategoryName,
  uniqueCategoryNames,
} from "./categories.ts";

test("the built-in category menu uses the requested defaults", () => {
  assert.deepEqual(DEFAULT_CATEGORIES, [
    "Salary", "Housing", "Utilities", "Groceries", "Gas",
    "Car Payments", "Insurance", "Health", "Other",
  ]);
});

test("category names are trimmed, unique, and never store the Custom menu option", () => {
  assert.deepEqual(uniqueCategoryNames([" Food ", "food", CUSTOM_CATEGORY_VALUE, "Travel"]), ["Food", "Travel"]);
});

test("categories can be added, renamed, and removed without duplicates", () => {
  const added = addCategoryName(DEFAULT_CATEGORIES, "Travel");
  assert.ok(added.includes("Travel"));
  assert.throws(() => addCategoryName(added, " travel "), /already exists/);
  const renamed = renameCategoryName(added, "Travel", "Trips");
  assert.ok(renamed.includes("Trips"));
  assert.ok(!renamed.includes("Travel"));
  assert.ok(!deleteCategoryName(renamed, "Trips").includes("Trips"));
});
