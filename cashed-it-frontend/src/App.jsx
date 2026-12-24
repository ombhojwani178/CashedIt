import Analytics,{ReportButtons} from "./Analytics.jsx";
import Recurring from "./Recurring.jsx";
import {Repeat} from "lucide-react";
import Budgets from "./Budgets.jsx";
import {Target} from "lucide-react";
import {Accounts,Transactions,Editor,EntryFields,initialEntry,cleanEntry} from "./Ledger.jsx";
import {financeApi,example} from "./ledger.js";
import {Landmark} from "lucide-react";
import AccountSettings from "./AccountSettings.jsx";
import { initials } from "./account.js";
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

import { apiFor, resetDemo } from "./api.js";
import {today,formatDate,formatMoney,toCents} from "./finance.js";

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
  ["/transactions", "Transactions", ReceiptText],
  ["/accounts","Accounts",Landmark],
  ["/budgets","Budgets",Target],
  ["/recurring","Recurring",Repeat],
  ["/categories", "Categories", Tags],
  ["/analytics", "Analytics", ChartNoAxesCombined],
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
            const stats = expenses.find(e=>e.categoryId===c.id);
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
                <h2>{c.name}</h2><small>{c.kind||"EXPENSE"}</small>
                <span className="muted small">
                  {stats?.quantity||0} transactions
                </span>
                <div className="category-total">
                  <span className="muted tiny">All-time total</span>
                  <strong className="mono">{money(toCents(stats?.amount||0))}</strong>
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
          transactions. Live data belongs to your signed-in account.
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
function CategoryForm({ item, categories, onClose, onSave }) {
  const [kind,setKind]=useState(item?.kind||"EXPENSE");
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
          (c.kind || "EXPENSE")===kind && c.id !== item?.id &&
          c.name.toLowerCase() === name.trim().toLowerCase(),
      )
    ) {
      setError("This category already exists.");
      return;
    }
    setBusy(true);
    try {
      await onSave({ name: name.trim(),kind });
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
        <label className="field">Category type<select value={kind} disabled={!!item} onChange={e=>setKind(e.target.value)}><option value="EXPENSE">Expense</option><option value="INCOME">Income</option></select></label>
        {kind==="INCOME"&&!item&&<p className="muted small">Suggestions · Salary, Internship Stipend, Freelancing, Pocket Money, Scholarship, Business, Interest, Dividends, Gifts, Other</p>}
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
  const [modal, setModal] = useState(null),
    [toast, setToast] = useState(null),
    [mobile, setMobile] = useState(false);
  const location = useLocation(),
    navigate = useNavigate(),
    client = useQueryClient();
  const scope = [mode, user?.id ?? "demo"];
  const api = useMemo(() => apiFor(mode), [mode]);
  const finance=useMemo(()=>financeApi(mode),[mode]);
  const wallets=useQuery({queryKey:[...scope,"accounts"],queryFn:()=>finance.get("accounts")});
  const accounts=wallets.data||[];
  const cats = useQuery({
      queryKey: [...scope, "categories"],
      queryFn: mode==="demo"?()=>example().categories:api.categories,
      refetchOnWindowFocus: mode === "live",
    }),
    ex = useQuery({
      queryKey: [...scope, "categoryTotals"],
      queryFn: ()=>finance.get("categories/totals"),
      refetchOnWindowFocus: mode === "live",
    });
  const categories = cats.data || [],
    expenses = ex.data || [];
  const error = cats.error || ex.error || wallets.error,
    loading = cats.isPending || ex.isPending || wallets.isPending;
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
  const editEntry=item=>setModal({type:"entry",item});
  const shared={accounts,categories,api:finance,scope,prefs:user?.preferences,save,edit:editEntry};
  const onAdd = () => accounts.some(a=>!a.archived)?editEntry(null):navigate("/accounts");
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
            {NAV.slice(0,-1).map(([to, label, Icon]) => (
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
            <button className="btn primary global-add" onClick={onAdd} aria-label="Add transaction"><Plus size={16}/><span>Add transaction</span></button>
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

                <Routes location={location}>
                  <Route
                    path="/"
                    element={
                      <Analytics shared={shared} user={user} overview/>
                    }
                  />
                  <Route path="/insights" element={<Navigate to="/analytics" replace/>}/>
                  <Route path="/expenses" element={<Navigate to="/transactions" replace/>}/>
                  <Route path="/budgets" element={<Budgets {...shared}/>}/>
                  <Route path="/recurring" element={<Recurring {...shared}/>}/>
                  <Route path="/accounts" element={<Accounts {...shared}/>}/>
                  <Route path="/transactions" element={<Transactions {...shared} Reports={ReportButtons}/>}/>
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
                    path="/analytics"
                    element={
                      <Analytics shared={shared} user={user}/>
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
                </Routes>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
        <footer className="footer">
          <span>cashed it.</span>
          <span>Personal expense tracker · INR</span>
        </footer>
      </div>
      {modal?.type==="entry"&&<Editor title={modal.item?"Edit transaction":"Add transaction"} close={close}
        initial={modal.item||initialEntry(accounts)} onSave={r=>save(()=>finance.write("transactions",r.id,cleanEntry(r)),"Transaction saved.")}>
        {form=><EntryFields {...{form,accounts,categories}}/>}
      </Editor>}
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
