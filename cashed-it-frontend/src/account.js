import { today, monthLabel, toCents, categoryCsv, csvFor } from "./finance.js";

export const initials = name => {
  const parts = name.trim().split(/\s+/);
  return [...new Set([0, parts.length - 1])].map(i => Array.from(parts[i])[0]).join("").toUpperCase();
};

const iso = d => d.toISOString().slice(0, 10);
const addDays = (d, days) => new Date(d.getTime() + days * 86400000);

// Work with UTC calendar dates to avoid daylight-saving changes while adding days.
export function period(prefs = {}, offset = 0, date = today(), unit = prefs.dashboardRange || "month") {
  const anchor = new Date(date + "T00:00:00Z");
  const first = prefs.monthStart || 1;
  let start, end;
  if (unit === "week") {
    const weekday = prefs.weekStart === "sunday" ? 0 : 1;
    start = addDays(anchor, offset * 7 - (anchor.getUTCDay() - weekday + 7) % 7);
    end = addDays(start, 7);
  } else {
    const m = anchor.getUTCMonth() + offset - (anchor.getUTCDate() < first ? 1 : 0);
    start = new Date(Date.UTC(anchor.getUTCFullYear(), m, first));
    end = new Date(Date.UTC(anchor.getUTCFullYear(), m + 1, first));
  }
  const short = d => d.toLocaleDateString("en-GB", {day:"numeric",month:"short",timeZone:"UTC"});
  const label = unit === "month" && first === 1 ? monthLabel(iso(start).slice(0,7))
    : short(start) + " – " + short(addDays(end,-1)) + " " + addDays(end,-1).getUTCFullYear();
  return { start: iso(start), end: iso(end), unit, label };
}

export const inPeriod = (rows, range) =>
  rows.filter(e => e.expenseDate >= range.start && e.expenseDate < range.end);

export function periodSeries(items, range) {
  const totals = new Map();
  for (const e of items) totals.set(e.expenseDate, (totals.get(e.expenseDate) || 0) + toCents(e.amount));
  const result = [];
  for (let d = new Date(range.start); iso(d) < range.end; d = addDays(d, 1)) {
    const cents = totals.get(iso(d)) || 0;
    result.push({day:d.getUTCDate(), cents, amount:cents / 100});
  }
  return result;
}

// An estimate for feedback, independent from the server's password policy.
export function passwordStrength(value) {
  if (value.length < 12 || new Set(value).size < 5 || /^(.{1,6})\1+$/.test(value)) return 1;
  const variety = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(re => re.test(value)).length;
  if (value.length >= 20 && variety >= 2) return 4;
  return value.length >= 16 || variety >= 3 ? 3 : 2;
}

export function passwordIssue({currentPassword, newPassword, confirmPassword}) {
  if (!currentPassword.trim()) return "Enter your current password.";
  if (!newPassword.trim() || newPassword.length < 12) return "Use at least 12 characters.";
  if (new TextEncoder().encode(newPassword).length > 72) return "Use at most 72 UTF-8 bytes.";
  if (currentPassword === newPassword) return "Choose a different password.";
  if (newPassword !== confirmPassword) return "Passwords must match.";
  return "";
}

export function download(data, kind) {
  const json = kind === "financial";
  const content = json ? JSON.stringify(data, null, 2)
    : "\ufeff" + (kind === "expenses" ? csvFor(data.expenses) : categoryCsv(data.categories));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], {type:json ? "application/json" : "text/csv;charset=utf-8"}));
  a.download = "cashed-it-" + kind + "-" + today() + (json ? ".json" : ".csv");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
