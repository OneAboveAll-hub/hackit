import React, { useState, useEffect } from "react";
import { CheckCircle2, Plus } from "lucide-react";
import { useLang } from "./Language";

export function useLocalDay(date) {
  const [day, setDay] = useState(() => date());
  useEffect(() => {
    let handle;
    function tick() {
      clearTimeout(handle);
      const now = new Date(),
        next = new Date(now);
      next.setHours(24, 0, 0, 50);
      setDay(date());
      handle = setTimeout(tick, next - now);
    }
    tick();
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(handle);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [date]);
  return day;
}
export function taskText(item, t) {
  return item.example ? t(item.text) : item.text;
}
function taskProgress(items, t) {
  const completed = items.filter((item) => item.done).length;
  return {
    completed,
    summary: t("{n} of {total} done", { n: completed, total: items.length }),
  };
}

// Chat can display the current list, but only the farm screens change records.
export function TaskSummary({ items }) {
  const { t } = useLang();
  const { completed, summary } = taskProgress(items, t);
  if (!items.length) return <p>{t("No tasks scheduled for today.")}</p>;
  return (
    <div className="task-summary">
      <strong>{summary}</strong>
      {completed === items.length ? (
        <p>{t("All tasks for today are complete.")}</p>
      ) : (
        <ul>
          {items
            .filter((item) => !item.done)
            .map((item, index) => (
              <li key={index}>{taskText(item, t)}</li>
            ))}
        </ul>
      )}
    </div>
  );
}

export function DayList({ items, changeTask, add }) {
  const { t, lang } = useLang();
  const { completed, summary } = taskProgress(items, t);
  const clock = new Intl.DateTimeFormat(lang + "-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return (
    <div
      className="daylist"
      id="today-tasks"
      role="group"
      aria-labelledby="tasks-heading"
    >
      <div className="row">
        <h2 id="tasks-heading" tabIndex={-1}>
          {t("Today’s tasks")}
        </h2>
        <small role="status" aria-atomic="true">
          {summary}
        </small>
      </div>
      <progress
        aria-labelledby="tasks-heading"
        aria-valuetext={summary}
        max={items.length || 1}
        value={completed}
      />
      {/* Preserve each row's position and scheduled time, including after undo. */}
      {items.map((item, index) => {
        const scheduled =
          item.time && clock.format(new Date(item.day + "T" + item.time));
        return (
          <label key={index} className="task actionable">
            <input
              type="checkbox"
              checked={item.done}
              onChange={(event) => changeTask(item, event.target.checked)}
            />
            <span className={item.done ? "strike" : ""}>
              {taskText(item, t)}
            </span>
            {scheduled && (
              <small>
                <time dateTime={item.day + "T" + item.time}>
                  {lang === "en" ? scheduled.toUpperCase() : scheduled}
                </time>
              </small>
            )}
          </label>
        );
      })}
      {!items.length ? (
        <p>{t("No tasks scheduled for today.")}</p>
      ) : completed === items.length ? (
        <p className="all-done" role="status">
          <CheckCircle2 size={19} />
          {t("All tasks for today are complete.")}
        </p>
      ) : null}
      <button className="link new-task" onClick={add}>
        <Plus size={16} />
        {t("Add task")}
      </button>
    </div>
  );
}
