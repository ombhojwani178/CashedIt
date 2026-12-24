import React, {useEffect, useState, useRef} from "react";
import {useBlocker, useBeforeUnload} from "react-router-dom";
import {useQuery} from "@tanstack/react-query";
import {Download, Eye, EyeOff, Monitor, Moon, Sun} from "lucide-react";
import {account} from "./api.js";
import {formatDate} from "./finance.js";
import {initials, download, passwordIssue, passwordStrength} from "./account.js";

const empty = {currentPassword:"", newPassword:"", confirmPassword:""};
const themes = [["dark",Moon], ["light",Sun], ["system",Monitor]];

function Secret({field, label, value, onChange}) {
  const [visible, show] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return <div className="field">
    <label htmlFor={field}>{label}</label>
    <div className="secret-input">
      <input id={field} type={visible ? "text" : "password"} required maxLength={72}
        autoComplete={field === "currentPassword" ? "current-password" : "new-password"}
        value={value} onChange={e => onChange(e.target.value)} />
      <button type="button" aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
        aria-pressed={visible} onClick={() => show(!visible)}><Icon size={17}/></button>
    </div>
  </div>;
}

function Actions({busy, disabled, cancel, label = "Save changes"}) {
  return <div className="account-actions">
    <button type="button" className="btn secondary" disabled={busy} onClick={cancel}>Cancel</button>
    <button className="btn primary" disabled={busy || disabled}>{busy ? "Saving…" : label}</button>
  </div>;
}

export default function AccountSettings({user, updateUser, passwordChanged, preview, notify, setMode, dirtyRef}) {
  const [name, setName] = useState(user.fullName);
  const [prefs, setPrefs] = useState(user.preferences);
  const [secret, setSecret] = useState(empty);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);
  const bypass = useRef(false);
  const stats = useQuery({queryKey:["live",user.id,"statistics"], queryFn:account.statistics, staleTime:0});
  const changed = Object.keys(prefs).some(k => prefs[k] !== user.preferences[k]);
  const dirty = changed || name !== user.fullName || Object.values(secret).some(Boolean);
  const issue = passwordIssue(secret);
  const length = secret.newPassword.length;
  const score = passwordStrength(secret.newPassword);
  const strength = ["", "Weak", "Fair", "Good", "Strong"][score];
  useEffect(() => {
    dirtyRef.current = dirty;
    return () => { dirtyRef.current = false; };
  }, [dirty, dirtyRef]);
  useEffect(() => () => preview(null), [preview]);
  useBlocker(() => dirty && !bypass.current && !window.confirm("Discard unsaved changes?"));
  useBeforeUnload(e => {
    if (dirty && !bypass.current) { e.preventDefault(); e.returnValue = ""; }
  });

  async function run(section, action, success) {
    setBusy(section);
    setError(null);
    try {
      await action();
      if (success) notify(success);
    } catch (e) {
      setError({section, message:e.message});
    } finally {
      setBusy("");
    }
  }
  const failure = section => error?.section === section &&
    <p role="alert" className="account-error">{error.message}</p>;

  function select(label, key, options) {
    return <label className="field">{label}
      <select value={prefs[key]} onChange={e => setPrefs({...prefs,
        [key]:key === "monthStart" ? Number(e.target.value) : e.target.value})}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>;
  }

  return <div className="account">
    <header className="page-heading"><div><h1>Settings</h1><p>Manage your profile, security and spending preferences.</p></div></header>
    <fieldset disabled={!!busy} className="account-sheet">
      <form onSubmit={e => {
        e.preventDefault();
        run("name", async () => {
          const saved = await account.rename(name.trim());
          updateUser(saved);
          setName(saved.fullName);
        }, "Profile saved.");
      }}>
        <h2>Personal information</h2>
        <div className="account-identity">
          <span className="avatar">{initials(user.fullName)}</span>
          <div><strong>{user.fullName}</strong>
            <p>Joined {formatDate(user.createdAt.slice(0,10),user.preferences.dateFormat)}</p>
            <p>{stats.isPending ? "Loading totals…" : stats.isError ? "Totals unavailable" :
              stats.data.transactions + " transactions · " + stats.data.categories + " categories"}</p>
          </div>
        </div>
        <div className="account-grid">
          <label className="field">Full name<input value={name} required maxLength={100} onChange={e => setName(e.target.value)} /></label>
          <label className="field">Email address · read only<input value={user.email} readOnly /></label>
        </div>
        {failure("name")}
        <Actions busy={busy==="name"} disabled={!name.trim() || name.trim()===user.fullName}
          cancel={() => {setName(user.fullName);setError(null);}}/>
      </form>
      <form onSubmit={e => {
        e.preventDefault();
        if (issue || !window.confirm("Change password and sign out on every device? Other unsaved changes will be lost.")) return;
        run("password", async () => {
          await account.password(secret);
          bypass.current = true;
          passwordChanged();
        });
      }}>
        <h2>Security</h2>
        <p>Changing your password signs you out on all devices. Use at least 12 characters and at most 72 UTF-8 bytes.</p>
        <div className="account-secrets">
          {Object.keys(empty).map((key,i) => <Secret key={key} field={key}
            label={["Current password","New password","Confirm new password"][i]} value={secret[key]}
            onChange={value => setSecret({...secret,[key]:value})}/>)}
        </div>
        {length > 0 && <p className="strength"><meter min="0" max="4" value={score} aria-label="Estimated password strength"/> Estimated strength · {strength}</p>}
        <p aria-live="polite">{Object.values(secret).some(Boolean) && (issue || "Passwords match.")}</p>
        {failure("password")}
        <Actions busy={busy==="password"} disabled={!!issue} label="Change password"
          cancel={() => {setSecret(empty);setError(null);}}/>
      </form>
      <form onSubmit={e => {
        e.preventDefault();
        run("prefs", async () => {
          const preferences = await account.preferences(prefs);
          updateUser({...user, preferences});
          preview(null);
        }, "Preferences saved.");
      }}>
        <h2>Appearance</h2>
        <div className="account-themes">
          {themes.map(([value, Icon]) => <button key={value} type="button" aria-pressed={prefs.appearance===value}
            onClick={() => {setPrefs({...prefs,appearance:value}); preview(value);}}>
            <Icon size={17}/>{value}</button>)}
        </div>
        <h2>Financial preferences</h2>
        <div className="account-grid">
          {select("Date format","dateFormat",[["medium","24 Dec 2026"],["dmy","24/12/2026"],["mdy","12/24/2026"],["iso","2026-12-24"]])}
          {select("Dashboard range","dashboardRange",[["month","Financial month"],["week","This week"]])}
          {select("First day of the week","weekStart",[["monday","Monday"],["sunday","Sunday"]])}
          {select("Financial month starts on","monthStart",Array.from({length:28},(_,i)=>[i+1,"Day "+(i+1)]))}
          <label className="field">Currency<input value="INR · Indian rupee" readOnly /></label>
        </div>
        {failure("prefs")}
        <Actions busy={busy==="prefs"} disabled={!changed} label="Save preferences"
          cancel={() => {setPrefs(user.preferences);preview(null);setError(null);}}/>
      </form>
      <section>
        <h2>Data management</h2>
        <p>Download all dates for your account. Keep these files private.</p>
        {["expenses","categories","financial"].map((kind,i) =>
          <button className="download-row" key={kind} onClick={() => run(kind, async () =>
            download(await account.export(), kind), "Download started.")}>
            {busy===kind ? "Preparing…" : ["Expenses · CSV","Categories · CSV","All financial data · JSON"][i]}<Download size={16}/>
          </button>)}
        {error && ["expenses","categories","financial"].includes(error.section) && failure(error.section)}
        <button className="btn secondary" onClick={() => {
          if (!dirty || window.confirm("Discard changes and open the local demo?")) {
            bypass.current = true;
            setMode("demo");
          }
        }}>Explore demo workspace</button>
      </section>
    </fieldset>
  </div>;
}
