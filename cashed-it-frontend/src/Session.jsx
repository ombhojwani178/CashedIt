import React, { useEffect, useState, useCallback, useRef } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Asterisk, ArrowRight, Moon, Sun } from "lucide-react";
import { motion } from "motion/react";
import Workspace from "./App.jsx";
import { auth, loadCsrf } from "./api.js";

function Access({ register, onLogin, demo, notice }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [light, setLight] = useState(document.documentElement.dataset.theme === "light");
  const navigate = useNavigate();

  function toggleTheme() {
    const theme = light ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("cashed-theme", theme);
    setLight(!light);
  }

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.email = data.email.trim();
    if (register) data.fullName = data.fullName.trim();
    if (new TextEncoder().encode(data.password).length > 72) {
      setError("Use a password of at most 72 UTF-8 bytes.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (register) {
        await auth.register(data);
        navigate("/login", { replace: true, state: { registered: true } });
      } else {
        await onLogin(data);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="access">
      <header>
        <div className="brand"><Asterisk className="brand-mark" size={31} /><span>cashed it<span className="brand-dot">.</span></span></div>
        <button aria-label="Switch theme" className="avatar" onClick={toggleTheme}>{light ? <Moon size={17}/> : <Sun size={17}/>}</button>
      </header>
      <motion.section className="access-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <span className="eyebrow">Personal spending</span>
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p>{register ? "Start with a private space for your expenses." : "Sign in to your spending dashboard."}</p>
        <form onSubmit={submit}>
          {register && <label className="field">Full name
            <input name="fullName" autoComplete="name" required maxLength={100} pattern=".*\S.*" />
          </label>}
          <label className="field">Email address
            <input name="email" type="email" autoComplete="email" maxLength={254} required />
          </label>
          <label className="field">Password
            <input name="password" type="password" autoComplete={register ? "new-password" : "current-password"}
              minLength={register ? 12 : 1} maxLength={72} required />
            {register && <small>At least 12 characters, up to 72 UTF-8 bytes.</small>}
          </label>
          {(error || notice) && <p role="alert" className={error ? "auth-error" : ""}>{error || notice}</p>}
          <button disabled={busy} className="btn primary">{busy ? "Please wait…" : register ? "Create account" : "Sign in"}<ArrowRight size={16}/></button>
        </form>
        <p>{register ? "Already registered? " : "New to Cashed It? "}
          <Link to={register ? "/login" : "/register"}>{register ? "Sign in" : "Create account"}</Link>
        </p>
        <button className="demo-link" disabled={busy} onClick={demo}>Explore with demo data</button>
      </motion.section>
    </main>
  );
}

export default function Session() {
  const client = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true });
  const channel = useRef(null);
  const generation = useRef(0);

  const change = useCallback(next => {
    generation.current++;
    client.clear();
    setState(next);
  }, [client]);

  const restore = useCallback(async () => {
    change({ loading: true });
    const version = generation.current;
    try {
      const user = await auth.me();
      await loadCsrf();
      if (generation.current === version) change({ user });
    } catch (e) {
      if (generation.current === version) change({ notice: e.status === 401 ? "" : e.message });
    }
  }, [change]);

  useEffect(() => {
    restore();
    return () => { generation.current++; };
  }, [restore]);

  useEffect(() => {
    if (state.demo) return;
    const bus = new BroadcastChannel("cashed-session");
    channel.current = bus;
    bus.onmessage = restore;
    const expire = () => change({ notice: "Session expired or changed. Please sign in again." });
    window.addEventListener("session-expired", expire);
    return () => {
      bus.close();
      channel.current = null;
      window.removeEventListener("session-expired", expire);
    };
  }, [restore, change, state.demo]);

  useEffect(() => {
    if (!state.user) return;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(restore, 30 * 60 * 1000);
    };
    reset();
    window.addEventListener("live-response", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("live-response", reset);
    };
  }, [state.user, restore]);

  async function login(data) {
    const user = await auth.login(data);
    await loadCsrf();
    change({ user });
    channel.current?.postMessage("changed");
    navigate("/", { replace: true });
  }

  function updateUser(user) {
    setState(previous => previous.user?.id === user.id ? { user } : previous);
  }

  function passwordChanged() {
    change({ notice: "Password updated. Sign in again on each device." });
    channel.current?.postMessage("changed");
    navigate("/login", { replace: true });
  }

  async function logout() {
    change({ loading: true });
    try {
      await auth.logout();
      change({});
      channel.current?.postMessage("changed");
      navigate("/login", { replace: true });
    } catch {
      change({ logoutFailed: true });
    }
  }

  function setMode(mode) {
    if (mode === "demo") change({ demo: true });
    else restore();
    navigate("/", { replace: true });
  }

  const register = location.pathname === "/register";
  const access = register || location.pathname === "/login";
  if (state.loading) return <main className="session-status" role="status"><Asterisk/> Checking your session…</main>;
  if (state.logoutFailed) return <main className="session-status">Sign-out could not be confirmed.<button className="btn primary" onClick={logout}>Retry sign out</button></main>;
  if (!state.user && !state.demo) {
    if (!access) return <Navigate to="/login" replace />;
    return <Access key={location.pathname} register={register} onLogin={login} demo={() => setMode("demo")}
      notice={state.notice || (location.state?.registered ? "Account created. Please sign in." : "")} />;
  }
  if (access) return <Navigate to="/" replace />;
  return <Workspace key={state.user?.id ?? "demo"} mode={state.demo ? "demo" : "live"}
    user={state.user} updateUser={updateUser} passwordChanged={passwordChanged} setMode={setMode} logout={logout} />;
}
