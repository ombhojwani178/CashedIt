import test from "node:test";
import assert from "node:assert/strict";
import {
  total,
  breakdown,
  dailySeries,
  filterExpenses,
  csvFor,
  validateExpense,
  shiftMonth,
  toCents,
  today,
} from "../src/finance.js";
import { apiFor, resetDemo } from "../src/api.js";

const expenses = [
  {
    id: 1,
    title: "Coffee",
    amount: "12.50",
    description: "College",
    categoryId: 1,
    categoryName: "Food",
    expenseDate: "2026-04-02",
  },
  {
    id: 2,
    title: "Bus",
    amount: "0.10",
    description: "",
    categoryId: 2,
    categoryName: "Travel",
    expenseDate: "2026-04-02",
  },
  {
    id: 3,
    title: "Lunch",
    amount: "13.90",
    description: "",
    categoryId: 1,
    categoryName: "Food",
    expenseDate: "2026-04-05",
  },
  {
    id: 4,
    title: "Coffee",
    amount: "0.20",
    description: "",
    categoryId: 1,
    categoryName: "Food",
    expenseDate: "2026-03-01",
  },
];
test("money is calculated in integer cents", () => {
  assert.equal(total(expenses), 2670);
  assert.equal(toCents("0.29"), 29);
});
test("daily chart groups same-day expenses and isolates the month", () => {
  const series = dailySeries(expenses, "2026-04");
  assert.equal(series.length, 30);
  assert.equal(series[1].cents, 1260);
  assert.equal(series[4].cents, 1390);
});
test("category breakdown and combined filters", () => {
  assert.deepEqual(
    breakdown(expenses).map((x) => [x.name, x.cents]),
    [
      ["Food", 2660],
      ["Travel", 10],
    ],
  );
  assert.deepEqual(
    filterExpenses(expenses, {
      search: "coffee",
      category: "1",
      start: "2026-04-01",
      end: "2026-04-30",
    }).map((x) => x.id),
    [1],
  );
  assert.equal(filterExpenses(expenses, { sort: "highest" })[0].id, 3);
});
test("month navigation crosses year boundaries", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
});
test("expense validation rejects missing, zero, future or overprecise values", () => {
  const v = {
    title: "Lunch",
    amount: "12.50",
    description: "",
    expenseDate: today(),
    categoryId: "1",
  };
  assert.deepEqual(validateExpense(v), {});
  assert.ok(validateExpense({ ...v, amount: "0" }).amount);
  assert.ok(validateExpense({ ...v, amount: "1.123" }).amount);
  assert.ok(validateExpense({ ...v, expenseDate: "2999-12-31" }).expenseDate);
  assert.ok(validateExpense({ ...v, title: "" }).title);
});
test("CSV escapes quotes and spreadsheet formulas", () => {
  const output = csvFor([
    { ...expenses[0], title: " =SUM(1,2)", description: 'a"b' },
  ]);
  assert.ok(output.includes('"\' =SUM(1,2)"'));
  assert.ok(output.includes('"a""b"'));
});
test("demo CRUD persists, enforces category dependencies, and resets", async () => {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (k) => storage.get(k) || null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  };
  const api = apiFor("demo");
  let c = await api.createCategory({ name: "Test category" });
  await assert.rejects(api.createCategory({ name: "test category" }));
  let e = await api.createExpense({
    title: "Test",
    amount: 10,
    categoryId: c.id,
    expenseDate: today(),
  });
  await assert.rejects(api.deleteCategory(c.id));
  await api.updateCategory(c.id, { name: "Renamed" });
  assert.equal(
    (await api.expenses()).find((x) => x.id === e.id).categoryName,
    "Renamed",
  );
  await api.updateExpense(e.id, {
    title: "Updated",
    amount: 15,
    categoryId: c.id,
    expenseDate: today(),
  });
  assert.equal((await api.expenses()).find((x) => x.id === e.id).amount, 15);
  await api.deleteExpense(e.id);
  await api.deleteCategory(c.id);
  assert.ok(!(await api.categories()).some((x) => x.id === c.id));
  resetDemo();
  assert.equal((await api.categories()).length, 6);
});
