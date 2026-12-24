export const toCents = (value) => Math.round(Number(value) * 100);
export const formatMoney = (cents) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
export const today = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
export const monthLabel = (month) =>
  new Date(
    Number(month.slice(0, 4)),
    Number(month.slice(5, 7)) - 1,
    1,
  ).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
export const shiftMonth = (month, delta) => {
  const d = new Date(+month.slice(0, 4), +month.slice(5, 7) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
export const formatDate = (date, format = "medium") => {
  if (!date) return "—";
  const [year, month, day] = date.split("-");
  if (format === "dmy") return [day, month, year].join("/");
  if (format === "mdy") return [month, day, year].join("/");
  if (format === "iso") return date;
  return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
};
export const total = (expenses) =>
  expenses.reduce((acc, e) => acc + toCents(e.amount), 0);
export const sortNewest = (expenses) =>
  [...expenses].sort(
    (a, b) =>
      b.expenseDate.localeCompare(a.expenseDate) || Number(b.id) - Number(a.id),
  );
export const monthExpenses = (expenses, month) =>
  expenses.filter((e) => e.expenseDate.startsWith(month));
export function breakdown(expenses) {
  const map = new Map();
  for (const item of expenses) {
    const x = map.get(item.categoryId) || {
      id: item.categoryId,
      name: item.categoryName || "Unknown category",
      cents: 0,
      count: 0,
    };
    x.cents += toCents(item.amount);
    x.count++;
    map.set(item.categoryId, x);
  }
  return [...map.values()].sort((a, b) => b.cents - a.cents);
}
export function dailySeries(expenses, month) {
  const days = new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate();
  const amounts = Array(days).fill(0);
  monthExpenses(expenses, month).forEach((e) => {
    const day = Number(e.expenseDate.slice(8, 10));
    if (day >= 1 && day <= days) amounts[day - 1] += toCents(e.amount);
  });
  return amounts.map((cents, i) => ({
    day: i + 1,
    cents,
    amount: cents / 100,
  }));
}
export function filterExpenses(
  expenses,
  { search = "", category = "", start = "", end = "", sort = "newest" } = {},
) {
  const q = search.toLowerCase().trim();
  const rows = expenses.filter(
    (e) =>
      (!q ||
        [e.title, e.description, e.categoryName].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(q),
        )) &&
      (!category || String(e.categoryId) === String(category)) &&
      (!start || e.expenseDate >= start) &&
      (!end || e.expenseDate <= end),
  );
  return sort === "oldest"
    ? sortNewest(rows).reverse()
    : sort === "highest"
      ? rows.sort((a, b) => toCents(b.amount) - toCents(a.amount))
      : sort === "lowest"
        ? rows.sort((a, b) => toCents(a.amount) - toCents(b.amount))
        : sortNewest(rows);
}
export function validateExpense(v) {
  const errors = {};
  if (!v.title.trim()) errors.title = "Enter an expense title.";
  else if (v.title.trim().length > 100)
    errors.title = "Use at most 100 characters.";
  if (
    !/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(v.amount.trim()) ||
    Number(v.amount) <= 0 ||
    Number(v.amount) > 9999999999.99
  )
    errors.amount = "Enter a positive amount with up to 2 decimal places.";
  if (v.description.length > 500)
    errors.description = "Use at most 500 characters.";
  if (!v.expenseDate || v.expenseDate > today())
    errors.expenseDate = "Choose today or an earlier date.";
  if (!v.categoryId) errors.categoryId = "Choose a category.";
  return errors;
}
export function csvRows(rows) {
  const safe = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/, (m) => "'" + m)
      .replaceAll('"', '""') +
    '"';
  return rows.map(row => row.map(safe).join(",")).join("\r\n");
}
export function categoryCsv(categories) {
  return csvRows([["ID", "Category"], ...categories.map(c => [c.id, c.name])]);
}
export function csvFor(expenses) {
  return csvRows([
    ["Date", "Title", "Category", "Amount (INR)", "Description"],
    ...expenses.map((e) => [
      e.expenseDate,
      e.title,
      e.categoryName,
      (toCents(e.amount) / 100).toFixed(2),
      e.description,
    ]),
  ]);
}
