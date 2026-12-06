// Light, dark or follow the system, as the Chatwoot dashboard does (dashboard/helper/themeHelper.js and App.vue):
// the choice is kept in localStorage ("auto" by default), the class "dark" goes on <body>, color-scheme on <html>,
// and the page follows the operating system while the choice is "auto".
const KEY = "fd-color-scheme";
export const SCHEMES = ["light", "dark", "auto"];

export const storedScheme = () => { try { const v = localStorage.getItem(KEY); return SCHEMES.includes(v) ? v : null; } catch { return null; } };
export const saveScheme = (scheme) => { try { localStorage.setItem(KEY, scheme); } catch { /* private mode: the choice lasts until the page is closed */ } };

// options.theme: "auto" (default), "light", "dark", or "host" when the site manages the dark class itself and the portal must not touch it.
export function createTheme(initial) {
  const host = initial === "host";
  const mql = matchMedia("(prefers-color-scheme: dark)");
  const hadDark = document.body.classList.contains("dark");
  const hadScheme = document.documentElement.style.getPropertyValue("color-scheme");
  let scheme = storedScheme() ?? (SCHEMES.includes(initial) ? initial : "auto");
  const apply = () => {
    if (host) return;
    const dark = scheme === "dark" || (scheme === "auto" && mql.matches);
    document.body.classList.toggle("dark", dark);
    document.documentElement.style.setProperty("color-scheme", dark ? "dark" : "light");
  };
  const onSystem = () => apply();
  mql.addEventListener?.("change", onSystem);
  apply();
  return {
    host,
    get scheme() { return scheme; },
    set(next) { if (host || !SCHEMES.includes(next)) return; scheme = next; saveScheme(next); apply(); },
    destroy() {
      mql.removeEventListener?.("change", onSystem);
      if (host) return;
      document.body.classList.toggle("dark", hadDark);
      if (hadScheme) document.documentElement.style.setProperty("color-scheme", hadScheme); else document.documentElement.style.removeProperty("color-scheme");
    },
  };
}
