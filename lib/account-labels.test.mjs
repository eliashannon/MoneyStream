import { strict as assert } from "node:assert";
import { test } from "node:test";
import { accountDisplay, accountPickerLabel } from "./account-labels.ts";

const account = {
  id: "checking",
  userId: "user",
  type: "checking",
  name: "Everyday",
  institution: "Northstar Bank",
  balance: 0,
  createdAt: "",
};

test("account listings use institution title and type/name subtitle", () => {
  assert.deepEqual(accountDisplay(account), {
    title: "Northstar Bank",
    subtitle: "Checking · Everyday",
  });
});

test("account pickers show institution before account name", () => {
  assert.equal(accountPickerLabel(account), "Northstar Bank - Everyday");
});
