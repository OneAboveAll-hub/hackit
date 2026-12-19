import { taskText, useLocalDay } from "./Tasks";
import { LanguagePicker, LanguageProvider, useLang } from "./Language";
import FarmFields, { ActivityFields, WATER_SOURCES } from "./FarmFields";
import Assistant from "./Assistant";
import Portal from "./Portal";
import CameraPicker from "./Camera";
import { api } from "./api";
import React, { useState as state, useEffect, useCallback } from "react";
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
  LocateFixed,
  RefreshCw,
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

function userLabel(user) {
  return user?.full_name?.trim() || user?.email?.split("@")[0] || "Farmer";
}

function userInitials(user) {
  const name = userLabel(user);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function App({ user, firstPage, signOut }) {
  const { t: tr, lang } = useLang();
  const day = useLocalDay(date);
  const [farms, setFarms] = state([]);
  const [activeId, setActiveId] = state(null);
  const [items, setItems] = state([]);
  const [loadingFarms, setLoadingFarms] = state(true);
  const [loadingItems, setLoadingItems] = state(false);
  const [saving, setSaving] = state(false);
  const [weatherData, setWeatherData] = state(null);
  const [weatherLoading, setWeatherLoading] = state(false);
  const [weatherError, setWeatherError] = state("");
  const [weatherTarget, setWeatherTarget] = state(null);
  const [weatherQuery, setWeatherQuery] = state("");
  const [weatherUpdatedAt, setWeatherUpdatedAt] = state(null);
  const [geoLoading, setGeoLoading] = state(false);
  const [weatherTick, setWeatherTick] = state(0);
  const [careWater, setCareWater] = state("Canal");
  const [careResult, setCareResult] = state(null);
  const [careLoading, setCareLoading] = state(false);
  const [careError, setCareError] = state("");
  const [scanResult, setScanResult] = state(null);
  const [scanError, setScanError] = state("");
  const [uploading, setUploading] = state(false);

  const [page, go] = state(firstPage);
  const [modal, open] = state("");
  const [menu, toggle] = state(false);
  const [error, warn] = state("");
  const [photo, setPhoto] = state(null);
  const [filter, select] = state("All");

  const f = farms.find((item) => item.id === activeId) || farms[0] || null;
  const today = items.filter((t) => t.day === day && t.type === "Task");

  const updatePhoto = useCallback((next) => {
    setPhoto((old) => {
      if (old?.url && old.url !== next?.url) URL.revokeObjectURL(old.url);
      return next;
    });
    setScanResult(null);
    setScanError("");
  }, []);

  useEffect(() => {
    return () => {
      if (photo?.url) URL.revokeObjectURL(photo.url);
    };
  }, [photo]);

  useEffect(() => {
    let active = true;
    setLoadingFarms(true);
    warn("");
    api.farms
      .list()
      .then((rows) => {
        if (!active) return;
        const list = Array.isArray(rows) ? rows : [];
        setFarms(list);
        setActiveId((prev) =>
          list.some((x) => x.id === prev) ? prev : list[0]?.id || null,
        );
      })
      .catch((err) => {
        if (active) warn(err.message || "Could not load farms.");
      })
      .finally(() => {
        if (active) setLoadingFarms(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!f) {
      setItems([]);
      setCareResult(null);
      return;
    }
    setCareWater(f.water_source || "Canal");
    setCareResult(null);
    setCareError("");
    setScanResult(null);
    setScanError("");

    let active = true;
    setLoadingItems(true);
    api.activities
      .list(f.id)
      .then((rows) => {
        if (active) setItems(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        if (active) warn(err.message || "Could not load activities.");
      })
      .finally(() => {
        if (active) setLoadingItems(false);
      });

    return () => {
      active = false;
    };
  }, [f?.id, f?.location]);

  // Reset weather target to farm location whenever the active farm changes.
  useEffect(() => {
    if (f?.location) {
      setWeatherTarget({ type: "farm", location: f.location });
      setWeatherQuery(f.location);
    } else {
      setWeatherTarget(null);
      setWeatherQuery("");
      setWeatherData(null);
      setWeatherError("");
      setWeatherUpdatedAt(null);
    }
  }, [f?.id, f?.location]);

  const fetchWeather = useCallback(
    (target, signal) => {
      if (!target) return;
      setWeatherLoading(true);
      setWeatherError("");
      const req =
        target.type === "coords"
          ? { lat: target.lat, lon: target.lon, label: target.label }
          : { location: target.location };
      return api.weather
        .get(req, signal)
        .then((data) => {
          setWeatherData(data);
          setWeatherUpdatedAt(data?.fetched_at || new Date().toISOString());
        })
        .catch((err) => {
          if (err.name !== "AbortError") {
            setWeatherError(err.message || "Forecast unavailable.");
          }
        })
        .finally(() => {
          if (!signal?.aborted) setWeatherLoading(false);
        });
    },
    [],
  );

  // Fetch immediately on target change / manual tick, and auto-refresh every 60s + on tab focus.
  useEffect(() => {
    if (!weatherTarget) return;
    const controller = new AbortController();
    fetchWeather(weatherTarget, controller.signal);

    const interval = setInterval(() => {
      if (!document.hidden) fetchWeather(weatherTarget);
    }, 60000);

    const onVisible = () => {
      if (!document.hidden) fetchWeather(weatherTarget);
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      controller.abort();
      clearInterval(interval);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [weatherTarget, weatherTick, fetchWeather]);

  function searchWeatherLocation(e) {
    e.preventDefault();
    const cleaned = weatherQuery.trim();
    if (cleaned.length < 2) {
      setWeatherError("Enter at least 2 characters for a city or town.");
      return;
    }
    setWeatherTarget({ type: "custom", location: cleaned });
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setWeatherError("Geolocation is not supported by this browser.");
      return;
    }
    setGeoLoading(true);
    setWeatherError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        setWeatherTarget({
          type: "coords",
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
          label: "Current location",
        });
      },
      (err) => {
        setGeoLoading(false);
        setWeatherError(
          err.code === 1
            ? "Location access denied. Allow location permission or search a city."
            : "Could not detect your location. Try searching a city instead.",
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  useEffect(() => {
    if (!modal) return;
    let d = document.querySelector(".entry-dialog");
    d?.showModal();
    return () => d?.close();
  }, [modal]);

  async function changeTask(task, done) {
    if (!f) return;
    const prevItems = items;
    setItems((old) => old.map((x) => (x.id === task.id ? { ...x, done } : x)));
    warn("");
    try {
      const updated = await api.activities.update(f.id, task.id, { done });
      setItems((old) => old.map((x) => (x.id === task.id ? updated : x)));
    } catch (err) {
      setItems(prevItems);
      warn(err.message || "Could not update task.");
    }
  }

  function showTasks() {
    navigate(5);
  }

  function change(farmId, destination = 0) {
    setActiveId(farmId);
    updatePhoto(null);
    navigate(destination);
  }

  function navigate(i) {
    go(i);
    toggle(false);
    open("");
    select("All");
    window.scrollTo(0, 0);
  }

  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    const raw = Object.fromEntries(
      [...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).trim()]),
    );
    setSaving(true);
    warn("");
    try {
      if (modal === "Add farm") {
        const created = await api.farms.create({
          name: raw.name,
          location: raw.location,
          crop: raw.crop,
          soil: raw.soil,
          area: Number(raw.area),
          sown: raw.sown,
          water_source: raw.water_source || null,
        });
        setFarms((old) => [created, ...old]);
        setActiveId(created.id);
        updatePhoto(null);
        navigate(0);
      } else if (modal === "Edit farm" && f) {
        const updated = await api.farms.update(f.id, {
          name: raw.name,
          location: raw.location,
          crop: raw.crop,
          soil: raw.soil,
          area: Number(raw.area),
          sown: raw.sown,
          water_source: raw.water_source || null,
        });
        setFarms((old) => old.map((x) => (x.id === f.id ? updated : x)));
        open("");
      } else if (f) {
        const created = await api.activities.create(f.id, {
          type: raw.type,
          category: raw.category || "General",
          text: raw.text,
          day: raw.day,
          time: raw.time || new Date().toTimeString().slice(0, 5),
        });
        setItems((old) => [created, ...old]);
        if (modal === "Add task" && created.day === day) navigate(0);
        else navigate(5);
      }
    } catch (err) {
      warn(err.message || "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function runCropCare() {
    if (!f || careLoading) return;
    setCareLoading(true);
    setCareError("");
    try {
      const result = await api.cropCare.assess({
        crop_type: f.crop,
        location: f.location,
        soil_type: f.soil,
        water_source: careWater,
        farm_id: f.id,
      });
      setCareResult(result);
    } catch (err) {
      setCareError(err.message || "Could not fetch crop care advice.");
    } finally {
      setCareLoading(false);
    }
  }

  async function handleUploadPhoto(file) {
    if (!f || !file || uploading) return;
    setUploading(true);
    setScanError("");
    setScanResult(null);
    try {
      const result = await api.disease.analyze(file, f.crop, f.id);
      setScanResult(result);
    } catch (err) {
      setScanError(err.message || "Could not upload crop photo.");
    } finally {
      setUploading(false);
    }
  }

  const rows = (list) =>
    loadingItems ? (
      <p role="status">{tr("Loading activities…")}</p>
    ) : list.length ? (
      list.map((t) => (
        <label
          className={t.type === "Task" ? "task actionable" : "task"}
          key={t.id}
        >
          {t.type === "Task" ? (
            <input
              type="checkbox"
              checked={Boolean(t.done)}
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

  const daily = weatherData?.daily || {};
  const rainNextTwo = (daily.precipitation_sum || [])
    .slice(0, 2)
    .reduce((sum, v) => sum + (Number(v) || 0), 0);

  const updatedLabel = weatherUpdatedAt
    ? new Date(weatherUpdatedAt).toLocaleTimeString(lang + "-IN", {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      })
    : "";

  const weather = (
    <section className="sky">
      <div className="weather-head">
        <h2>
          {page === 2
            ? weatherData?.location || weatherTarget?.location || f?.location || tr("Weather")
            : tr("Today’s weather")}
        </h2>
        <div className="weather-meta">
          {updatedLabel && (
            <small>
              {weatherLoading ? tr("Updating…") : `${tr("Updated")} ${updatedLabel}`}
            </small>
          )}
          <button
            type="button"
            className="weather-icon-btn"
            aria-label={tr("Use my location")}
            title={tr("Use my location")}
            disabled={geoLoading}
            onClick={useCurrentLocation}
          >
            <LocateFixed size={16} />
          </button>
          <button
            type="button"
            className="weather-icon-btn"
            aria-label={tr("Refresh weather")}
            title={tr("Refresh weather")}
            disabled={weatherLoading || !weatherTarget}
            onClick={() => setWeatherTick((n) => n + 1)}
          >
            <RefreshCw size={16} className={weatherLoading ? "spin" : ""} />
          </button>
        </div>
      </div>
      {page === 2 && (
        <form className="weather-search" onSubmit={searchWeatherLocation}>
          <input
            type="text"
            value={weatherQuery}
            onChange={(e) => setWeatherQuery(e.target.value)}
            placeholder={tr("Search city or village…")}
            aria-label={tr("Weather location")}
            maxLength={120}
          />
          <button type="submit" className="primary" disabled={weatherLoading}>
            {tr("Check")}
          </button>
          {f && weatherTarget?.type !== "farm" && (
            <button
              type="button"
              onClick={() => {
                setWeatherTarget({ type: "farm", location: f.location });
                setWeatherQuery(f.location);
              }}
            >
              {tr("Farm location")}
            </button>
          )}
        </form>
      )}
      {weatherError && <p role="alert">{weatherError}</p>}
      {weatherLoading && !weatherData ? (
        <p role="status">{tr("Loading live forecast…")}</p>
      ) : weatherData?.current ? (
        <>
          <div className="row current">
            <CloudSun color="#d88800" size={51} />
            <strong>
              {Math.round(weatherData.current.temperature_2m)}°C
            </strong>
            <div>
              {weatherData.current.apparent_temperature != null && (
                <span>
                  {tr("Feels like")} {Math.round(weatherData.current.apparent_temperature)}°C
                </span>
              )}
              <span>
                <Droplets />
                {tr("Humidity")} {weatherData.current.relative_humidity_2m}%
              </span>
              <span>
                <Wind />
                {tr("Wind")} {Math.round(weatherData.current.wind_speed_10m)} km/h
              </span>
            </div>
          </div>
          {page === 0 && weatherData.location && (
            <small className="weather-place">
              <MapPin size={13} aria-hidden="true" /> {weatherData.location}
            </small>
          )}
          <div className="days">
            {(daily.time || []).slice(0, 5).map((isoDay, i) => {
              const rainMm = Number(daily.precipitation_sum?.[i] || 0);
              const prob = Number(daily.precipitation_probability_max?.[i] || 0);
              const tempMax = Math.round(daily.temperature_2m_max?.[i] ?? 0);
              const isRain = rainMm > 0.2 || prob >= 50;
              const I = isRain ? CloudRain : prob >= 25 ? CloudSun : Sun;
              const tip = isRain
                ? `${tr("Rain")} ${rainMm.toFixed(1)} mm (${prob}%)`
                : prob >= 25
                  ? tr("Partly cloudy")
                  : tr("Sunny");
              return (
                <div
                  key={isoDay}
                  className="forecast-day"
                  tabIndex={0}
                  onClick={(e) => e.currentTarget.focus()}
                  data-tip={tip}
                >
                  <span className="sr">{tip}</span>
                  {new Date(isoDay + "T12:00").toLocaleDateString(
                    lang + "-IN",
                    { weekday: "short" },
                  )}
                  <I color={isRain ? "#3382b5" : "#d88800"} />
                  {tempMax}°C
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <p>{tr("Search a location, use GPS, or add a farm to see live weather.")}</p>
      )}
    </section>
  );

  const alert = f && rainNextTwo > 0 && (
    <div className="alert row">
      <CloudRain size={34} />
      <div>
        <b>
          {tr("Rain forecast in next 2 days")} ({rainNextTwo.toFixed(1)} mm)
        </b>
        <div>{tr("Check field drainage before watering.")}</div>
      </div>
      <button className="link" onClick={() => navigate(page === 2 ? 4 : 2)}>
        {tr(page === 2 ? "Crop care" : "View forecast")} <ArrowRight />
      </button>
    </div>
  );

  const health = (
    <section>
      <h2>{tr(page === 3 ? "Scan status" : "Crop health")}</h2>
      {scanError && <p role="alert">{scanError}</p>}
      {scanResult ? (
        <div>
          <p>
            <strong>{tr("Photo saved")}</strong>
          </p>
          <p>{scanResult.message}</p>
          <small>
            {tr("Crop")}: {tr(scanResult.crop_type)} · {tr("Status")}:{" "}
            {scanResult.analysis_status}
          </small>
        </div>
      ) : (
        <div>
          <p>
            {tr(
              "Upload a crop photo to save it to your farm history. Automated disease diagnosis is not configured yet.",
            )}
          </p>
          {page !== 3 && f && (
            <button className="link" onClick={() => navigate(3)}>
              {tr("Open crop scan")}
              <ArrowRight />
            </button>
          )}
        </div>
      )}
    </section>
  );

  const emptyFarmState = (
    <section>
      <h2>{tr("No farms yet")}</h2>
      <p>
        {tr(
          "Add your first field to unlock live weather forecasts, daily task tracking, crop care guidance, and photo uploads.",
        )}
      </p>
      <button className="primary" onClick={() => open("Add farm")}>
        <Plus />
        {tr("Add farm")}
      </button>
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
          <b>{userInitials(user)}</b>
          <span>{userLabel(user)}</span>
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
          <LanguagePicker />
          <Assistant
            key={f?.id || "no-farm"}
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
          <button
            className="primary"
            onClick={() => open(f ? "Add activity" : "Add farm")}
          >
            <Plus />
            {tr(f ? "Add activity" : "Add farm")}
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        {loadingFarms ? (
          <section>
            <p role="status">{tr("Loading your farms…")}</p>
          </section>
        ) : !f && page !== 1 ? (
          emptyFarmState
        ) : (
          <>
            {page > 0 && farms.length > 0 && (
              <div className="farm-selector">
                <MapPin size={19} aria-hidden="true" />
                <select
                  aria-label={tr("Current farm")}
                  value={f?.id || ""}
                  onChange={(e) =>
                    e.target.value === "add"
                      ? open("Add farm")
                      : change(e.target.value, page)
                  }
                >
                  {farms.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {tr(item.crop)}
                    </option>
                  ))}
                  <option value="add">{tr("+ Add farm")}</option>
                </select>
              </div>
            )}
            {page === 0 && f && (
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
                      {tr(f.crop)} • {f.area} {tr("acres")} • {tr("Day")}{" "}
                      {Math.max(
                        1,
                        Math.floor(
                          1 + (Date.parse(day) - Date.parse(f.sown)) / 86400000,
                        ),
                      )}
                    </b>
                  </section>
                  {weather}
                </div>
                {alert}
                {health}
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
                {farms.length === 0 ? (
                  emptyFarmState
                ) : (
                  <div className="grid">
                    {farms.map((x) => (
                      <section key={x.id}>
                        <h2>{x.name}</h2>
                        <p>{x.location}</p>
                        <b>
                          {tr(x.crop)} · {x.area} {tr("acres")}
                        </b>
                        <p>
                          {tr(x.soil)} · {tr("Sown")} {x.sown}
                          {x.water_source ? ` · ${tr(x.water_source)}` : ""}
                        </p>
                        <div className="row">
                          <button
                            className="link"
                            onClick={() => change(x.id)}
                          >
                            {tr("Open farm")}
                            <ArrowRight />
                          </button>
                          {x.id === f?.id && (
                            <button onClick={() => open("Edit farm")}>
                              {tr("Edit farm")}
                            </button>
                          )}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </>
            )}
            {page === 2 && f && (
              <>
                {weather}
                {alert}
                <p>{tr("Live forecast provided by Open-Meteo · Auto-updates every minute.")}</p>
              </>
            )}
            {page === 3 && f && (
              <>
                <CameraPicker
                  photo={photo}
                  preview={updatePhoto}
                  onUpload={handleUploadPhoto}
                  uploading={uploading}
                  record={() => open("Add observation")}
                />
                {health}
              </>
            )}
            {page === 4 && f && (
              <>
                <section>
                  <h2>{tr("Irrigation & crop care")}</h2>
                  <div className="row">
                    <label>
                      {tr("Water source")}
                      <select
                        value={careWater}
                        onChange={(e) => setCareWater(e.target.value)}
                      >
                        {WATER_SOURCES.map((src) => (
                          <option key={src} value={src}>
                            {tr(src)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="primary"
                      disabled={careLoading}
                      onClick={runCropCare}
                    >
                      {tr(careLoading ? "Checking…" : "Get crop care advice")}
                    </button>
                  </div>
                  {careError && <p role="alert">{careError}</p>}
                  {careResult && (
                    <div>
                      {careResult.rain_next_2_days_mm != null && (
                        <p>
                          <strong>
                            {tr("Forecast rain (next 2 days)")}:{" "}
                            {careResult.rain_next_2_days_mm} mm
                          </strong>
                        </p>
                      )}
                      <ul>
                        {(careResult.recommendations || []).map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                      <small>{careResult.advisory}</small>
                    </div>
                  )}
                  <button className="link" onClick={() => navigate(2)}>
                    {tr("Check weather")}
                    <ArrowRight />
                  </button>
                </section>
                <section>
                  <h2>{tr("Field checklist")}</h2>
                  {rows(items.filter((t) => t.type === "Task" && !t.done))}
                  <button
                    className="link"
                    onClick={() => open("Add activity")}
                  >
                    <Plus />
                    {tr("Add activity")}
                  </button>
                </section>
              </>
            )}
            {page === 5 && f && (
              <section>
                <div className="row">
                  <h2>{tr("Farm records")}</h2>
                  <select
                    aria-label={tr("Filter records")}
                    value={filter}
                    onChange={(e) => select(e.target.value)}
                  >
                    {["All", "Pending", "Completed", "Observations"].map(
                      (x) => (
                        <option value={x} key={x}>
                          {tr(x)}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                {rows(
                  items
                    .filter(
                      (t) =>
                        filter === "All" ||
                        (filter === "Observations"
                          ? t.type === "Observation"
                          : t.type === "Task" &&
                            Boolean(t.done) === (filter === "Completed")),
                    )
                    .sort((a, b) =>
                      (b.day + (b.time || "")).localeCompare(
                        a.day + (a.time || ""),
                      ),
                    ),
                )}
              </section>
            )}
          </>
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
                farm={modal === "Edit farm" ? f || undefined : undefined}
                today={day}
                farms={farms}
              />
            ) : (
              f && (
                <ActivityFields
                  observation={modal === "Add observation"}
                  farm={f}
                  today={day}
                />
              )
            )}
            <button className="primary" disabled={saving}>
              {tr(saving ? "Saving…" : "Save")}
            </button>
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
