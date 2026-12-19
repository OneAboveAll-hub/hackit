import Carousel from "./Carousel";
import { LanguagePicker, useLang } from "./Language";
import Assistant from "./Assistant";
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
  ArrowLeft,
  UserRound,
  ChevronDown,
  Smartphone,
  KeyRound,
  RefreshCw,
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
const sessionKey = "agri-demo-session-v12";
const demoNumber = "0000000000";
function resumeDemo() {
  try {
    return sessionStorage.getItem(sessionKey) === "active";
  } catch {
    return false;
  }
}

// These numbers are deliberately public demo values. Production login and
// session verification belong on the server. No phone or code is persisted.
function Login({ target, close, finish }) {
  const { t: tr } = useLang();
  const [number, setNumber] = useState(demoNumber);
  const [code, setCode] = useState("");
  const [entry, setEntry] = useState("");
  const [error, setError] = useState("");
  const otpInput = useRef(null);
  useEffect(() => {
    if (code) otpInput.current?.focus();
  }, [code]);
  function issue() {
    let next = String(100000 + Math.floor(Math.random() * 900000));
    if (next === code) next = String(+code === 999999 ? 100000 : +code + 1);
    setCode(next);
    setEntry("");
    setError("");
  }
  function submit(e) {
    e.preventDefault();
    if (!code) {
      if (number !== demoNumber)
        return setError(
          "Use 0000000000 for the demo. Please leave out personal numbers.",
        );
      issue();
      return;
    }
    if (entry !== code)
      return setError(
        "That code doesn’t match. Enter the six digits shown above.",
      );
    finish(target);
  }
  return (
    <form onSubmit={submit} autoComplete="off" className="login-form">
      <div className="row">
        <div className="login-symbol">
          {code ? <KeyRound /> : <Smartphone />}
        </div>
        <button type="button" aria-label={tr("Close login")} onClick={close}>
          <X />
        </button>
      </div>
      <h2 id="dialog-title">{tr(code ? "Enter demo OTP" : "Farmer login")}</h2>
      <p>
        {tr("Continue to")}{" "}
        <strong>
          {tr(target ? services[target - 1].title : "Farm overview")}
        </strong>
      </p>
      {!code ? (
        <>
          <label htmlFor="mobile">{tr("Demo mobile number")}</label>
          <div className="phone-field">
            <b>+91</b>
            <input
              id="mobile"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              autoComplete="off"
              value={number}
              aria-describedby="demo-note"
              onChange={(e) => {
                setNumber(e.target.value.replace(/[^0-9]/g, ""));
                setError("");
              }}
            />
          </div>
          <small id="demo-note">
            {tr(
              "Use 0000000000. The code appears on this screen. No SMS is sent.",
            )}
          </small>
        </>
      ) : (
        <>
          <div className="demo-code" role="status">
            {tr("Demo OTP")} <b>{code}</b>
          </div>
          <label htmlFor="otp">{tr("Six-digit code")}</label>
          <input
            id="otp"
            ref={otpInput}
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            placeholder={tr("Enter code")}
            value={entry}
            onChange={(e) => {
              setEntry(e.target.value.replace(/[^0-9]/g, ""));
              setError("");
            }}
          />
        </>
      )}
      {error && <p role="alert">{tr(error)}</p>}
      <button className="primary" type="submit">
        {tr(code ? "Verify & sign in" : "Get demo OTP")}
        <ArrowRight size={20} />
      </button>
      {code && (
        <div className="row space">
          <button
            type="button"
            onClick={() => {
              setCode("");
              setEntry("");
              setError("");
            }}
          >
            <ArrowLeft size={16} />
            {tr("Back")}
          </button>
          <button type="button" onClick={issue}>
            <RefreshCw size={16} />
            {tr("New code")}
          </button>
        </div>
      )}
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
  const [active, setActive] = useState(resumeDemo);
  const [target, setTarget] = useState(0);
  const [popup, show] = useState("");
  const [menu, expand] = useState(false);
  const trigger = useRef(null);
  const group = useRef(null);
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
  function session(value) {
    try {
      if (value) sessionStorage.setItem(sessionKey, "active");
      else sessionStorage.removeItem(sessionKey);
    } catch {
      /* in-memory demo only */
    }
    close();
    setActive(value);
    window.scrollTo(0, 0);
  }
  if (active)
    return <Dashboard firstPage={target} signOut={() => session(false)} />;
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
          onMouseEnter={(e) => {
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
        <small>{tr("Demo mode · Sample data")}</small>
      </footer>
      {popup && (
        <Popup close={close}>
          {popup === "login" ? (
            <Login target={target} close={close} finish={() => session(true)} />
          ) : (
            <div className="help-content">
              <div className="row space">
                <h2 id="dialog-title">{tr("Using the demo")}</h2>
                <button aria-label={tr("Close help")} onClick={close}>
                  <X />
                </button>
              </div>
              <p>
                {tr(
                  "Choose a service or open the dashboard. Keep the sample number and enter the code shown on screen.",
                )}
              </p>
              <p>
                {tr(
                  "Use Crop scan to take or upload a photo. Weather and scan results are examples. Photos stay in this tab.",
                )}
              </p>
              <p>
                {tr(
                  "Sign out from the sidebar. Farm records remain in this browser, so use sample data only.",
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
