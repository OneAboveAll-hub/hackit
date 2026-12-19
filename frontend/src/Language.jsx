import React, { useState, useEffect, createContext, useContext } from "react";
import { Languages } from "lucide-react";
import words from "./translations.json";

const Lang = createContext(null);
export const useLang = () => useContext(Lang);
const options = { en: "English", te: "తెలుగు", hi: "हिन्दी" };
const key = "agri-language";
function initial() {
  try {
    const value = localStorage.getItem(key);
    if (Object.hasOwn(options, value)) return value;
  } catch {}
  return "en";
}
export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(initial);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = "AgriShield · " + t("Farmer portal");
    try {
      localStorage.setItem(key, lang);
    } catch {}
  }, [lang]);
  function t(key, values = {}) {
    const phrase =
      lang === "en" ? key : words[key]?.[lang === "te" ? 0 : 1] || key;
    return phrase?.replace(/\{(\w+)\}/g, (part, k) => values[k] ?? part);
  }
  return <Lang.Provider value={{ lang, t, setLang }}>{children}</Lang.Provider>;
}
export function LanguagePicker() {
  const { lang, t, setLang } = useLang();
  return (
    <label className="language">
      <Languages aria-hidden="true" size={18} />
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        aria-label={t("Language")}
      >
        {Object.entries(options).map(([id, name]) => (
          <option value={id} key={id} lang={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
