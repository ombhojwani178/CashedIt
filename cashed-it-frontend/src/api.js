import { sortNewest } from "./finance.js";
const key = "cashed-demo-v1";
const CATEGORIES = [
  { id: 1, name: "Food & Drinks" },
  { id: 2, name: "Transport" },
  { id: 3, name: "Shopping" },
  { id: 4, name: "Education" },
  { id: 5, name: "Entertainment" },
  { id: 6, name: "Other" },
];
function seed() {
  const d = new Date();
  const entries = [
    ["Coffee at Third Wave", 185, 1, 0],
    ["Metro recharge", 500, 2, 0],
    ["Programming books", 1249, 4, 1],
    ["Dinner with friends", 840, 1, 2],
    ["New headphones", 2499, 3, 3],
    ["Movie night", 450, 5, 4],
    ["Bus ticket", 320, 2, 5],
    ["Groceries", 1380, 1, 6],
    ["Course subscription", 799, 4, 7],
    ["Lunch at college", 220, 1, 8],
    ["Phone accessories", 699, 3, 9],
    ["Laundry", 300, 6, 10],
    ["Cab ride", 260, 2, 11],
    ["Cafe study session", 340, 1, 12],
    ["Cinema snacks", 260, 5, 13],
    ["Stationery", 180, 4, 14],
    ["Weekend breakfast", 420, 1, 15],
    ["Train ticket", 1150, 2, 16],
    ["Monthly essentials", 860, 3, 18],
    ["Dinner", 600, 1, 20],
  ];
  const expenses = entries.map(([title, amount, categoryId, offset], i) => {
    let date = new Date(
      d.getFullYear(),
      d.getMonth(),
      Math.max(1, d.getDate() - offset),
    );
    return {
      id: i + 1,
      title,
      amount,
      description: "",
      expenseDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
      categoryId,
      categoryName: CATEGORIES.find((c) => c.id === categoryId).name,
    };
  });
  for (let m = 1; m <= 5; m++) {
    const prev = new Date(d.getFullYear(), d.getMonth() - m, 1);
    const month = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
    entries
      .slice(0, 15)
      .forEach(([title, amount, categoryId], i) =>
        expenses.push({
          id: expenses.length + 1,
          title,
          amount: Math.round(amount * (0.85 + (m % 3) * 0.14 + (i % 3) * 0.03)),
          description: "",
          expenseDate:
            month + "-" + String(Math.floor(2 + i * 1.6)).padStart(2, "0"),
          categoryId,
          categoryName: CATEGORIES.find((c) => c.id === categoryId).name,
        }),
      );
  }
  return {
    categories: CATEGORIES.map((c) => ({ ...c })),
    expenses,
    nextCategory: 7,
    nextExpense: expenses.length + 1,
  };
}
export function load() {
  try {
    const x = JSON.parse(localStorage.getItem(key));
    if (x && Array.isArray(x.categories) && Array.isArray(x.expenses)) return x;
  } catch {}
  return seed();
}
export function persist(x) {
  localStorage.setItem(key, JSON.stringify(x));
}
export function resetDemo() {
  localStorage.removeItem(key);
}
class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
let csrf;
export async function loadCsrf() {
  csrf = (await request("/auth/csrf")).token;
}

export async function request(path, options = {}) {
  if (options.method && !csrf) await loadCsrf();
  let res;
  try {
    res = await fetch(
      "/api" + path,
      {
        ...options,
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          Accept: "application/json, application/problem+json",
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...(options.method ? { "X-CSRF-TOKEN": csrf } : {}),
          ...options.headers,
        },
        signal: AbortSignal.timeout(12000),
      },
    );
  } catch (e) {
    throw new ApiError(
      "Could not reach the backend. Start Spring Boot on port 8080 and try again.",
      0,
    );
  }
  if (!res.ok) {
    if (res.status === 403) csrf = undefined;
    if ([401, 403].includes(res.status) && !path.startsWith("/auth/")) {
      window.dispatchEvent(new Event("session-expired"));
    }
    const problem = await res.json().catch(() => null);
    const field =
      problem?.fieldErrors &&
      Object.values(problem.fieldErrors).flat().join(" ");
    let message = field || problem?.detail || problem?.message;
    if (!message || message === "No message available" || res.status >= 500)
      message =
        res.status >= 500
          ? "The backend rejected or could not complete this request. Check the Spring Boot console for details."
          : res.status === 404
            ? "The requested record was not found."
            : res.status === 409
              ? "This operation conflicts with existing records."
              : `Request failed (HTTP ${res.status}).`;
    throw new ApiError(message, res.status);
  }
  if (!path.startsWith("/auth/")) window.dispatchEvent(new Event("live-response"));
  if (path === "/auth/login" || path === "/auth/logout") csrf = undefined;
  if (res.status === 204 || options.method === "DELETE") return null;
  const body = await res.text();
  if (!body.trim() && options.method) return null;
  try {
    return JSON.parse(body);
  } catch {
    throw new ApiError(
      "The backend returned an unexpected response. Check its URL and API configuration.",
      res.status,
    );
  }
}
export const send = (path, method, data) =>
  request(path, {
    method,
    body: data === undefined ? undefined : JSON.stringify(data),
  });
export const account = {
  rename: fullName => send("/users/me", "PATCH", { fullName }),
  password: async data => {
    await send("/users/me/password", "PUT", data);
    csrf = undefined;
  },
  preferences: data => send("/users/me/preferences", "PUT", data),
  statistics: () => request("/users/me/statistics"),
  export: () => request("/users/me/export"),
};

export const auth = {
  me: () => request("/auth/me"),
  login: (data) => send("/auth/login", "POST", data),
  register: (data) => send("/auth/register", "POST", data),
  logout: () => send("/auth/logout", "POST"),
};

export function apiFor(mode) {
  if (mode !== "demo")
    return {
      categories: () => request("/categories"),
      expenses: () => request("/expenses"),
      createCategory: (data) => send("/categories", "POST", data),
      updateCategory: (id, data) => send("/categories/" + id, "PUT", data),
      deleteCategory: (id) => send("/categories/" + id, "DELETE"),
      createExpense: (data) => send("/expenses", "POST", data),
      updateExpense: (id, data) => send("/expenses/" + id, "PUT", data),
      deleteExpense: (id) => send("/expenses/" + id, "DELETE"),
    };
  return {
    categories: async () => load().categories,
    expenses: async () => sortNewest(load().expenses),
    createCategory: async ({ name, kind = "EXPENSE" }) => {
      let x = load();
      if (x.categories.some((c) => (c.kind || "EXPENSE") === kind && c.name.toLowerCase() === name.toLowerCase()))
        throw new ApiError("Category name already exists.", 409);
      const c = { id: x.nextCategory++, name, kind };
      x.categories.push(c);
      persist(x);
      return c;
    },
    updateCategory: async (id, { name, kind = "EXPENSE" }) => {
      let x = load();
      if (
        x.categories.some(
          (c) => c.id !== id && (c.kind || "EXPENSE") === kind && c.name.toLowerCase() === name.toLowerCase(),
        )
      )
        throw new ApiError("Category name already exists.", 409);
      const c = x.categories.find((c) => c.id === id);
      if (!c) throw new ApiError("Category not found.", 404);
      c.name = name;
      x.expenses = x.expenses.map((e) =>
        e.categoryId === id ? { ...e, categoryName: name } : e,
      );
      persist(x);
      return c;
    },
    deleteCategory: async (id) => {
      let x = load();
      if (x.expenses.some((e) => e.categoryId === id))
        throw new ApiError(
          "Cannot delete a category containing expenses.",
          409,
        );
      x.categories = x.categories.filter((c) => c.id !== id);
      persist(x);
    },
    createExpense: async (data) => {
      let x = load();
      const c = x.categories.find((c) => c.id === data.categoryId);
      if (!c) throw new ApiError("Category not found.", 404);
      const e = { ...data, id: x.nextExpense++, categoryName: c.name };
      x.expenses.push(e);
      persist(x);
      return e;
    },
    updateExpense: async (id, data) => {
      let x = load();
      const c = x.categories.find((c) => c.id === data.categoryId);
      if (!c) throw new ApiError("Category not found.", 404);
      const idx = x.expenses.findIndex((e) => e.id === id);
      if (idx === -1) throw new ApiError("Expense not found.", 404);
      const e = { ...data, id, categoryName: c.name };
      x.expenses[idx] = e;
      persist(x);
      return e;
    },
    deleteExpense: async (id) => {
      let x = load();
      x.expenses = x.expenses.filter((e) => e.id !== id);
      persist(x);
    },
  };
}
