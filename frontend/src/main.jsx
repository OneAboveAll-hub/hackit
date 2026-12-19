import { DayList, taskText, useLocalDay } from "./Tasks";

import { LanguagePicker, LanguageProvider, useLang } from "./Language";
import FarmFields, { ActivityFields } from "./FarmFields";
import Assistant from "./Assistant";
import Portal from "./Portal";
import CameraPicker from "./Camera";
import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Sprout,
  House,
  Tractor,
  CloudSun,
  ScanLine,
  Leaf,
  ClipboardList,
  Plus,
  Bell,
  Camera,
  MapPin,
  ArrowRight,
  CloudRain,
  Wind,
  Droplets,
  ChevronDown,
  X,
  Sun,
  Menu,
  LogOut,
} from "lucide-react";
import "./style.css";
import "./workspace.css";
import "./features.css";
const pages = [
  "Farm overview",
  "My farms",
  "Weather",
  "Crop scan",
  "Crop care",
  "Activity log",
];
const icons = [House, Tractor, CloudSun, ScanLine, Leaf, ClipboardList];
const date = (offset = 0) => {
  let d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString("sv-SE");
};
const initial = {
  active: 0,
  farms: [
    {
      name: "East Field",
      location: "Guntur, Andhra Pradesh",
      crop: "Rice",
      soil: "Clay loam",
      area: "4.5",
      sown: date(-41),
      sample: true,
      items: [
        "Inspect drainage channels",
        "Check leaf spots",
        "Record field observation",
      ].map((text, i) => ({
        text,
        example: true,
        day: date(),
        time: ["16:00", "17:00", "09:00"][i],
        done: i === 2,
        type: "Task",
      })),
    },
  ],
};
const key = "agrishield-demo-v1";
function read() {
  try {
    const restored = JSON.parse(localStorage.getItem(key));
    if (!restored) return initial;
    for (const field of restored.farms)
      if (field.sample)
        for (const item of field.items) {
          if (
            item.example == null &&
            initial.farms[0].items.some(
              (example) =>
                example.text === item.text && example.time === item.time,
            )
          )
            item.example = true;
        }
    return restored;
  } catch {
    return initial;
  }
}
function App({ firstPage, signOut }) {
  const { t: tr, lang } = useLang();
  const day = useLocalDay(date);
  const [db, save] = state(read),
    [page, go] = state(firstPage),
    [modal, open] = state(""),
    [menu, toggle] = state(false),
    [error, warn] = state(""),
    [photo, preview] = state(""),
    [filter, select] = state("All");
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(db));
    } catch {
      warn("Storage unavailable. Changes will only last for this session.");
    }
  }, [db]);
  useEffect(() => {
    if (!modal) return;
    let d = document.querySelector(".entry-dialog");
    d.showModal();
    return () => d.close();
  }, [modal]);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  const f = db.farms[db.active],
    today = f.items.filter((t) => t.day === day && t.type === "Task");
  function changeTask(task, done) {
    update({
      items: f.items.map((x) =>
        x === task
          ? {
              ...x,
              done,
              completedAt: done ? new Date().toISOString() : null,
            }
          : x,
      ),
    });
  }
  function addTask() {
    open("Add task");
  }
  function showTasks() {
    navigate(0);
    requestAnimationFrame(() => {
      document.getElementById("tasks-heading")?.focus({ preventScroll: true });
      document
        .getElementById("today-tasks")
        ?.scrollIntoView({ block: "center" });
    });
  }
  function change(i, destination = 0) {
    save({ ...db, active: i });
    preview("");
    navigate(destination);
  }
  function navigate(i) {
    go(i);
    toggle(false);
    open("");
    select("All");
    window.scrollTo(0, 0);
  }
  function update(data) {
    save({
      ...db,
      farms: db.farms.map((x) => (x === f ? { ...x, ...data } : x)),
    });
  }
  function submit(e) {
    e.preventDefault();
    let data = Object.fromEntries(
      [...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]),
    );
    if (modal === "Add farm") {
      save({
        active: db.farms.length,
        farms: [...db.farms, { ...data, items: [] }],
      });
      preview("");
      navigate(0);
    } else if (modal === "Edit farm") {
      update(data);
      open("");
    } else {
      update({ items: [{ ...data, done: data.type !== "Task" }, ...f.items] });
      if (modal === "Add task" && data.day === day) navigate(0);
      else navigate(5);
    }
  }
  const rows = (list) =>
    list.length ? (
      list.map((t) => (
        <label
          className={t.type === "Task" ? "task actionable" : "task"}
          key={f.items.indexOf(t)}
        >
          {t.type === "Task" ? (
            <input
              type="checkbox"
              checked={t.done}
              onChange={(event) => changeTask(t, event.target.checked)}
            />
          ) : (
            <ClipboardList size={18} />
          )}
          <span className={t.done && t.type === "Task" ? "strike" : ""}>
            {taskText(t, tr)}
          </span>
          <small>
            {page === 5 && (
              <>
                {t.day} · {tr(t.type)}
                {t.category && t.category !== "General" && (
                  <> · {tr(t.category)}</>
                )}{" "}
              </>
            )}
            {t.time &&
              new Date(t.day + "T" + t.time).toLocaleTimeString(lang + "-IN", {
                hour: "numeric",
                minute: "2-digit",
              })}
          </small>
        </label>
      ))
    ) : (
      <p>{tr("No activities here yet.")}</p>
    );
  const weather = (
    <section className="sky">
      <h2>{page === 2 ? f.location : tr("Today’s weather")}</h2>
      {f.sample ? (
        <>
          <div className="row current">
            <CloudSun color="#d88800" size={51} />
            <strong>29°C</strong>
            <div>
              <span>
                <Droplets />
                {tr("Humidity 78%")}
              </span>
              <span>
                <Wind />
                {tr("Wind 12 km/h")}
              </span>
            </div>
          </div>
          <div className="days">
            {[30, 31, 28, 27, 30].map((temp, i) => {
              let I = [CloudSun, Sun, CloudRain, CloudRain, CloudSun][i];
              return (
                <div
                  key={i}
                  className="forecast-day"
                  tabIndex={0}
                  onClick={(e) => e.currentTarget.focus()}
                  data-tip={tr(
                    [
                      "Partly cloudy",
                      "Sunny",
                      "Rain showers",
                      "Rain showers",
                      "Partly cloudy",
                    ][i],
                  )}
                >
                  <span className="sr">
                    {tr(
                      [
                        "Partly cloudy",
                        "Sunny",
                        "Rain showers",
                        "Rain showers",
                        "Partly cloudy",
                      ][i],
                    )}
                  </span>
                  {new Date(date(i) + "T12:00").toLocaleDateString(
                    lang + "-IN",
                    {
                      weekday: "short",
                    },
                  )}
                  <I color={i === 2 || i === 3 ? "#3382b5" : "#d88800"} />
                  {temp}°C
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <p>{tr("Forecast unavailable. Only East Field has sample weather.")}</p>
      )}
    </section>
  );
  const alert = f.sample && (
    <div className="alert row">
      <CloudRain size={34} />
      <div>
        <b>{tr("Heavy rain expected tonight")}</b>
        <div>{tr("Check field drainage before evening.")}</div>
      </div>
      <button className="link" onClick={() => navigate(page === 2 ? 4 : 2)}>
        {tr(page === 2 ? "Crop care" : "View forecast")} <ArrowRight />
      </button>
    </div>
  );
  const health = (
    <section>
      <h2>{tr(page === 3 ? "Example scan · Demo data" : "Crop health")}</h2>
      {f.sample ? (
        <div className="row health">
          <div
            className="leaf"
            role="img"
            aria-label={tr("Sample rice leaf with brown spots")}
          />
          <div>
            <b>{tr("Possible brown spot")}</b>
            <mark>{tr("Needs review")}</mark>
            {page !== 3 ? (
              <button className="link" onClick={() => navigate(3)}>
                {tr("View last scan")}
                <ArrowRight />
              </button>
            ) : (
              <p>
                {tr(
                  "Example only. Ask a local crop specialist to confirm the cause.",
                )}
              </p>
            )}
          </div>
        </div>
      ) : (
        <p>{tr("No scans for this farm.")}</p>
      )}
    </section>
  );
  return (
    <>
      <aside className={menu ? "show" : ""}>
        <div className="brand">
          <Sprout size={34} color="#16833f" />
          AgriShield
        </div>
        {pages.map((s, i) => {
          let I = icons[i];
          return (
            <button
              key={s}
              aria-current={page === i ? "page" : undefined}
              className={page === i ? "active" : ""}
              onClick={() => navigate(i)}
            >
              <I />
              {tr(i ? s : "Overview")}
            </button>
          );
        })}
        <div className="profile">
          <b>HV</b>Harsha Vardhan
        </div>
        <button className="logout" onClick={signOut}>
          <LogOut size={20} />
          {tr("Sign out")}
        </button>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label={tr("Menu")}
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <h1>{tr(pages[page])}</h1>
          <small className="badge">{tr("Demo data")}</small>
          <LanguagePicker />
          <Assistant
            key={db.active}
            showTasks={showTasks}
            farm={f}
            today={today}
            route={navigate}
            openForm={open}
            hidden={!!modal || menu}
          />
          <button
            className="bell"
            aria-label={tr("Weather alerts")}
            data-tip={tr("Weather alerts")}
            onClick={() => navigate(2)}
          >
            <Bell />
          </button>
          <button className="primary" onClick={() => open("Add activity")}>
            <Plus />
            {tr("Add activity")}
          </button>
        </header>
        {error && <p role="alert">{tr(error)}</p>}
        {page > 0 && (
          <div className="farm-selector">
            <MapPin size={19} aria-hidden="true" />
            <select
              aria-label={tr("Current farm")}
              value={db.active}
              onChange={(e) =>
                e.target.value === "add"
                  ? open("Add farm")
                  : change(Number(e.target.value), page)
              }
            >
              {db.farms.map((item, i) => (
                <option key={i} value={i}>
                  {item.name} · {tr(item.crop)}
                </option>
              ))}
              <option value="add">{tr("+ Add farm")}</option>
            </select>
          </div>
        )}
        {page === 0 && (
          <>
            <div className="grid top">
              <section className="hero">
                <button
                  title={tr("Switch or edit farms")}
                  onClick={() => navigate(1)}
                >
                  {f.name}
                  <ChevronDown />
                </button>
                <span>
                  <MapPin />
                  {f.location}
                </span>
                <b>
                  {tr(f.crop)}　•　{f.area} {tr("acres")}　•　{tr("Day")}{" "}
                  {1 + (Date.parse(day) - Date.parse(f.sown)) / 86400000}
                </b>
              </section>
              {weather}
            </div>
            {alert}
            <div className="grid">
              <section>
                <DayList
                  key={db.active + "-" + day}
                  items={today}
                  changeTask={changeTask}
                  add={addTask}
                />
              </section>
              {health}
            </div>
            <button className="primary scan" onClick={() => navigate(3)}>
              <Camera />
              {tr("Scan a crop")}
            </button>
          </>
        )}
        {page === 1 && (
          <>
            <button className="primary" onClick={() => open("Add farm")}>
              <Plus />
              {tr("Add farm")}
            </button>
            <div className="grid">
              {db.farms.map((x, i) => (
                <section key={i}>
                  <h2>{x.name}</h2>
                  <p>{x.location}</p>
                  <b>
                    {tr(x.crop)} · {x.area} {tr("acres")}
                  </b>
                  <p>
                    {tr(x.soil)} · {tr("Sown")} {x.sown}
                  </p>
                  <div className="row">
                    <button className="link" onClick={() => change(i)}>
                      {tr("Open farm")}
                      <ArrowRight />
                    </button>
                    {x === f && (
                      <button onClick={() => open("Edit farm")}>
                        {tr("Edit farm")}
                      </button>
                    )}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
        {page === 2 && (
          <>
            {weather}
            {alert}
            <p>{tr("Demo only. Forecasts and alerts are simulated.")}</p>
          </>
        )}
        {page === 3 && (
          <>
            <CameraPicker
              photo={photo}
              preview={preview}
              record={() => open("Add observation")}
            />
            {health}
          </>
        )}
        {page === 4 && (
          <>
            <section>
              <h2>{tr("Irrigation")}</h2>
              <p>
                {tr(
                  f.sample
                    ? "Sample plan · Check field moisture and drainage before deciding whether to irrigate."
                    : "No irrigation recommendation available for this field.",
                )}
              </p>
              <button className="link" onClick={() => navigate(2)}>
                {tr("Check weather")}
                <ArrowRight />
              </button>
            </section>
            <section>
              <h2>{tr("Field checklist")}</h2>
              {rows(f.items.filter((t) => t.type === "Task" && !t.done))}
              <button className="link" onClick={() => open("Add activity")}>
                <Plus />
                {tr("Add activity")}
              </button>
            </section>
          </>
        )}
        {page === 5 && (
          <section>
            <div className="row">
              <h2>{tr("Farm records")}</h2>
              <select
                aria-label={tr("Filter records")}
                value={filter}
                onChange={(e) => select(e.target.value)}
              >
                {["All", "Pending", "Completed", "Observations"].map((x) => (
                  <option value={x} key={x}>
                    {tr(x)}
                  </option>
                ))}
              </select>
            </div>
            {rows(
              f.items
                .filter(
                  (t) =>
                    filter === "All" ||
                    (filter === "Observations"
                      ? t.type === "Observation"
                      : t.type === "Task" &&
                        t.done === (filter === "Completed")),
                )
                .sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time)),
            )}
          </section>
        )}
      </main>
      {modal && (
        <dialog
          className="entry-dialog"
          aria-labelledby="form-title"
          onCancel={() => open("")}
        >
          <form onSubmit={submit}>
            <div className="row">
              <h2 id="form-title">{tr(modal)}</h2>
              <button
                type="button"
                aria-label={tr("Close")}
                onClick={() => open("")}
              >
                <X />
              </button>
            </div>
            {modal.endsWith("farm") ? (
              <FarmFields
                farm={modal === "Edit farm" ? f : undefined}
                today={day}
                farms={db.farms}
              />
            ) : (
              <ActivityFields
                observation={modal === "Add observation"}
                farm={f}
                today={day}
              />
            )}
            <button className="primary">{tr("Save")}</button>
          </form>
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <LanguageProvider>
    <Portal Dashboard={App} />
  </LanguageProvider>,
);
