import { Account, ActivityEvent, BalanceSnapshot, Goal, Transaction, User } from "./types";
import { generateDemoBalanceSnapshots, generateHistoricalTransactions } from "./demo-control";

const createdAt = new Date().toISOString();
const dueIn = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const today = new Date();
const todayDate = localDate(today);
const yearStartDate = `${today.getFullYear()}-01-01`;
export const demoUser: User = { id: "demo", username: "demo", password: "demo", createdAt };

export const demoAccounts: Account[] = [
  { id: "demo-card-1", userId: "demo", type: "credit", name: "Everyday Rewards", institution: "Northstar Bank", balance: 2340.5, statementBalance: 1842.35, minimumPayment: 35, dueDate: dueIn(12), availableCredit: 7659.5, color: "indigo", createdAt },
  { id: "demo-card-2", userId: "demo", type: "credit", name: "Travel Card", institution: "Horizon", balance: 875.2, statementBalance: 642.8, minimumPayment: 25, dueDate: dueIn(18), availableCredit: 5124.8, color: "teal", createdAt },
  { id: "demo-checking", userId: "demo", type: "checking", name: "Everyday Checking", institution: "Northstar Bank", balance: 8240.65, createdAt },
  { id: "demo-savings", userId: "demo", type: "savings", name: "Rainy Day Fund", institution: "Alpine Savings", balance: 16450, createdAt },
];

export const demoActivity: ActivityEvent[] = [
  { id: "demo-event-1", userId: "demo", action: "Account added", detail: "Rainy Day Fund", createdAt: new Date(Date.now() - 86400000).toISOString() },
  { id: "demo-event-2", userId: "demo", action: "Account added", detail: "Everyday Checking", createdAt: new Date(Date.now() - 172800000).toISOString() },
  { id: "demo-event-3", userId: "demo", action: "Welcome to MoneyStream", detail: "Your local workspace is ready", createdAt: new Date(Date.now() - 259200000).toISOString() },
];

export const demoGoals: Goal[] = [
  { id: "demo-goal-home", userId: "demo", name: "Home down payment", current: 30000, target: 75000 },
  { id: "demo-goal-emergency", userId: "demo", name: "Emergency fund", current: 10000, target: 15000 },
  { id: "demo-goal-retirement", userId: "demo", name: "Retirement savings", current: 20000, target: 100000 },
];

export const demoBudgets = [
  { id: "demo-budget-housing", userId: "demo", category: "Housing", monthlyLimit: 1900, createdAt },
  { id: "demo-budget-groceries", userId: "demo", category: "Groceries", monthlyLimit: 650, createdAt },
  { id: "demo-budget-restaurants", userId: "demo", category: "Restaurants", monthlyLimit: 350, createdAt },
  { id: "demo-budget-transport", userId: "demo", category: "Transportation", monthlyLimit: 300, createdAt },
];

export const demoTransactions: Transaction[] = generateHistoricalTransactions("demo", yearStartDate, todayDate, "demo-checking");

const openingBalances: Record<string, number> = {
  "demo-card-1": 3500,
  "demo-card-2": 1250,
  "demo-checking": 6000,
  "demo-savings": 11500,
};
export const demoSnapshots: BalanceSnapshot[] = generateDemoBalanceSnapshots(demoAccounts, todayDate, openingBalances);
