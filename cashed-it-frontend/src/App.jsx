import AccountSettings from "./AccountSettings.jsx";
import { initials, period, periodSeries, inPeriod } from "./account.js";
import React, { useState, useEffect, useRef, useMemo, useId } from "react";
import {
  NavLink,
  Route,
  Routes,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import {
  Asterisk,
  LayoutDashboard,
  ReceiptText,
  Tags,
  ChartNoAxesCombined,
  Settings,
  Plus,
  Sun,
  Moon,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  Search,
  Download,
  MoreHorizontal,
  Edit3,
  Trash2,
  Wallet,
  Utensils,
  Coffee,
  TrainFront,
  ShoppingBag,
  GraduationCap,
  Clapperboard,
  HeartPulse,
  Gift,
  Layers3,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Database,
  FlaskConical,
  WifiOff,
  Loader2,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
  LineChart,
  Line,
} from "recharts";
import { apiFor, resetDemo } from "./api.js";
import {
  today,
  monthLabel,
  formatMoney,
  formatDate,
  total,
  breakdown,
  sortNewest,
  filterExpenses,
  validateExpense,
  csvFor,
  toCents,
} from "./finance.js";

const PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
];
const NAV = [
  ["/", "Overview", LayoutDashboard],
  ["/expenses", "Expenses", ReceiptText],
  ["/categories", "Categories", Tags],
  ["/insights", "Insights", ChartNoAxesCombined],
  ["/settings", "Settings", Settings],
];
const money = formatMoney;
const read = (key, fallback) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};
const iconFor = (name) => {
  const n = name?.toLowerCase() || "";
  return /food|drink|restaurant|coffee|grocer/.test(n)
    ? Utensils
    : /transport|travel|fuel|car|train/.test(n)
      ? TrainFront
      : /shop|cloth|retail/.test(n)
        ? ShoppingBag
        : /edu|book|course/.test(n)
          ? GraduationCap
          : /entertain|movie|music|game/.test(n)
            ? Clapperboard
            : /health|medical/.test(n)
              ? HeartPulse
              : /gift/.test(n)
                ? Gift
                : Layers3;
};
function CategoryIcon({ name, index = 0 }) {
  const Icon = iconFor(name);
  return (
    <span
      className="category-icon"
      style={{
        "--category-color":
          PALETTE[((index % PALETTE.length) + PALETTE.length) % PALETTE.length],
      }}
    >
      <Icon size={17} strokeWidth={1.7} />
    </span>
  );
}
function Button({
  children,
  kind = "primary",
  icon: Icon,
  className = "",
  ...props
}) {
  return (
    <button className={"btn " + kind + " " + className} {...props}>
      {Icon && <Icon size={16} strokeWidth={1.8} />} {children}
    </button>
  );
}
function IconButton({ icon: Icon, label, ...props }) {
  return (
    <button className="icon-btn" title={label} aria-label={label} {...props}>
      <Icon size={18} strokeWidth={1.8} />
    </button>
  );
}
const DateStyle = React.createContext("medium");
function MonthPicker({ range, setMonth }) {
  return (
    <div className="month-picker">
      <IconButton
        icon={ChevronLeft}
        label={"Previous " + range.unit}
        onClick={() => setMonth(offset => offset - 1)}
      />
      <span>
        <CalendarDays size={14} />
        {range.label}
      </span>
      <IconButton
        icon={ChevronRight}
        label={"Next " + range.unit}
        disabled={range.end > today()}
        onClick={() => setMonth(offset => offset + 1)}
      />
    </div>
  );
}
function PageTitle({ title, subtitle, children }) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="heading-actions">{children}</div>
    </header>
  );
}
function Empty({ title = "Nothing here yet", description, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <ReceiptText size={24} strokeWidth={1.3} />
      </div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
function ErrorPanel({ error, retry, onDemo }) {
  return (
    <div className="panel error-panel">
      <AlertCircle size={25} />
      <h2>We couldn't load your workspace.</h2>
      <p>{error?.message || "An unexpected error occurred."}</p>
      <div className="actions">
        <Button kind="secondary" icon={RefreshCw} onClick={retry}>
          Try again
        </Button>
        {onDemo && (
          <Button icon={FlaskConical} onClick={onDemo}>
            Explore demo
          </Button>
        )}
      </div>
    </div>
  );
}
function Loading() {
  return (
    <div className="loading-grid" aria-label="Loading expenses">
      <div className="skeleton tall" />
      <div className="skeleton tall" />
      <div className="skeleton wide" />
    </div>
  );
}
function CurrencyTooltip({ active, payload, label, labelPrefix = "Day" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <span>
        {labelPrefix} {label}
      </span>
      <strong>
        {money(payload[0].payload.cents ?? Math.round(payload[0].value * 100))}
      </strong>
    </div>
  );
}
function SpendingChart({ expenses, range }) {
  const data = periodSeries(expenses, range);
  const has = data.some((x) => x.cents > 0);
  const peak = data.reduce(
    (best, v, j) => (v.cents > data[best].cents ? j : best),
    0,
  );
  return (
    <div
      className="spending-chart"
      role="img"
      aria-label={`Daily spending in ${range.label}. Total ${money(total(expenses))}.`}
    >
      {has ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 10, right: 3, bottom: 0, left: 0 }}
            barCategoryGap="26%"
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 5"
            />
            <XAxis
              dataKey="day"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted)", fontSize: 10 }}
              tickFormatter={(d) =>
                range.unit === "week" || [1, 5, 10, 15, 20, 25, 30].includes(d)
                  ? String(d).padStart(2, "0")
                  : ""
              }
              interval={0}
            />
            <YAxis
              width={46}
              tickFormatter={(v) =>
                "₹" +
                (v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + "k" : v)
              }
              tick={{ fill: "var(--muted)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
            />
            <Tooltip
              content={<CurrencyTooltip />}
              cursor={{ fill: "var(--hover)" }}
            />
            <Bar
              dataKey="amount"
              radius={[3, 3, 0, 0]}
              animationDuration={650}
              maxBarSize={22}
            >
              {data.map((x, i) => (
                <Cell
                  key={i}
                  fill={i === peak ? "var(--accent)" : "var(--bar)"}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <div className="chart-empty">
          <span>No spending recorded this {range.unit}.</span>
        </div>
      )}
    </div>
  );
}
function BreakdownPanel({ expenses, title = "By category", limit = 5 }) {
  const parts = breakdown(expenses);
  const sum = total(expenses);
  const display =
    parts.length > limit
      ? [
          ...parts.slice(0, limit),
          {
            id: "other",
            name: "Other categories",
            cents: parts.slice(limit).reduce((n, p) => n + p.cents, 0),
          },
        ]
      : parts;
  return (
    <section className="panel breakdown-panel">
      <div className="panel-heading">
        <h2>{title}</h2>
        <span className="muted small">{parts.length} categories</span>
      </div>
      {sum > 0 ? (
        <>
          <div className="donut-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={display}
                  dataKey="cents"
                  nameKey="name"
                  innerRadius="72%"
                  outerRadius="96%"
                  paddingAngle={3}
                  cornerRadius={3}
                  stroke="none"
                  animationDuration={650}
                >
                  {display.map((p, i) => (
                    <Cell key={p.id} fill={PALETTE[i % 6]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => money(v)}
                  contentStyle={{
                    background: "var(--elevated)",
                    border: "1px solid var(--border)",
                    color: "var(--text)",
                    borderRadius: 8,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center">
              <strong>{parts.length}</strong>
              <span>categories</span>
            </div>
          </div>
          <div className="breakdown-list">
            {display.map((p, i) => (
              <div className="breakdown-row" key={p.id}>
                <span className="dot" style={{ background: PALETTE[i % 6] }} />
                <span className="breakdown-name">{p.name}</span>
                <span className="mono">
                  {Math.round((p.cents / sum) * 100)}%
                </span>
                <strong className="mono">{money(p.cents)}</strong>
              </div>
            ))}
          </div>
        </>
      ) : (
        <Empty
          title="No spending yet"
          description="Your category breakdown will appear here."
        />
      )}
    </section>
  );
}
function ExpenseTable({
  rows,
  onEdit,
  onDelete,
  compact = false,
  emptyAction,
}) {
  const dateStyle = React.useContext(DateStyle);
  return rows.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Expense</th>
            <th>Category</th>
            <th>Date</th>
            <th className="numeric">Amount</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <td>
                <div className="expense-name">
                  <CategoryIcon
                    name={e.categoryName}
                    index={Number(e.categoryId) % 6}
                  />
                  <div>
                    <strong>{e.title}</strong>
                    {e.description && <span>{e.description}</span>}
                  </div>
                </div>
              </td>
              <td>
                <span className="category-tag">{e.categoryName}</span>
              </td>
              <td className="date-cell">{formatDate(e.expenseDate, dateStyle)}</td>
              <td className="numeric amount mono">
                {money(toCents(e.amount))}
              </td>
              <td>
                <div className="row-actions">
                  <IconButton
                    label={"Edit " + e.title}
                    icon={Edit3}
                    onClick={() => onEdit(e)}
                  />
                  <IconButton
                    label={"Delete " + e.title}
                    icon={Trash2}
                    onClick={() => onDelete(e)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty
      title="No expenses to show"
      description="Add an expense or adjust your filters."
      action={emptyAction}
    />
  );
}
function Overview({ user, expenses, month, setMonth, onAdd, onEdit, onDelete }) {
  const range = period(user?.preferences, month);
  const items = inPeriod(expenses, range),
    sum = total(items),
    prev = total(inPeriod(expenses, period(user?.preferences, month - 1))),
    delta = prev ? ((sum - prev) / prev) * 100 : null;
  const parts = breakdown(items);
  return (
    <>
      <PageTitle title="Overview" subtitle={user ? "Welcome back, " + user.fullName.split(/\s+/)[0] + "." : "Your spending, in perspective."}>
        <MonthPicker range={range} setMonth={setMonth} />
        <Button icon={Plus} onClick={onAdd}>
          Add expense
        </Button>
      </PageTitle>
      <div className="overview-grid">
        <section className="panel hero-panel">
          <div className="panel-heading">
            <span className="eyebrow">Total spent · {range.label}</span>
            <span className="hero-icon">
              <Wallet size={19} />
            </span>
          </div>
          <div className="hero-number">{money(sum)}</div>
          <div className="comparison">
            {delta !== null ? (
              <span
                className={"delta " + (delta > 0 ? "increased" : "decreased")}
              >
                {delta > 0 ? (
                  <ArrowUpRight size={14} />
                ) : (
                  <ArrowDownRight size={14} />
                )}{" "}
                {Math.abs(delta).toFixed(1)}%
              </span>
            ) : (
              <span className="muted">No previous period to compare</span>
            )}
            {delta !== null && <span>vs. previous {range.unit}</span>}
          </div>
          <div className="chart-header">
            <span>Daily spending</span>
            <span className="small muted">{range.label}</span>
          </div>
          <SpendingChart expenses={items} range={range} />
        </section>
        <BreakdownPanel expenses={items} />
      </div>
      <div className="mini-stats">
        <Stat
          label="Transactions"
          value={items.length}
          detail={"Recorded this " + range.unit}
          icon={ReceiptText}
        />
        <Stat
          label="Average expense"
          value={money(items.length ? Math.round(sum / items.length) : 0)}
          detail="Per transaction"
          icon={ChartNoAxesCombined}
        />
        <Stat
          label="Top category"
          value={parts[0]?.name || "—"}
          detail={parts[0] ? money(parts[0].cents) : "No spending yet"}
          icon={Tags}
        />
      </div>
      <section className="panel recent-panel">
        <div className="panel-heading">
          <h2>Recent expenses</h2>
          <NavLink className="text-link" to="/expenses">
            View all <ArrowRight size={15} />
          </NavLink>
        </div>
        <ExpenseTable
          rows={sortNewest(expenses).slice(0, 5)}
          onEdit={onEdit}
          onDelete={onDelete}
          emptyAction={
            <Button icon={Plus} onClick={onAdd}>
              Add your first expense
            </Button>
          }
        />
      </section>
    </>
  );
}
function Stat({ label, value, detail, icon: Icon }) {
  return (
    <section className="panel stat">
      <div>
        <span className="muted small">{label}</span>
        <strong>{value}</strong>
        <span className="muted tiny">{detail}</span>
      </div>
      <Icon size={20} strokeWidth={1.5} />
    </section>
  );
}
function Expenses({ expenses, categories, onAdd, onEdit, onDelete }) {
  const [filters, setFilters] = useState({
    search: "",
    category: "",
    start: "",
    end: "",
    sort: "newest",
  });
  const [page, setPage] = useState(1);
  const change = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  };
  const bad = filters.start && filters.end && filters.start > filters.end;
  const filtered = bad ? [] : filterExpenses(expenses, filters);
  const pages = Math.max(1, Math.ceil(filtered.length / 12));
  const current = Math.min(page, pages);
  const exportData = () => {
    const url = URL.createObjectURL(
      new Blob(["\ufeff", csvFor(filtered)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "cashed-it-expenses.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <PageTitle
        title="Expenses"
        subtitle="A detailed ledger of every transaction."
      >
        <Button
          kind="secondary"
          icon={Download}
          disabled={!filtered.length}
          onClick={exportData}
        >
          Export CSV
        </Button>
        <Button icon={Plus} onClick={onAdd}>
          Add expense
        </Button>
      </PageTitle>
      <div className="mini-stats two">
        <Stat
          label="Matching expenses"
          value={filtered.length}
          detail="Based on your filters"
          icon={ReceiptText}
        />
        <Stat
          label="Total spending"
          value={money(total(filtered))}
          detail="Based on your filters"
          icon={Wallet}
        />
      </div>
      <section className="panel">
        <div className="filters">
          <div className="search-field">
            <Search size={17} />
            <input
              aria-label="Search expenses"
              placeholder="Search expenses…"
              value={filters.search}
              onChange={(e) => change("search", e.target.value)}
            />
          </div>
          <select
            aria-label="Category filter"
            value={filters.category}
            onChange={(e) => change("category", e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort expenses"
            value={filters.sort}
            onChange={(e) => change("sort", e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest amount</option>
            <option value="lowest">Lowest amount</option>
          </select>
          <div className="date-filter">
            <label>
              From
              <input
                aria-label="Start date"
                type="date"
                value={filters.start}
                onChange={(e) => change("start", e.target.value)}
              />
            </label>
            <label>
              To
              <input
                aria-label="End date"
                type="date"
                value={filters.end}
                onChange={(e) => change("end", e.target.value)}
              />
            </label>
            <button
              className="text-link"
              onClick={() => {
                setFilters({
                  search: "",
                  category: "",
                  start: "",
                  end: "",
                  sort: "newest",
                });
                setPage(1);
              }}
            >
              Clear filters
            </button>
          </div>
        </div>
        {bad && (
          <p className="error-text padded">
            Start date must be on or before end date.
          </p>
        )}
        <ExpenseTable
          rows={filtered.slice((current - 1) * 12, current * 12)}
          onEdit={onEdit}
          onDelete={onDelete}
        />
        <div className="pagination">
          <span>
            {filtered.length
              ? (current - 1) * 12 +
                1 +
                "–" +
                Math.min(current * 12, filtered.length)
              : 0}{" "}
            of {filtered.length} expenses
          </span>
          <div>
            <IconButton
              icon={ChevronLeft}
              label="Previous page"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            />
            <span>
              {current} / {pages}
            </span>
            <IconButton
              icon={ChevronRight}
              label="Next page"
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            />
          </div>
        </div>
      </section>
    </>
  );
}
function Categories({ categories, expenses, onAdd, onEdit, onDelete }) {
  return (
    <>
      <PageTitle
        title="Categories"
        subtitle="Give your spending a little structure."
      >
        <Button icon={Plus} onClick={onAdd}>
          New category
        </Button>
      </PageTitle>
      {categories.length ? (
        <div className="category-grid">
          {categories.map((c, i) => {
            const list = expenses.filter(
              (e) => String(e.categoryId) === String(c.id),
            );
            return (
              <section className="panel category-card" key={c.id}>
                <div className="panel-heading">
                  <CategoryIcon name={c.name} index={i} />
                  <div className="row-actions">
                    <IconButton
                      icon={Edit3}
                      label={"Edit " + c.name}
                      onClick={() => onEdit(c)}
                    />
                    <IconButton
                      icon={Trash2}
                      label={"Delete " + c.name}
                      onClick={() => onDelete(c)}
                    />
                  </div>
                </div>
                <h2>{c.name}</h2>
                <span className="muted small">
                  {list.length} {list.length === 1 ? "expense" : "expenses"}
                </span>
                <div className="category-total">
                  <span className="muted tiny">All-time spending</span>
                  <strong className="mono">{money(total(list))}</strong>
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <section className="panel">
          <Empty
            title="Create your first category"
            description="Categories help you make sense of your expenses."
            action={
              <Button icon={Plus} onClick={onAdd}>
                New category
              </Button>
            }
          />
        </section>
      )}
    </>
  );
}
function Insights({ user, expenses, month, setMonth }) {
  const financialMonth = offset => period(user?.preferences, offset, today(), "month");
  const range = financialMonth(month);
  const items = inPeriod(expenses, range),
    parts = breakdown(items),
    sum = total(items),
    trend = Array.from({ length: 6 }, (_, i) => {
      const m = financialMonth(month + i - 5);
      let cents = total(inPeriod(expenses, m));
      return {
        name: monthLabel(m.start.slice(0,7)).split(" ")[0].slice(0, 3),
        amount: cents / 100,
        cents,
      };
    });
  return (
    <>
      <PageTitle
        title="Insights"
        subtitle="See the patterns behind your spending."
      >
        <MonthPicker range={range} setMonth={setMonth} />
      </PageTitle>
      <div className="mini-stats">
        <Stat
          label="Monthly spending"
          value={money(sum)}
          detail={range.label}
          icon={Wallet}
        />
        <Stat
          label="Largest expense"
          value={money(
            items.length ? Math.max(...items.map((e) => toCents(e.amount))) : 0,
          )}
          detail="This month"
          icon={ArrowUpRight}
        />
        <Stat
          label="Active categories"
          value={parts.length}
          detail="With spending this month"
          icon={Tags}
        />
      </div>
      <div className="overview-grid insights-grid">
        <section className="panel trend-panel">
          <div className="panel-heading">
            <h2>Six-month spending trend</h2>
            <span className="small muted">Ending {range.label}</span>
          </div>
          <div className="trend-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={trend}
                margin={{ top: 16, right: 12, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="3 5"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 11 }}
                />
                <YAxis
                  width={70}
                  tickFormatter={(v) =>
                    "₹" + (v >= 1000 ? (v / 1000).toFixed(1) + "k" : v)
                  }
                  tick={{ fill: "var(--muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CurrencyTooltip labelPrefix="" />} />
                <Line
                  dataKey="amount"
                  type="monotone"
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                  dot={{
                    r: 4,
                    fill: "var(--accent)",
                    stroke: "var(--surface)",
                    strokeWidth: 2,
                  }}
                  activeDot={{ r: 6 }}
                  animationDuration={700}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="trend-values">
            {trend.map((t) => (
              <div key={t.name}>
                <span>{t.name}</span>
                <strong>{money(t.cents)}</strong>
              </div>
            ))}
          </div>
        </section>
        <BreakdownPanel expenses={items} />
      </div>
      <section className="panel ranking">
        <div className="panel-heading">
          <h2>Category comparison</h2>
          <span className="muted small">{range.label}</span>
        </div>
        {parts.length ? (
          parts.map((p, i) => (
            <div className="ranking-row" key={p.id}>
              <CategoryIcon name={p.name} index={i} />
              <div>
                <strong>{p.name}</strong>
                <div className="progress-track">
                  <div
                    style={{
                      width: (p.cents / sum) * 100 + "%",
                      background: PALETTE[i % 6],
                    }}
                  />
                </div>
              </div>
              <span className="mono">{money(p.cents)}</span>
            </div>
          ))
        ) : (
          <Empty
            title="No category data"
            description="Record expenses to see spending comparisons."
          />
        )}
      </section>
    </>
  );
}
function SettingsPage({ theme, setTheme, mode, setMode, onReset, status }) {
  return (
    <>
      <PageTitle title="Settings" subtitle="Make Cashed It feel like yours." />
      <section className="panel settings-panel">
        <h2>Appearance</h2>
        <p>Choose the theme for your workspace.</p>
        <div className="theme-options">
          {["dark", "light"].map((t) => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={"theme-choice " + (theme === t ? "selected" : "")}
              aria-pressed={theme === t}
            >
              <div className={"theme-sample " + t}>
                <span />
                <div>
                  <i />
                  <i />
                  <i />
                </div>
              </div>
              <span>
                {t === "dark" ? <Moon size={16} /> : <Sun size={16} />}{" "}
                {t === "dark" ? "Obsidian" : "Paper"}{" "}
                {theme === t && <CheckCircle2 size={16} />}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className="panel settings-panel">
        <h2>Data source</h2>
        <p>
          Live mode uses your Spring Boot backend. Demo mode stores sample data
          separately in this browser.
        </p>
        <div className="source-options">
          <Button
            kind={mode === "live" ? "primary" : "secondary"}
            icon={Database}
            onClick={() => setMode("live")}
          >
            Live backend
          </Button>
          <Button
            kind={mode === "demo" ? "primary" : "secondary"}
            icon={FlaskConical}
            onClick={() => setMode("demo")}
          >
            Demo workspace
          </Button>
        </div>
        <div className="source-detail">
          <span
            className={
              "status-dot " +
              (status === "Connected" || mode === "demo" ? "online" : "offline")
            }
          />
          <span>
            {mode === "demo" ? "Demo data is stored locally" : status}
          </span>
        </div>
        {mode === "demo" && (
          <Button kind="secondary" icon={RefreshCw} onClick={onReset}>
            Reset demo data
          </Button>
        )}
      </section>
      <section className="panel settings-panel">
        <h2>About your workspace</h2>
        <p>
          Currency: Indian rupee (INR). Financial summaries use recorded
          expenses only. Live data belongs to your signed-in account.
          Demo records stay in this browser.
        </p>
        <div className="settings-meta">
          <span>Application</span>
          <strong>Cashed It 1.0</strong>
        </div>
        <div className="settings-meta">
          <span>Data source</span>
          <strong>
            {mode === "live" ? "Spring Boot REST API" : "Browser demo"}
          </strong>
        </div>
      </section>
    </>
  );
}
function Dialog({ title, children, onClose, busy = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => {
      if (d.open) d.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <div className="dialog-heading">
        <h2 id="dialog-title">{title}</h2>
        <IconButton
          icon={X}
          label="Close dialog"
          disabled={busy}
          onClick={onClose}
        />
      </div>
      {children}
    </dialog>
  );
}
function Field({ label, error, children, optional = false }) {
  const id = useId();
  // Give the input a stable accessible name even while validation errors change.
  const associate = (node) => {
    if (!React.isValidElement(node)) return node;
    if (["input", "select", "textarea"].includes(node.type))
      return React.cloneElement(node, {
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? id + "-error" : undefined,
      });
    if (node.props.children)
      return React.cloneElement(
        node,
        {},
        React.Children.map(node.props.children, associate),
      );
    return node;
  };
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {optional && <small> · Optional</small>}
      </label>
      {associate(children)}
      {error && (
        <span id={id + "-error"} className="error-text">
          {error}
        </span>
      )}
    </div>
  );
}
function ExpenseForm({ item, categories, onClose, onSave, onCreateCategory }) {
  const [form, setForm] = useState({
    title: item?.title || "",
    amount: item ? String(item.amount) : "",
    description: item?.description || "",
    expenseDate: item?.expenseDate || today(),
    categoryId: item ? String(item.categoryId) : "",
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const change = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setError("");
  };
  async function submit(e) {
    e.preventDefault();
    const errs = validateExpense(form);
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setBusy(true);
    try {
      await onSave({
        ...form,
        title: form.title.trim(),
        description: form.description || null,
        amount: Number(form.amount),
        categoryId: Number(form.categoryId),
      });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={item ? "Edit expense" : "New expense"}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit} noValidate>
        <Field label="Expense title" error={errors.title}>
          <input
            autoFocus
            value={form.title}
            onChange={(e) => change("title", e.target.value)}
            placeholder="e.g. Lunch at college"
            maxLength={100}
          />
        </Field>
        <Field label="Amount" error={errors.amount}>
          <div className="amount-input">
            <span>₹</span>
            <input
              value={form.amount}
              inputMode="decimal"
              onChange={(e) => change("amount", e.target.value)}
              placeholder="0.00"
            />
          </div>
        </Field>
        <div className="form-grid">
          <Field label="Date" error={errors.expenseDate}>
            <input
              type="date"
              max={today()}
              value={form.expenseDate}
              onChange={(e) => change("expenseDate", e.target.value)}
            />
          </Field>
          <Field label="Category" error={errors.categoryId}>
            <select
              value={form.categoryId}
              onChange={(e) => change("categoryId", e.target.value)}
            >
              <option value="">Select category</option>
              {categories.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {!categories.length && (
          <div className="form-note">
            You need a category before adding an expense.{" "}
            <button
              type="button"
              className="text-link"
              onClick={onCreateCategory}
            >
              Create one
            </button>
          </div>
        )}
        <Field label="Description" optional error={errors.description}>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => change("description", e.target.value)}
            maxLength={500}
            placeholder="What was this for?"
          />
        </Field>
        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}
        <div className="dialog-actions">
          <Button
            type="button"
            kind="secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy || !categories.length}
            icon={busy ? Loader2 : null}
          >
            {busy ? "Saving…" : item ? "Save changes" : "Add expense"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
function CategoryForm({ item, categories, onClose, onSave }) {
  const [name, setName] = useState(item?.name || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (!name.trim() || name.trim().length > 50) {
      setError("Enter a name of 1–50 characters.");
      return;
    }
    if (
      categories.some(
        (c) =>
          c.id !== item?.id &&
          c.name.toLowerCase() === name.trim().toLowerCase(),
      )
    ) {
      setError("This category already exists.");
      return;
    }
    setBusy(true);
    try {
      await onSave({ name: name.trim() });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={item ? "Edit category" : "New category"}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit} noValidate>
        <Field label="Category name" error={error}>
          <input
            autoFocus
            maxLength={50}
            placeholder="e.g. Food & Drinks"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
          />
        </Field>
        <div className="dialog-actions">
          <Button
            type="button"
            kind="secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : item ? "Save changes" : "Create category"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
function Confirm({ title, description, onConfirm, onClose, blocked = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog title={title} onClose={onClose} busy={busy}>
      <p className="confirm-description">{description}</p>
      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}
      <div className="dialog-actions">
        <Button kind="secondary" onClick={onClose} disabled={busy}>
          {blocked ? "Close" : "Cancel"}
        </Button>
        {!blocked && (
          <Button
            kind="danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onClose();
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Working…" : "Confirm"}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
export default function Workspace({ user, mode, setMode, logout, updateUser, passwordChanged }) {
  const [localTheme, setThemeState] = useState(() =>
    read("cashed-theme", "dark") === "light" ? "light" : "dark",
  );

  const dirtyRef = useRef(false);
  const [preview, setPreview] = useState(null);
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const appearance = preview || user?.preferences.appearance || localTheme;
  const theme = appearance === "system" ? (systemDark ? "dark" : "light") : appearance;
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const changed = () => setSystemDark(media.matches);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  const [month, setMonth] = useState(0);
  const [insightMonth, setInsightMonth] = useState(0);
  useEffect(() => {
    setMonth(0);
    setInsightMonth(0);
  }, [user?.preferences]);
  const [modal, setModal] = useState(null),
    [toast, setToast] = useState(null),
    [mobile, setMobile] = useState(false);
  const location = useLocation(),
    navigate = useNavigate(),
    client = useQueryClient();
  const scope = [mode, user?.id ?? "demo"];
  const api = useMemo(() => apiFor(mode), [mode]);
  const cats = useQuery({
      queryKey: [...scope, "categories"],
      queryFn: api.categories,
      refetchOnWindowFocus: mode === "live",
    }),
    ex = useQuery({
      queryKey: [...scope, "expenses"],
      queryFn: api.expenses,
      refetchOnWindowFocus: mode === "live",
    });
  const categories = cats.data || [],
    expenses = ex.data || [];
  const error = cats.error || ex.error,
    loading = cats.isPending || ex.isPending;
  const status = loading
    ? "Connecting…"
    : error
      ? "Not connected"
      : "Connected";
  const setTheme = (t) => {
    setThemeState(t);
    localStorage.setItem("cashed-theme", t);
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector("meta[name=theme-color]")
      ?.setAttribute("content", theme === "dark" ? "#101412" : "#F5F3EC");
  }, [theme]);
  useEffect(() => {
    setMobile(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);
  const refresh = () => client.invalidateQueries({ queryKey: scope });
  const save = async (fn, msg) => {
    await fn();
    // A successful write must not be submitted again if only the reload failed.
    try {
      await client.invalidateQueries({ queryKey: scope }, { throwOnError: true });
    } catch {
      setToast({ text: msg + " Refresh failed. Retry loading your data.", id: Date.now() });
      return;
    }
    setToast({ text: msg, id: Date.now() });
  };
  const onAdd = () => setModal({ type: "expense" }),
    onEdit = (item) => setModal({ type: "expense", item }),
    onDelete = (item) => setModal({ type: "deleteExpense", item });
  const onCategoryAdd = () => setModal({ type: "category" }),
    onCategoryEdit = (item) => setModal({ type: "category", item }),
    onCategoryDelete = (item) => setModal({ type: "deleteCategory", item });
  const close = () => setModal(null);
  const isSettings = location.pathname === "/settings";
  useEffect(() => {
    const handle = (e) => {
      if (e.key === "Escape") setMobile(false);
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {mobile && (
        <button
          className="mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={"sidebar " + (mobile ? "open" : "")}>
        <NavLink className="brand" to="/" aria-label="Cashed It home">
          <Asterisk className="brand-mark" size={31} strokeWidth={2.3} />
          <span>
            cashed it<span className="brand-dot">.</span>
          </span>
        </NavLink>
        <div className="sidebar-nav">
          <span className="nav-caption">Workspace</span>
          <nav aria-label="Main navigation">
            {NAV.slice(0, 4).map(([to, label, Icon]) => (
              <NavLink
                key={to}
                end={to === "/"}
                to={to}
                className={({ isActive }) =>
                  "nav-link " + (isActive ? "active" : "")
                }
              >
                <Icon size={19} strokeWidth={1.7} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              "nav-link " + (isActive ? "active" : "")
            }
          >
            <Settings size={19} strokeWidth={1.7} /> Settings
          </NavLink>
          {user ? <NavLink className="account-link" to="/settings">
            <span className="avatar">{initials(user.fullName)}</span>
            <span>{user.fullName}</span>
          </NavLink> : <div className="theme-toggle">
            <button
              aria-pressed={theme === "dark"}
              title="Dark theme"
              onClick={() => setTheme("dark")}
            >
              <Moon size={15} /> Dark
            </button>
            <button
              aria-pressed={theme === "light"}
              title="Light theme"
              onClick={() => setTheme("light")}
            >
              <Sun size={15} /> Light
            </button>
          </div>}
          <div className="sidebar-status">
            <span
              className={
                "status-dot " +
                (mode === "demo" || status === "Connected"
                  ? "online"
                  : "offline")
              }
            />
            <div>
              <strong>
                {mode === "demo"
                  ? "Demo workspace"
                  : status === "Connected"
                    ? "Backend connected"
                    : status}
              </strong>
              <span>
                {mode === "demo" ? "Local sample data" : "Spring Boot · MySQL"}
              </span>
            </div>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <div className="topbar">
          <div className="breadcrumb">
            <IconButton
              icon={Menu}
              label="Open navigation"
              onClick={() => setMobile(true)}
            />
            <span className="desktop-crumb">Workspace</span>
            <ChevronRight className="desktop-crumb" size={13} />
            <span>
              {NAV.find(([path]) => path === location.pathname)?.[1] ||
                "Overview"}
            </span>
          </div>
          <div className="top-actions">
            {mode === "demo" && (
              <button
                className="demo-badge"
                onClick={() => navigate("/settings")}
              >
                <FlaskConical size={13} /> Demo mode
              </button>
            )}
            <span className="top-date">
              {user ? formatDate(today(), user.preferences.dateFormat) : new Date().toLocaleDateString("en-IN", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </span>
            {user ? (
              <details className="profile" onBlur={e => {
                if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
              }} onKeyDown={e => { if (e.key === "Escape") e.currentTarget.open = false; }}>
                <summary className="avatar" aria-label="Account menu">{initials(user.fullName)}</summary>
                <div className="profile-card">
                  <strong>{user.fullName}</strong>
                  <span>{user.email}</span>
                  <button onClick={e => { e.currentTarget.closest("details").open = false; navigate("/settings"); }}>Settings</button>
                  <button onClick={() => { if (!dirtyRef.current || window.confirm("Discard unsaved changes and sign out?")) logout(); }}>Sign out</button>
                </div>
              </details>
            ) : <button className="btn secondary" onClick={() => setMode("live")}>Exit demo</button>}
          </div>
        </div>
        <main id="main-content" className="main-content">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22 }}
              className="page"
            >
              {!isSettings && loading ? (
                <>
                  <PageTitle
                    title={
                      NAV.find(([p]) => p === location.pathname)?.[1] ||
                      "Overview"
                    }
                    subtitle="Loading your workspace…"
                  />
                  <Loading />
                </>
              ) : !isSettings && error ? (
                <>
                  <PageTitle
                    title={
                      NAV.find(([p]) => p === location.pathname)?.[1] ||
                      "Overview"
                    }
                  />
                  <ErrorPanel
                    error={error}
                    retry={refresh}
                    onDemo={mode === "live" ? () => setMode("demo") : null}
                  />
                </>
              ) : (
                <DateStyle.Provider value={user?.preferences.dateFormat || "medium"}>
                <Routes location={location}>
                  <Route
                    path="/"
                    element={
                      <Overview
                        user={user}
                        expenses={expenses}
                        month={month}
                        setMonth={setMonth}
                        onAdd={onAdd}
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    }
                  />
                  <Route
                    path="/expenses"
                    element={
                      <Expenses
                        expenses={expenses}
                        categories={categories}
                        onAdd={onAdd}
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    }
                  />
                  <Route
                    path="/categories"
                    element={
                      <Categories
                        expenses={expenses}
                        categories={categories}
                        onAdd={onCategoryAdd}
                        onEdit={onCategoryEdit}
                        onDelete={onCategoryDelete}
                      />
                    }
                  />
                  <Route
                    path="/insights"
                    element={
                      <Insights user={user}
                        expenses={expenses}
                        month={insightMonth}
                        setMonth={setInsightMonth}
                      />
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      user ? <AccountSettings user={user} updateUser={updateUser} passwordChanged={passwordChanged}
                        preview={setPreview} dirtyRef={dirtyRef} setMode={setMode}
                        notify={text => setToast({text,id:Date.now()})} /> : <SettingsPage
                        theme={theme}
                        setTheme={setTheme}
                        mode={mode}
                        setMode={setMode}
                        status={status}
                        onReset={() => setModal({ type: "reset" })}
                      />
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes></DateStyle.Provider>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
        <footer className="footer">
          <span>cashed it.</span>
          <span>Personal expense tracker · INR</span>
        </footer>
      </div>
      {modal?.type === "expense" && (
        <ExpenseForm
          key={modal.item?.id || "new"}
          item={modal.item}
          categories={categories}
          onClose={close}
          onCreateCategory={onCategoryAdd}
          onSave={(data) =>
            save(
              () =>
                modal.item
                  ? api.updateExpense(modal.item.id, data)
                  : api.createExpense(data),
              modal.item ? "Expense updated." : "Expense added.",
            )
          }
        />
      )}
      {modal?.type === "category" && (
        <CategoryForm
          key={modal.item?.id || "new"}
          item={modal.item}
          categories={categories}
          onClose={close}
          onSave={(data) =>
            save(
              () =>
                modal.item
                  ? api.updateCategory(modal.item.id, data)
                  : api.createCategory(data),
              modal.item ? "Category updated." : "Category created.",
            )
          }
        />
      )}
      {modal?.type === "deleteExpense" && (
        <Confirm
          title="Delete expense?"
          description={`“${modal.item.title}” will be permanently removed from this workspace.`}
          onClose={close}
          onConfirm={() =>
            save(() => api.deleteExpense(modal.item.id), "Expense deleted.")
          }
        />
      )}
      {modal?.type === "deleteCategory" && (
        <Confirm
          title="Delete category?"
          blocked={expenses.some(
            (e) => String(e.categoryId) === String(modal.item.id),
          )}
          description={
            expenses.some((e) => String(e.categoryId) === String(modal.item.id))
              ? "This category still contains expenses. Move or delete those expenses before removing the category."
              : `“${modal.item.name}” will be removed. This cannot be undone.`
          }
          onClose={close}
          onConfirm={() =>
            save(() => api.deleteCategory(modal.item.id), "Category deleted.")
          }
        />
      )}
      {modal?.type === "reset" && (
        <Confirm
          title="Reset demo workspace?"
          description="This removes changes made to the demo and restores sample data. Your live MySQL records are unaffected."
          onClose={close}
          onConfirm={() =>
            save(async () => resetDemo(), "Demo workspace reset.")
          }
        />
      )}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
          >
            <CheckCircle2 size={19} />
            <span>{toast.text}</span>
            <IconButton
              label="Dismiss notification"
              icon={X}
              onClick={() => setToast(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
