import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Pause,
  Play,
} from "lucide-react";
import { useLang } from "./Language";
const slides = [
  [
    "Stay ahead of",
    "crop risks.",
    "Track weather, check your crops and plan daily tasks for each field.",
    "Open dashboard",
    0,
  ],
  [
    "Check your",
    "crop health.",
    "Take a close-up photo of a leaf or choose one from your device.",
    "Scan a crop",
    3,
  ],
  [
    "Plan around",
    "the weather.",
    "Check the five-day forecast and review rain alerts for your field.",
    "View forecast",
    2,
  ],
];
export default function Carousel({ login, blocked }) {
  const { t } = useLang();
  const [index, set] = useState(0);
  const [paused, pause] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [hover, over] = useState(false);
  const start = useRef(null);
  const [away, setAway] = useState(document.hidden);
  useEffect(() => {
    const visibility = () => setAway(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  useEffect(() => {
    if (blocked || paused || hover || away) return;
    const timer = setInterval(() => {
      if (!document.querySelector("dialog[open]"))
        set((i) => (i + 1) % slides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [paused, hover, blocked, away]);
  function move(i) {
    set((i + slides.length) % slides.length);
    pause(true);
  }
  function swipe(e) {
    if (!start.current) return;
    const dx = e.changedTouches[0].clientX - start.current.clientX,
      dy = e.changedTouches[0].clientY - start.current.clientY;
    start.current = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
      move(index + (dx < 0 ? 1 : -1));
  }
  return (
    <div
      className="panorama"
      role="region"
      aria-label={t("Farm highlights")}
      onMouseEnter={() => over(true)}
      onMouseLeave={() => over(false)}
      onFocus={(e) => {
        if (e.target.matches(":focus-visible")) pause(true);
      }}
      onTouchStart={(e) => {
        start.current = e.touches[0];
      }}
      onTouchEnd={swipe}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") move(index + 1);
        if (e.key === "ArrowLeft") move(index - 1);
      }}
    >
      <div
        className={
          "photo-layer scan-photo " + (index === 1 ? "show-photo" : "")
        }
      />
      <div
        className={
          "photo-layer rain-photo " + (index === 2 ? "show-photo" : "")
        }
      />
      <div className="portal-content">
        <div className="slide-stack" aria-live={paused ? "polite" : "off"}>
          {slides.map(([top, bottom, copy, button, destination], i) => (
            <div className="slide-copy" key={i} aria-hidden={index !== i}>
              <h1>
                {t(top)}
                <br />
                {t(bottom)}
              </h1>
              <p>{t(copy)}</p>
              <button
                className="start"
                tabIndex={index === i ? 0 : -1}
                onClick={() => login(destination)}
              >
                {t(button)} <ArrowRight size={20} />
              </button>
            </div>
          ))}
        </div>
        <div className="slide-controls">
          <button
            aria-label={t("Previous slide")}
            onClick={() => move(index - 1)}
          >
            <ChevronLeft size={19} />
          </button>
          {slides.map((s, i) => (
            <button
              key={i}
              className="slide-dot"
              aria-label={t(s[3]) + " · " + (i + 1)}
              aria-current={index === i ? "true" : undefined}
              onClick={() => move(i)}
            />
          ))}
          <button aria-label={t("Next slide")} onClick={() => move(index + 1)}>
            <ChevronRight size={19} />
          </button>
          <button
            aria-label={t(paused ? "Play slideshow" : "Pause slideshow")}
            onClick={() => {
              pause(!paused);
              over(false);
            }}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        </div>
      </div>
    </div>
  );
}
