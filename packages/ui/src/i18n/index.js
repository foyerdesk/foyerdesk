// To add a language: create <code>.js with the same keys as en.js, import it here and add it to `languages`.
import en from "./en.js";
import ru from "./ru.js";

export const languages = { en, ru };
export const languageNames = { en: "English", ru: "Русский" };
const base = (code) => String(code ?? "").toLowerCase().split("-")[0];

// "auto" (the browser's languages, in the person's order) or a code; the person's own choice (saved by the screens) comes first.
export function pickLanguage(option, saved = null, browser = []) {
  if (option !== "auto") return languages[base(option)] ? base(option) : "en";
  if (languages[base(saved)]) return base(saved);
  for (const code of browser) if (languages[base(code)]) return base(code);
  return "en";
}

export function translator(code = "en") {
  const dictionary = languages[base(code)] ?? en;
  return (key, vars = {}) => {
    const template = dictionary[key] ?? en[key] ?? key;
    return template.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : `{${name}}`));
  };
}
