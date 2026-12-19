import Carousel from "./Carousel";
import { LanguagePicker, useLang } from "./Language";
import Assistant from "./Assistant";
import { api, loadAuth, saveAuth, setUnauthorizedHandler } from "./api";
import React, { useEffect, useRef, useState } from "react";
import {
  Sprout,
  Tractor,
  CloudSun,
  ScanLine,
  Droplets,
  ClipboardList,
  ArrowRight,
  CircleHelp,
  X,
  UserRound,
  ChevronDown,
  Mail,
  Lock,
} from "lucide-react";
import "./portal.css";

const services = [
  {
    icon: Tractor,
    title: "My farms",
    detail: "Add a field or update your crop and soil details.",
    action: "Manage farms",
    tone: "green",
  },
  {
    icon: CloudSun,
    title: "Weather alerts",
    detail: "Check the forecast and see upcoming risks.",
    action: "View forecast",
    tone: "blue",
  },
  {
    icon: ScanLine,
    title: "Crop scan",
    detail: "Take a photo or upload one from your device.",
    action: "Scan a crop",
    tone: "gold",
  },
  {
    icon: Droplets,
    title: "Crop care",
    detail: "Review irrigation advice and field tasks.",
    action: "View care plan",
    tone: "teal",
  },
  {
    icon: ClipboardList,
    title: "Activity log",
    detail: "Record observations and track completed work.",
    action: "View activity",
    tone: "purple",
  },
];

function Login({ target, close, finish }) {
  const { t: tr } = useLang();
  const [authMode, setAuthMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const emailInput = useRef(null);

  useEffect(() => {
    emailInput.current?.focus();
  }, [authMode]);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      return setError("Enter your email and password.");
    }
    if (authMode === "signup" && password.length < 8) {
      return setError("Password must be at least 8 characters.");
    }
    setBusy(true);
    try {
      const result =
        authMode === "signup"
          ? await api.auth.signup({
              email: cleanEmail,
              password,
              full_name: fullName.trim(),
            })
          : await api.auth.login({ email: cleanEmail, password });
      saveAuth({ user: result.user, access_token: result.access_token });
      finish(result.user, target);
    } catch (err) {
      setError(err.message || "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="login-form">
      <div className="row">
        <div className="login-symbol">
          {authMode === "signup" ? <UserRound /> : <Lock />}
        </div>
        <button type="button" aria-label={tr("Close login")} onClick={close}>
          <X />
        </button>
      </div>
      <h2 id="dialog-title">
        {tr(authMode === "signup" ? "Create account" : "Farmer login")}
      </h2>
      <p>
        {tr("Continue to")}{" "}
        <strong>
          {tr(target ? services[target - 1].title : "Farm overview")}
        </strong>
      </p>
      <div className="auth-tabs" role="tablist" aria-label={tr("Account mode")}>
        <button
          type="button"
          role="tab"
          aria-selected={authMode === "login"}
          onClick={() => {
            setAuthMode("login");
            setError("");
          }}
        >
          {tr("Sign in")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={authMode === "signup"}
          onClick={() => {
            setAuthMode("signup");
            setError("");
          }}
        >
          {tr("Register")}
        </button>
      </div>
      {authMode === "signup" && (
        <>
          <label htmlFor="full-name">{tr("Full name")}</label>
          <input
            id="full-name"
            type="text"
            autoComplete="name"
            maxLength={80}
            placeholder={tr("e.g. Ravi Kumar")}
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setError("");
            }}
          />
        </>
      )}
      <label htmlFor="email" className="icon-label">
        <Mail size={14} aria-hidden="true" /> {tr("Email address")}
      </label>
      <input
        id="email"
        ref={emailInput}
        type="email"
        required
        autoComplete="email"
        placeholder={tr("farmer@example.com")}
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setError("");
        }}
      />
      <label htmlFor="password" className="icon-label">
        <Lock size={14} aria-hidden="true" /> {tr("Password")}
      </label>
      <input
        id="password"
        type="password"
        required
        minLength={authMode === "signup" ? 8 : 1}
        autoComplete={authMode === "signup" ? "new-password" : "current-password"}
        placeholder={
          authMode === "signup"
            ? tr("At least 8 characters")
            : tr("Enter your password")
        }
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setError("");
        }}
      />
      {error && <p role="alert">{tr(error)}</p>}
      <button className="primary" type="submit" disabled={busy}>
        {tr(
          busy
            ? "Please wait…"
            : authMode === "signup"
              ? "Create account"
              : "Sign in",
        )}
        <ArrowRight size={20} />
      </button>
    </form>
  );
}

function Popup({ children, close }) {
  const dlg = useRef(null);
  useEffect(() => {
    const element = dlg.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dlg}
      aria-labelledby="dialog-title"
      onCancel={close}
      className="portal-dialog"
      onClick={(e) => {
        if (e.target === dlg.current) close();
      }}
    >
      {children}
    </dialog>
  );
}

export default function Portal({ Dashboard }) {
  const { t: tr } = useLang();
  const [user, setUser] = useState(() => loadAuth()?.user || null);
  const [checking, setChecking] = useState(() => Boolean(loadAuth()?.access_token));
  const [target, setTarget] = useState(0);
  const [popup, show] = useState("");
  const [menu, expand] = useState(false);
  const trigger = useRef(null);
  const group = useRef(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setChecking(false);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const existing = loadAuth();
    if (!existing?.access_token) {
      setChecking(false);
      return;
    }
    let active = true;
    api.auth
      .me()
      .then((me) => {
        if (!active) return;
        saveAuth({ user: me, access_token: existing.access_token });
        setUser(me);
      })
      .catch(() => {
        if (!active) return;
        saveAuth(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!menu) return;
    function outside(e) {
      if (!group.current?.contains(e.target)) expand(false);
    }
    function key(e) {
      if (e.key === "Escape") {
        expand(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [menu]);

  function login(index = 0) {
    expand(false);
    setTarget(index);
    show("login");
  }
  function close() {
    show("");
  }
  function finishLogin(signedInUser, destination) {
    close();
    setTarget(destination);
    setUser(signedInUser);
    window.scrollTo(0, 0);
  }
  function signOut() {
    saveAuth(null);
    setUser(null);
    window.scrollTo(0, 0);
  }

  if (checking) {
    return (
      <main className="portal">
        <div className="portal-content" style={{ padding: "4rem 1.5rem" }}>
          <p role="status">{tr("Checking your session…")}</p>
        </div>
      </main>
    );
  }

  if (user) {
    return <Dashboard user={user} firstPage={target} signOut={signOut} />;
  }

  return (
    <main className="portal">
      <nav aria-label={tr("Farmer portal")} className="portal-nav">
        <div className="brand">
          <Sprout size={34} color="#16833f" />
          AgriShield
        </div>
        <div
          className="service-menu"
          ref={group}
          onMouseEnter={() => {
            if (!menu && window.matchMedia("(hover: hover)").matches)
              expand("hover");
          }}
          onMouseLeave={() => {
            if (menu === "hover") expand(false);
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) expand(false);
          }}
        >
          <button
            ref={trigger}
            aria-expanded={!!menu}
            aria-controls="service-list"
            onClick={() => expand(menu === true ? false : true)}
          >
            {tr("Farmer services")}
            <ChevronDown size={16} />
          </button>
          {menu && (
            <div id="service-list">
              {services.map(({ icon: Icon, title }, i) => (
                <button key={tr(title)} onClick={() => login(i + 1)}>
                  <Icon size={19} />
                  {tr(title)}
                </button>
              ))}
            </div>
          )}
        </div>
        <LanguagePicker />
        <Assistant route={login} hidden={!!popup} />
        <button
          className="help"
          aria-label={tr("Help")}
          onClick={() => show("help")}
        >
          <CircleHelp size={19} />
          <span>{tr("Help")}</span>
        </button>
        <button className="primary" onClick={() => login()}>
          <UserRound size={18} />
          {tr("Farmer login")}
        </button>
      </nav>
      <Carousel login={login} blocked={!!popup || !!menu} />
      <div
        className="portal-content services"
        aria-label={tr("Farm tools")}
        role="group"
      >
        {services.map(({ title, icon: Icon, detail, action, tone }, i) => (
          <button
            key={tr(title)}
            className={"service " + tone}
            onClick={() => login(i + 1)}
          >
            <div className="service-symbol">
              <Icon size={27} />
            </div>
            <strong>{tr(title)}</strong>
            <span>{tr(detail)}</span>
            <b>
              {tr(action)} <ArrowRight size={18} />
            </b>
          </button>
        ))}
      </div>
      <footer className="portal-content">
        <span>{tr("AgriShield farmer portal")}</span>
        <small>{tr("Connected to AgriShield API")}</small>
      </footer>
      {popup && (
        <Popup close={close}>
          {popup === "login" ? (
            <Login target={target} close={close} finish={finishLogin} />
          ) : (
            <div className="help-content">
              <div className="row space">
                <h2 id="dialog-title">{tr("Getting started")}</h2>
                <button aria-label={tr("Close help")} onClick={close}>
                  <X />
                </button>
              </div>
              <p>
                {tr(
                  "Create an account or sign in with your email and password to manage your farms, tasks, weather forecasts, and crop scans.",
                )}
              </p>
              <p>
                {tr(
                  "Use Crop scan to capture or upload a leaf photo. Uploaded photos are saved to your account history; automated disease diagnosis is not configured yet.",
                )}
              </p>
              <button className="primary" onClick={() => login()}>
                {tr("Farmer login")}
                <ArrowRight size={18} />
              </button>
            </div>
          )}
        </Popup>
      )}
    </main>
  );
}
