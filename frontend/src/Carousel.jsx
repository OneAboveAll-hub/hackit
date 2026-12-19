import React, { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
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

const SLIDE_INTERVAL_MS = 3000;

export default function Carousel({ login, blocked }) {
  const { t } = useLang();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (blocked) return;
    const timer = setInterval(() => {
      if (!document.hidden && !document.querySelector("dialog[open]")) {
        setIndex((i) => (i + 1) % slides.length);
      }
    }, SLIDE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [blocked]);

  return (
    <div
      className="panorama"
      role="region"
      aria-label={t("Farm highlights")}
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
        <div className="slide-stack" aria-live="off">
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
      </div>
    </div>
  );
}
