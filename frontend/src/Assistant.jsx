import { useLang } from "./Language";
import { TaskSummary } from "./Tasks";
import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Bot, Send, X, ArrowRight, RotateCcw } from "lucide-react";

// Only an explicitly configured build can contact a server, after sign-in.
const endpoint = import.meta.env.VITE_CHAT_URL?.trim();
const guestPrompts = ["How do I sign in?", "Add a farm", "Scan a crop"];
const farmPrompts = [
  "Today’s tasks",
  "Weather alerts",
  "My soil type",
  "Scan a crop",
  "Irrigation",
];

function localAnswer(question, farm, tr) {
  const q = question.toLowerCase();
  const page = (text, label, index) => ({ text, label, index });
  const signin = tr("Sign in to see your fields and tasks.");
  if (/sign out|logout|log out|లాగౌట్|लॉग आउट/.test(q))
    return {
      text: tr(
        farm ? "Select Sign out in the sidebar." : "You’re already signed out.",
      ),
    };
  if (/login|log in|sign in|otp|లాగిన్|ఓటీపీ|लॉगिन|ओटीपी/.test(q))
    return farm
      ? { text: tr("You’re signed in to the demo.") }
      : page(
          tr(
            "Use 0000000000. The code appears on this screen. No SMS is sent.",
          ),
          "Farmer login",
          0,
        );
  if (
    /add.*farm|register|new field|new farm|కొత్త పొలం|పొలం జోడ|नया खेत|खेत जोड़/.test(q)
  )
    return farm
      ? {
          text: tr(
            "Choose your crop and soil, then enter the area and sowing date.",
          ),
          label: "Add farm",
          form: "Add farm",
        }
      : page(signin, "Sign in to My farms", 1);
  if (
    /add.*(task|activity)|log .*work|record.*observation|కొత్త పని|పని జోడ|काम जोड़|नया काम/.test(
      q,
    ) &&
    farm
  )
    return {
      text: tr(
        "Enter the details and choose Save to record this for {name}.",
        farm,
      ),
      label: "Add activity",
      form: "Add activity",
    };
  if (
    /tasks?|activity|activities|pending|work|checklist|observations?|to.do|complete|పని|పను|పూర్తి|काम|कार्य|पूरा/.test(
      q,
    )
  )
    return farm
      ? {
          text: tr("Today’s tasks"),
          tasks: true,
          label: "Open checklist",
        }
      : page(signin, "Activity log", 5);
  if (
    /scan|photo|camera|image|disease|yellow|spots?|pest|leaf|leaves|upload|స్కాన్|తెగులు|ఫోటో|ఆకు|स्कैन|फोटो|फ़ोटो|रोग|पत्ती/.test(
      q,
    )
  )
    return page(
      tr(
        "Frame the affected area in good light. Photos stay in this tab. Disease analysis is not connected yet.",
      ),
      farm ? "Open crop scan" : "Sign in to scan",
      3,
    );
  if (
    /weather|rain|forecast|humidity|temperature|alert|wind|వాతావరణ|వర్ష|మేఘ|మంచు|గాలి|बारिश|मौसम|वर्षा/.test(
      q,
    )
  )
    return page(
      !farm
        ? tr("Sign in to see the sample field forecast.")
        : tr(
            farm.sample
              ? "Sample weather for {name} is 29°C with 78% humidity. The rain warning is simulated."
              : "There’s no live forecast for {name} yet.",
            farm,
          ),
      farm ? "View weather" : "Sign in for weather",
      2,
    );
  if (/irrigat|water|crop care|నీటి|నీరు|సంరక్షణ|सिंचाई|पानी|देखभाल/.test(q))
    return page(
      tr(
        "Sample plan · Check field moisture and drainage before deciding whether to irrigate.",
      ),
      "Open crop care",
      4,
    );
  if (
    /soil|farm|field|sow|crop|location|area|acre|paddy|rice|పొల|పంట|నేల|మట్టి|భూమి|मिट्टी|खेत|फसल|बुवाई/.test(
      q,
    )
  )
    return page(
      farm
        ? [
            farm.name + " · " + farm.location,
            tr("Crop") + " · " + tr(farm.crop),
            tr("Soil type") + " · " + tr(farm.soil),
            farm.area + " " + tr("acres"),
            tr("Sown") + " " + farm.sown,
          ].join("\n")
        : signin,
      "My farms",
      1,
    );
  return {
    text: tr(
      farm
        ? "I can find your field details, show today’s checklist or open crop scan. Choose a suggestion below."
        : "Welcome! I can help you sign in, add a farm or find a tool.",
    ),
  };
}
export default function Assistant({
  farm,
  today,
  route,
  openForm,
  hidden,
  showTasks,
}) {
  const { t: tr, lang } = useLang();
  const [visible, setVisible] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const dialog = useRef(null),
    input = useRef(null),
    feed = useRef(null),
    request = useRef(null);
  const connected = Boolean(farm && endpoint);
  useEffect(() => {
    if (!visible) return;
    const el = dialog.current;
    el.showModal();
    if (matchMedia("(pointer:fine)").matches) input.current?.focus();
    return () => el.close();
  }, [visible]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const el = feed.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, visible, busy, failure]);

  function clear() {
    request.current?.abort();
    request.current = null;
    setMessages([]);
    setDraft("");
    setFailure("");
    setBusy(false);
    input.current?.focus();
  }
  function jump(m) {
    setVisible(false);
    if (m.tasks) showTasks();
    else if (m.form) openForm(m.form);
    else route(m.index);
  }
  async function ask(value) {
    const question = value.trim();
    if (!question || busy) return;
    setDraft("");
    setFailure("");
    setMessages((old) => [...old, { user: true, text: question }]);
    if (!connected || question === tr("Today’s tasks")) {
      const reply = localAnswer(question, farm, tr);
      setMessages((old) => [...old, reply]);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const { crop, soil, area, sown, location } = farm;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: question,
          language: lang,
          farm: {
            crop,
            soil,
            area_acres: Number(area),
            sowing_date: sown,
            location,
          },
          history: messages.slice(-10).map((m) => ({
            role: m.user ? "user" : "assistant",
            content: m.text,
          })),
        }),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (typeof data.reply !== "string" || !data.reply.trim())
        throw new Error();
      if (request.current === controller)
        setMessages((old) => [...old, { text: data.reply.trim() }]);
    } catch {
      if (request.current === controller) {
        setFailure(
          "No reply from the farm agent. Check the connection and send again.",
        );
        setMessages((old) => old.slice(0, -1));
        setDraft(question);
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <>
      <button
        className="ask-button"
        type="button"
        title={tr("Ask AgriShield")}
        aria-haspopup="dialog"
        aria-label={tr("Ask AgriShield")}
        aria-expanded={visible}
        hidden={hidden}
        onClick={() => setVisible(true)}
      >
        <Bot size={28} />
      </button>
      {visible &&
        createPortal(
          <dialog
            className="farm-chat"
            ref={dialog}
            aria-labelledby="chat-title"
            onCancel={() => setVisible(false)}
            onClick={(e) => {
              if (e.target === dialog.current) setVisible(false);
            }}
          >
            <div className="chat-layout">
              <div className="chat-bar">
                <Bot size={28} />
                <div>
                  <h2 id="chat-title">{tr("Ask AgriShield")}</h2>
                  <small>
                    {tr(connected ? "Agent API" : "Demo assistant")}
                    {farm ? " · " + farm.name : ""}
                  </small>
                </div>
                <button
                  aria-label={tr("Clear conversation")}
                  title={tr("Clear conversation")}
                  onClick={clear}
                >
                  <RotateCcw size={18} />
                </button>
                <button
                  aria-label={tr("Close chat")}
                  title={tr("Close")}
                  onClick={() => setVisible(false)}
                >
                  <X size={22} />
                </button>
              </div>
              <div
                className="chat-feed"
                ref={feed}
                role="log"
                aria-live="polite"
                aria-label={tr("Conversation")}
              >
                <p>
                  {tr(
                    connected
                      ? "Your question, recent chat and field details will be sent to the configured agent."
                      : farm
                        ? "What would you like to check for {name}? I can show saved details, list pending tasks or help you scan a crop."
                        : "Welcome! I can help you sign in, add a farm or find a tool.",
                    farm || {},
                  )}
                </p>
                {messages.map((m, i) => (
                  <div className={m.user ? "mine" : "reply"} key={i}>
                    <span className="sr">
                      {m.user ? tr("You") : "AgriShield"}
                    </span>
                    {m.tasks ? tr("Today’s tasks") : m.text}
                    {m.tasks && farm && <TaskSummary items={today} />}
                    {m.label && (
                      <button className="link" onClick={() => jump(m)}>
                        {tr(m.label)}
                        <ArrowRight size={16} />
                      </button>
                    )}
                  </div>
                ))}
                {busy && (
                  <small role="status">{tr("Waiting for the agent…")}</small>
                )}
                {failure && <p role="alert">{tr(failure)}</p>}
              </div>
              <div className="chat-suggestions">
                {(farm ? farmPrompts : guestPrompts).map((q) => (
                  <button
                    key={tr(q)}
                    disabled={busy}
                    onClick={() => ask(tr(q))}
                  >
                    {tr(q)}
                  </button>
                ))}
              </div>
              <form
                className="chat-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(draft);
                }}
              >
                <input
                  aria-label={tr("Message")}
                  ref={input}
                  value={draft}
                  placeholder={tr("Ask a question…")}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={1000}
                  disabled={busy}
                  autoComplete="off"
                />
                <button
                  className="primary"
                  aria-label={tr("Send message")}
                  disabled={busy || !draft.trim()}
                >
                  <Send size={19} />
                </button>
              </form>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
