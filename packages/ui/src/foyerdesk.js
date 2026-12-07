// Foyerdesk screens. Call mountFoyerdesk(element, options). No framework; all text is added as text nodes.
// options: { lang, apiBase, authBase, loginUrl, brand, headingLevel }  (headingLevel: 1 by default; use 2 when the host page has its own h1)
import { h, clear } from "./dom.js";
import { createApi, newRequestId } from "./api.js";
import { translator, pickLanguage, languages, languageNames } from "./i18n/index.js";
import { accentVars } from "./accent.js";
import { createTheme } from "./theme.js";
import { icon } from "./icons.js";
import { VERSION } from "./version.js";
import { createTray, attachmentEl } from "./files.js";

const SAFETY_MS = 300_000;   // double-check with the live connection open
const FALLBACK_MS = 20_000;  // checks without it, tab visible
const MIN_GAP_MS = 1_000;
const HEARTBEAT_MS = 50_000;
const SESSION_RESUME_MS = 30_000;

const parseRoute = () => {
  const [hash, query = ""] = (location.hash.replace(/^#/, "") || "/").split("?");
  const page = Math.max(1, Math.min(1000, Number(new URLSearchParams(query).get("page")) || 1));
  let m;
  if ((m = /^\/topic\/([0-9]{1,12})$/.exec(hash))) return { name: "topic", id: Number(m[1]) };
  if (hash === "/new") return { name: "new" };
  if (hash === "/resolved") return { name: "list", tab: "resolved", page };
  if (hash === "/open") return { name: "list", tab: "open", page };
  return { name: "list", tab: "all", page }; // the whole history, closed topics included
};

// Only an https picture is shown; a broken one is replaced by the initials.
const safeImage = (value) => { try { const u = new URL(String(value)); return u.protocol === "https:" ? u.href : null; } catch { return null; } };
// A logo is an https address or a path on the same site ("/logo.png"); never "//host", "http:", "data:" or "javascript:".
const safeLogo = (value) => (typeof value === "string" && (/^\/(?!\/)[^\s]*$/.test(value) || /^https:\/\/[^\s]+$/.test(value)) ? value : null);
const PROJECT_URL = "https://github.com/foyerdesk/foyerdesk";
const SVG = "http://www.w3.org/2000/svg";
// FoyerDesk's own mark (assets/brand/icon.svg), built from DOM nodes so it needs no request and no data: address.
function builtInMark() {
  const el = (name, attrs, ...kids) => { const n = document.createElementNS(SVG, name); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); kids.forEach((c) => n.append(c)); return n; };
  const grad = el("linearGradient", { id: "fd-mark-g", x1: "0", y1: "0", x2: "1", y2: "1" }, el("stop", { "stop-color": "#38BDF8" }), el("stop", { offset: "1", "stop-color": "#2563EB" }));
  return el("svg", { viewBox: "0 0 256 256", width: "24", height: "24", class: "fd-mark", "data-testid": "brand-mark", "aria-hidden": "true", focusable: "false" },
    el("defs", {}, grad),
    el("path", { fill: "url(#fd-mark-g)", d: "M54 28h104c28 0 50 22 50 50v89c0 12-10 22-22 22H76c-28 0-50-22-50-50V56c0-15 13-28 28-28z" }),
    el("path", { fill: "#fff", stroke: "#7DB3F5", "stroke-width": "5", "stroke-linejoin": "round", d: "M91 77h108c19 0 34 15 34 34v53c0 18-12 32-29 37l-83 26c-13 4-26-6-26-20V111c0-19-15-34-34-34z" }),
    el("g", { fill: "#2563EB" }, el("circle", { cx: "125", cy: "137", r: "9" }), el("circle", { cx: "157", cy: "137", r: "9" }), el("circle", { cx: "189", cy: "137", r: "9" })));
}
// Every page that mounts the portal gets a tab icon. A page that already has its own is left alone; otherwise the FoyerDesk mark that ships next to this file
// is used (an address on the same site, so a strict Content-Security-Policy allows it), or options.iconUrl when the site gives one.
function ensureIcons(iconUrl) {
  if (document.head.querySelector('link[rel~="icon"]')) return [];
  const own = safeLogo(iconUrl);
  const set = own ? [{ rel: "icon", href: own }] : [
    { rel: "icon", type: "image/svg+xml", href: new URL("./favicon.svg", import.meta.url).href },
    { rel: "icon", type: "image/png", sizes: "32x32", href: new URL("./favicon-32.png", import.meta.url).href },
    { rel: "apple-touch-icon", href: new URL("./apple-touch-icon.png", import.meta.url).href }];
  return set.map((attrs) => { const link = h("link", attrs); document.head.append(link); return link; });
}
const initials = (name) => (String(name ?? "").trim().split(/\s+/).map((w) => Array.from(w)[0]).slice(0, 2).join("").toUpperCase() || "?");

export function mountFoyerdesk(root, options = {}) {
  // options.lang: a code ("en", "ru") fixes the language; "auto" follows the person's saved choice, then the browser's languages, then English.
  const LANG_KEY = "fd-lang";
  const savedLang = () => { try { return localStorage.getItem(LANG_KEY); } catch { return null; } };
  const lang = pickLanguage(options.lang ?? "en", savedLang(), navigator.languages?.length ? navigator.languages : [navigator.language]);
  const t = translator(lang);
  const api = createApi(options.apiBase, options.authBase);
  const brand = options.brand ?? t("title");
  const loginUrl = options.loginUrl ?? "/api/auth/login?returnTo=" + encodeURIComponent(location.pathname);
  const level = options.headingLevel === 2 ? 2 : 1;
  const brandTag = "h" + level, titleTag = "h" + (level + 1);
  const baseTitle = document.title.replace(/^\(\d+\) /, "");
  // Top left: the mark and the name. Default: FoyerDesk's mark linking to the project. An operator's logo (and where it links) are options.
  const logo = safeLogo(options.logoUrl);
  const brandBlock = (cls) => {
    const mark = logo ? h("img", { class: "fd-mark", src: logo, alt: "", width: "24", height: "24", "data-testid": "brand-mark" }) : builtInMark();
    const href = logo ? (safeLogo(options.logoHref) ?? options.homeUrl ?? null) : PROJECT_URL;
    const markEl = href ? h("a", { class: "fd-brand-link", href, rel: "noopener", "data-testid": "brand-link", "aria-label": logo ? brand : "FoyerDesk (project page)" }, mark) : mark;
    // The name with the version under it, as the Chatwoot super admin panel shows its name and version at the top left.
    return h("div", { class: "fd-brandrow " + cls }, markEl, h("div", { class: "fd-brandtext" }, h(brandTag, { class: "fd-brand", text: brand }), h("p", { class: "fd-version" }, h("a", { class: "fd-version-link", href: PROJECT_URL, target: "_blank", rel: "noopener", "data-testid": "version", title: t("projectPage"), text: "FoyerDesk " + VERSION }))));
  };

  const s = {
    epoch: 0, access: "checking", reason: null, account: null,
    recent: { topics: [], total: 0 }, route: parseRoute(), signedIn: false,
    ws: null, wsOpen: false, attempts: 0, timers: { safety: null, retry: null, heartbeat: null, gap: null }, lastRun: 0,
    newDraft: null, replyDraft: null, view: null,
  };
  const wrap = h("div", { class: "fd", lang });
  const theme = createTheme(options.theme); // light, dark or the system, like the Chatwoot dashboard; options.theme "host" leaves it to the site
  const tabIcons = ensureIcons(options.iconUrl);
  // The site owner's accent colour (options.accent, "#rrggbb"); anything else is ignored. The derived values keep text readable in both themes.
  const accent = accentVars(options.accent);
  if (accent) for (const [name, value] of Object.entries(accent)) wrap.style.setProperty(name, value);
  root.append(wrap);
  // The portal covers the whole window, so the page behind it must not be reachable by keyboard or screen reader:
  // every sibling along the way from the portal up to <body> is made inert and restored when the portal is removed.
  const inerted = [];
  for (let node = root; node && node !== document.body; node = node.parentElement) {
    for (const sibling of node.parentElement?.children ?? []) if (sibling !== node && !sibling.inert && sibling.tagName !== "SCRIPT") { sibling.inert = true; inerted.push(sibling); }
  }
  if (new URLSearchParams(location.search).has("auth_error")) {
    s.reason = "authError";
    history.replaceState(null, "", location.pathname + location.hash);
  }

  // ---------- helpers ----------
  const listHash = (tab, page) => (tab === "open" ? "#/open" : tab === "resolved" ? "#/resolved" : "#/") + (page > 1 ? "?page=" + page : "");
  const backHref = () => (s.lastList ? listHash(s.lastList.tab, s.lastList.page) : "#/"); // Back returns to the list the person came from, with its tab and page
  const locale = options.lang === "auto" ? lang : (options.lang || "en"); // dates follow the interface language, not the browser's
  const knownStatuses = new Set(["open", "pending", "resolved"]);
  const statusName = (label) => (knownStatuses.has(String(label).toLowerCase()) ? String(label).toLowerCase() : "open");
  const statusKey = (label) => "status_" + statusName(label);
  // One row of the list, built from Chatwoot's classic ConversationCard (components/widgets/conversation/ConversationCard.vue):
  // a 32 px rounded avatar, an optional meta line, the name (here the subject), a one-line preview, and the time with the unread badge at the right.
  // The avatar colours are Chatwoot's (components-next/avatar/Avatar.vue): the pair is chosen by the length of the name.
  const avatarIndex = (name) => String(name ?? "").length % 6;
  const rowEl = (x, current) => {
    const meta = statusName(x.status) === "open" ? null : badge(x.status);
    return h("a", { class: "fd-row" + (current ? " fd-current" : "") + (x.unread ? " fd-unread-row" : "") + (x.tab === "resolved" ? " fd-done" : ""), href: `#/topic/${x.id}`, "data-testid": "topic-row", ...(current ? { "aria-current": "page" } : {}) },
      x.unread ? h("span", { class: "fd-sr", text: t("unreadPrefix") + " " }) : null,
      h("span", { class: "fd-avatar-box" }, h("span", { class: "fd-row-avatar fd-av-" + avatarIndex(x.subject), "aria-hidden": "true", text: initials(x.subject) })),
      h("span", { class: "fd-row-main" },
        meta ? h("span", { class: "fd-row-meta" }, meta) : null,
        h("span", { class: "fd-row-subject", text: x.subject }),
        h("span", { class: "fd-row-preview", text: x.preview ?? "" }),
        h("span", { class: "fd-row-side" + (meta ? " fd-has-meta" : "") },
          h("span", { class: "fd-row-time", text: when(x.at) }),
          x.unread ? h("span", { class: "fd-unread-pill", "aria-hidden": "true", "data-testid": "row-unread" }) : null)));
  };
  const badge = (label) => h("span", { class: `fd-badge fd-${statusName(label)}`, text: t(statusKey(label)) });
  const when = (at) => {
    if (!Number.isFinite(at) || at <= 0) return "";
    const d = new Date(at * 1000), now = new Date();
    return d.toDateString() === now.toDateString()
      ? d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString(locale, { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  };
  const clock = (at) => (Number.isFinite(at) && at > 0 ? new Date(at * 1000).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) : "");
  const dayLabel = (at) => { const d = new Date(at * 1000); return d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }); };
  const errorText = (res) => {
    const code = res.data?.error;
    const key = code ? "err_" + code : "";
    if (key && t(key) !== key) return t(key); // a reason the Worker named wins over the general texts below
    if (res.status === 0) return t("err_offline");
    if (res.status === 429) return t("err_rate_limited");
    if (res.status >= 500) return t("err_server");
    return t("err_generic");
  };
  const updateTitle = () => {
    const n = s.recent.topics.filter((x) => x.unread).length;
    document.title = n > 0 ? `(${n}) ${baseTitle}` : baseTitle;
  };

  // Where the visitor came from (for example ?src=linkedin). Kept for the tab and sent along with the sign-in link, so the site can tell the team.
  const sourceKey = "foyerdesk-src";
  const readSource = () => {
    try {
      const fromLink = (new URLSearchParams(location.search).get("src") ?? "").toLowerCase();
      if (/^[a-z0-9_-]{1,32}$/.test(fromLink)) sessionStorage.setItem(sourceKey, fromLink);
      return sessionStorage.getItem(sourceKey) ?? "";
    } catch { return ""; }
  };
  const signInHref = () => {
    const source = readSource();
    return source && !/[?&]src=/.test(loginUrl) ? loginUrl + (loginUrl.includes("?") ? "&" : "?") + "src=" + encodeURIComponent(source) : loginUrl;
  };
  readSource();

  // Text typed but not sent survives a sign-in or an ended session (kept in this tab only, and only offered again to the same account). Signing out deletes it.
  const draftPrefix = "foyerdesk-draft-";
  const draftOwner = () => String(s.account?.email ?? s.account?.name ?? "");
  const loadDraft = (name) => {
    try { const d = JSON.parse(sessionStorage.getItem(draftPrefix + name) ?? "null"); return d && d.owner === draftOwner() && draftOwner() ? d : null; } catch { return null; }
  };
  const saveDraft = (name, fields) => {
    try {
      if (Object.values(fields).every((v) => !String(v).trim())) sessionStorage.removeItem(draftPrefix + name);
      else sessionStorage.setItem(draftPrefix + name, JSON.stringify({ owner: draftOwner(), ...fields }));
    } catch { /* storage unavailable: the text just is not kept */ }
  };
  const clearDrafts = () => {
    try { Object.keys(sessionStorage).filter((k) => k.startsWith(draftPrefix)).forEach((k) => sessionStorage.removeItem(k)); } catch { /* nothing kept */ }
  };

  // ---------- session and guest ----------
  function endSession(reason) {
    if (reason === "expired") rememberTarget(); // the address is cleared below; after signing in the visitor comes back to this topic
    s.epoch += 1;
    stopLive();
    s.signedIn = false; s.account = null; s.access = "guest"; s.reason = reason;
    s.recent = { topics: [], total: 0 }; s.pane = null; s.view = null;
    if (location.hash) history.replaceState(null, "", location.pathname + location.search); // no stale "#/topic/158" after leaving
    updateTitle();
    renderGuest();
  }

  // A link such as /support#/topic/14 must lead back to that topic after signing in: the server never sees the part after "#", so it is kept here.
  const returnKey = "foyerdesk-return";
  const wantedTarget = /^#\/(topic\/[0-9]{1,12}|new|open|resolved)$/;
  function rememberTarget() { try { if (wantedTarget.test(location.hash)) sessionStorage.setItem(returnKey, location.hash); } catch { /* storage unavailable: the visitor lands on the list */ } }
  function restoreTarget() {
    try { const back = sessionStorage.getItem(returnKey); sessionStorage.removeItem(returnKey); if (back && wantedTarget.test(back) && !location.hash) location.hash = back; } catch { /* nothing kept */ }
  }

  function renderGuest() {
    clear(wrap);
    // Each reason has its own clear title, so a visitor who just signed out sees it said plainly, not as a small grey line.
    const key = { signedOut: "signedOut", expired: "expired", authError: "authError" }[s.reason];
    const title = key ? t(key + "Title") : t("guestTitle");
    const body = key ? t(key + "Body") : t("guestDefault");
    const heading = h(titleTag, { tabindex: "-1", "data-testid": "guest-title", class: "fd-guest-title" + (key ? " fd-reason" : ""), text: title });
    wrap.dataset.state = "guest";
    wrap.append(h("section", { class: "fd-guest", "data-testid": "sign-in-panel" },
      h("div", { class: "fd-auth-card", "data-reason": key ?? "" }, brandBlock("fd-brandrow-card"),
        key ? null : h("p", { class: "fd-muted", text: t("intro") }),
        heading, h("p", { role: "status", "data-testid": "guest-notice", class: "fd-muted", text: body }),
        h("a", { class: "fd-btn fd-primary", href: signInHref(), onclick: rememberTarget, text: key === "signedOut" ? t("signInAgain") : t("signIn") }),
        options.homeUrl ? h("a", { class: "fd-home fd-guest-home", href: options.homeUrl, "data-testid": "home-link", text: t("backToSite") }) : null)));
    if (s.reason === "signedOut") heading.focus();
  }

  function renderPlain(text, testid) {
    clear(wrap);
    wrap.dataset.state = testid === "checking" ? "checking" : "guest"; // while the session is being checked the host must not show the guest texts
    wrap.append(h("section", { class: "fd-guest" }, h("div", { class: "fd-auth-card" }, h(brandTag, { class: "fd-brand", text: brand }), h("p", { role: "status", class: "fd-muted", "data-testid": testid, text }))));
  }

  async function boot(quiet = false) {
    if (!quiet) renderPlain(t("checking"), "checking");
    const mine = s.epoch;
    const res = await api.session();
    if (mine !== s.epoch) return;
    if (res.status === 401) { if (!quiet) { s.access = "guest"; rememberTarget(); renderGuest(); } return; }
    if (res.status !== 200) { if (!quiet) { s.access = "unavailable"; renderPlain(t("unavailable"), "unavailable"); } return; }
    s.account = res.data?.account ?? {}; s.access = "signed-in"; s.signedIn = true;
    s.limits = res.data?.attachments ?? null; // null: files are switched off on this site
    restoreTarget(); s.route = parseRoute();
    buildShell();
    openRoute(); // the page is usable at once; the side list fills in when it arrives and never rebuilds what the visitor is typing
    connect();
    scheduleSafety();
    const loaded = await loadRecent();
    if (mine !== s.epoch) return;
    // A visitor with no topics yet (for example one who followed a link from a message) goes straight to writing, not to an empty list.
    if (loaded && s.recent.total === 0 && s.route.name === "list" && !location.hash.replace("#", "")) location.replace("#/new");
  }

  // Redraws (a push from the server, a page of the list) must not throw the keyboard focus away: the focused link or button is found again by what it is.
  const focusKey = (el) => (el ? `${el.getAttribute("data-testid") ?? ""}|${el.getAttribute("href") ?? ""}|${el.textContent}` : null);
  function keepFocus(container, redraw) {
    const active = document.activeElement;
    const key = active && container.contains(active) ? focusKey(active) : null;
    redraw();
    if (!key) return;
    const again = [...container.querySelectorAll("a, button")].find((el) => focusKey(el) === key);
    if (again) again.focus({ preventScroll: true });
  }

  // ---------- shell ----------
  let asideCard, paneBox, badgeBox, main, shell;
  // The application frame of the Chatwoot dashboard: a left column (brand, new topic, navigation, and at the bottom the signed-in person),
  // the list column, and the conversation. Sidebar.vue: 200 px column, the profile block pinned at the bottom with a top border.
  function buildShell() {
    clear(wrap);
    delete wrap.dataset.state;
    s.menuOpen = false;
    asideCard = h("div", { class: "fd-account", "data-testid": "account-card", onkeydown: onAccountKey });
    paneBox = h("section", { class: "fd-listcol", "data-testid": "topic-pane", "aria-label": t("topics") });
    badgeBox = h("div", { class: "fd-badgebox" });
    const top = h("div", { class: "fd-side-top" }, brandBlock("fd-brandrow-side"),
      h("a", { class: "fd-btn fd-primary", href: "#/new", "data-testid": "side-new-topic", text: t("newTopic") }));
    const nav = h("nav", { class: "fd-nav", "aria-label": t("topics") }, h("a", { class: "fd-nav-leaf fd-nav-active", href: "#/", "aria-current": "page", text: t("topics") }));
    const side = h("aside", { class: "fd-sidebar", "data-testid": "sidebar" }, top, badgeBox, nav, asideCard);
    main = h("div", { class: "fd-main" }); // not a <main>: the host page owns the main landmark
    shell = h("div", { class: "fd-shell" }, side, paneBox, main);
    wrap.append(shell);
    renderAccount(); renderRecent(); renderPane();
  }

  // The person's block is the Chatwoot sidebar profile (components-next/sidebar/SidebarProfileMenu.vue): one button with the avatar, name and e-mail,
  // and a menu above it with the appearance choice and Sign out. The menu is a real ARIA menu: arrow keys, Home/End, Escape returns to the button.
  let acctBtn = null, acctMenu = null;
  const menuItems = () => (acctMenu ? [...acctMenu.querySelectorAll('[role="menuitem"]:not(:disabled), [role="menuitemradio"]:not(:disabled)')] : []);
  function setMenu(open, focus = null) {
    s.menuOpen = open;
    if (!acctBtn || !acctMenu) return;
    acctMenu.hidden = !open; acctBtn.setAttribute("aria-expanded", String(open)); acctBtn.classList.toggle("fd-open", open);
    if (open && focus) { const items = menuItems(); (focus === "last" ? items.at(-1) : items[0])?.focus(); }
    if (!open && focus === "button") acctBtn.focus();
  }
  function onAccountKey(e) {
    if (!s.menuOpen) { if (e.target === acctBtn && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setMenu(true, e.key === "ArrowUp" ? "last" : "first"); } return; }
    const items = menuItems(), i = items.indexOf(document.activeElement);
    const go = (n) => { e.preventDefault(); items[n]?.focus(); };
    if (e.key === "Escape") { e.preventDefault(); setMenu(false, "button"); }
    else if (e.key === "ArrowDown") go((i + 1) % items.length);
    else if (e.key === "ArrowUp") go((i <= 0 ? items.length : i) - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Tab") setMenu(false);
  }
  function chooseLang(key) { try { if (key === "auto") localStorage.removeItem(LANG_KEY); else localStorage.setItem(LANG_KEY, key); } catch { /* storage blocked: the choice lasts until reload */ } location.reload(); }
  function chooseTheme(key) { theme.set(key); setMenu(false); renderAccount(); acctBtn?.focus(); }

  function renderAccount() {
    const a = s.account ?? {};
    const name = a.name || a.email || "";
    const avatar = safeImage(a.picture) ? h("img", { class: "fd-avatar", src: safeImage(a.picture), alt: "", referrerpolicy: "no-referrer", onerror: (e) => e.target.replaceWith(h("span", { class: "fd-avatar fd-initials", "aria-hidden": "true", text: initials(name) })) })
      : h("span", { class: "fd-avatar fd-initials", "aria-hidden": "true", text: initials(name) });
    const item = (attrs, iconName, label, trailing) => h(attrs.href ? "a" : "button", { class: "fd-menu-item", ...(attrs.href ? {} : { type: "button" }), ...attrs }, icon(iconName), h("span", { class: "fd-menu-text", text: label }), trailing ?? null);
    const themes = [["light", "sun", "themeLight"], ["dark", "moon", "themeDark"], ["auto", "monitor", "themeSystem"]];
    acctBtn = h("button", { type: "button", class: "fd-account-btn", "data-testid": "account-menu-button", "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "fd-account-menu", onclick: () => setMenu(!s.menuOpen) },
      avatar,
      h("span", { class: "fd-account-text" },
        h("span", { class: "fd-account-name", text: name || t("signedIn") }),
        a.name && a.email ? h("span", { class: "fd-account-mail", text: a.email }) : null));
    acctMenu = h("div", { id: "fd-account-menu", class: "fd-menu", role: "menu", "aria-label": t("accountMenu"), "data-testid": "account-menu", hidden: true },
      h("p", { class: "fd-menu-info fd-small", role: "none" }, h("span", { class: "fd-dot", "aria-hidden": "true" }), " " + t("signedIn"), " ",
        a.provider ? h("span", { class: "fd-chip", "data-testid": "account-provider", text: t("via", { provider: ({ linkedin: "LinkedIn", google: "Google", email: "email" })[a.provider] ?? a.provider }) }) : null),
      theme.host ? null : h("div", { class: "fd-menu-group", role: "group", "aria-label": t("appearance") },
        h("p", { class: "fd-menu-label", "aria-hidden": "true", text: t("appearance") }),
        themes.map(([key, ic, label]) => item({ role: "menuitemradio", "aria-checked": String(theme.scheme === key), "data-testid": "theme-" + key, onclick: () => chooseTheme(key) }, ic, t(label), theme.scheme === key ? icon("check") : null))),
      options.lang === "auto" ? h("div", { class: "fd-menu-group", role: "group", "aria-label": t("language") },
        h("p", { class: "fd-menu-label", "aria-hidden": "true", text: t("language") }),
        [["auto", t("langAuto")], ...Object.keys(languages).map((code) => [code, languageNames[code] ?? code])].map(([key, label]) => {
          const chosen = (savedLang() && languages[savedLang()] ? savedLang() : "auto") === key;
          return item({ role: "menuitemradio", "aria-checked": String(chosen), "data-testid": "lang-" + key, onclick: () => chooseLang(key) }, "globe", label, chosen ? icon("check") : null);
        })) : null,
      h("hr", { class: "fd-menu-sep", role: "separator" }),
      options.homeUrl ? item({ role: "menuitem", href: options.homeUrl, "data-testid": "home-link" }, "back", t("backToSite")) : null,
      item({ role: "menuitem", "data-testid": "sign-out", onclick: signOut }, "power", t("signOut")));
    clear(asideCard).append(acctBtn, acctMenu);
    setMenu(!!s.menuOpen);
  }

  function renderRecent() {
    const unread = s.recent.topics.filter((x) => x.unread).length;
    clear(badgeBox);
    if (unread > 0) badgeBox.append(h("p", { class: "fd-unread", role: "status", "data-testid": "unread-badge", text: unread === 1 ? t("oneNewReply") : t("manyNewReplies", { n: unread }) }));
    updateTitle();
  }

  // The side list of a desktop (on a phone the list is the page itself): tabs, rows, paging. Fetched again only when the tab or page changes or something pushed.
  function renderPane() { keepFocus(paneBox, drawPane); }
  function drawPane() {
    clear(paneBox);
    const want = s.lastList ?? { tab: "all", page: 1 };
    const tabLink = (name, href, key) => h("a", { class: "fd-tab" + (want.tab === name ? " fd-active" : ""), ...(want.tab === name ? { "aria-current": "page" } : {}), href, "data-testid": "tab-" + name, text: t(key) });
    paneBox.append(h("div", { class: "fd-list-head" }, h("h2", { class: "fd-list-title", text: t("topics") })),
      h("nav", { class: "fd-tabs", "aria-label": t("topicsFilter") }, tabLink("all", "#/", "tabAll"), tabLink("open", "#/open", "tabOpen"), tabLink("resolved", "#/resolved", "tabResolved")));
    const data = s.pane?.tab === want.tab && s.pane?.page === want.page ? s.pane : null;
    const body = h("nav", { class: "fd-rows", "aria-label": t("recent"), "data-testid": "topic-list" });
    paneBox.append(body);
    if (!data) { body.append(h("p", { class: "fd-muted fd-small fd-pad", role: "status", "data-testid": "loading", text: t("loading") })); return; }
    if (data.error) { body.append(h("div", { class: "fd-error fd-pad-m", role: "alert", "data-testid": "list-error" }, h("p", { text: errorText(data.error) }), h("button", { type: "button", class: "fd-btn fd-ghost", "data-testid": "retry", text: t("tryAgain"), onclick: () => (paneWantsFirst() ? loadRecent() : loadPane(true)) }))); return; }
    if (!data.topics.length) {
      const key = { all: "emptyAll", open: "emptyOpen", resolved: "emptyResolved" }[want.tab];
      body.append(h("div", { class: "fd-empty", "data-testid": "empty" }, h("p", { class: "fd-strong", text: t(key + "Title") }), h("p", { class: "fd-muted", text: t(key + "Hint") })));
      return;
    }
    for (const x of data.topics) body.append(rowEl(x, s.route.name === "topic" && s.route.id === x.id));
    if (data.pages > 1) {
      const go = (p) => { location.hash = listHash(want.tab, p); };
      paneBox.append(h("div", { class: "fd-pager" },
        h("button", { type: "button", class: "fd-btn fd-ghost", disabled: want.page <= 1, "data-testid": "prev", onclick: () => go(want.page - 1), text: t("prevPage") }),
        h("span", { class: "fd-muted fd-small", "data-testid": "page-of", text: t("pageOf", { page: want.page, pages: data.pages }) }),
        h("button", { type: "button", class: "fd-btn fd-ghost", disabled: want.page >= data.pages, "data-testid": "next", onclick: () => go(want.page + 1), text: t("nextPage") })));
    }
  }
  const paneWantsFirst = () => (!s.lastList || (s.lastList.tab === "all" && s.lastList.page === 1));
  // Everything that changed a topic redraws the counters and, when the pane shows another tab or page, that too.
  function refreshLists() { loadRecent(); if (!paneWantsFirst()) loadPane(true); }
  async function loadPane(force = false) {
    if (!s.signedIn) return;
    const want = s.lastList ?? { tab: "all", page: 1 };
    if (paneWantsFirst()) { renderPane(); return; } // "all, page 1" comes with the counters
    if (!force && s.pane?.tab === want.tab && s.pane?.page === want.page) { renderPane(); return; }
    const mine = s.epoch;
    const res = await api.topics(want.tab, want.page);
    if (mine !== s.epoch) return;
    if (res.status === 401) return endSession("expired");
    const again = s.lastList ?? { tab: "all", page: 1 };
    if (again.tab !== want.tab || again.page !== want.page) return; // the visitor moved on; the newer request draws
    s.pane = res.status === 200 && res.data ? { tab: want.tab, page: want.page, topics: res.data.topics ?? [], pages: res.data.pages ?? 1 } : { tab: want.tab, page: want.page, error: res };
    renderPane();
  }

  async function loadRecent() {
    const mine = s.epoch;
    const res = await api.topics("all", 1);
    if (mine !== s.epoch) return;
    if (res.status === 401) return endSession("expired");
    if (res.status === 200 && res.data) {
      s.recent = { topics: res.data.topics ?? [], total: res.data.total ?? 0 };
      if (paneWantsFirst()) s.pane = { tab: "all", page: 1, topics: s.recent.topics, pages: res.data.pages ?? 1 };
      renderRecent(); renderPane(); return true;
    }
    if (paneWantsFirst()) { s.pane = { tab: "all", page: 1, error: res }; renderPane(); }
    return false;
  }

  let signingOut = false;
  async function signOut() {
    if (signingOut) return;
    signingOut = true;
    const button = asideCard.querySelector('[data-testid="sign-out"]');
    const label = button?.querySelector(".fd-menu-text");
    if (button) { button.disabled = true; if (label) label.textContent = t("signingOut"); }
    asideCard.querySelector('[data-testid="signout-error"]')?.remove();
    const mine = s.epoch;
    const res = await api.logout();
    signingOut = false;
    if (mine !== s.epoch) return;
    // 401, 403 and 404 mean the session is already gone: the visitor is signed out, which is what was asked for.
    if ((res.status >= 200 && res.status < 300) || [401, 403, 404].includes(res.status)) { clearDrafts(); endSession("signedOut"); return; }
    if (button) { button.disabled = false; if (label) label.textContent = t("signOut"); }
    (acctMenu ?? asideCard).append(h("p", { class: "fd-error fd-small", role: "alert", "data-testid": "signout-error", text: t("signOutFailed") }));
  }

  // ---------- routing ----------
  function openRoute() {
    if (!s.signedIn) return;
    s.route = parseRoute();
    s.view = null;
    shell.dataset.view = s.route.name; // on a phone the open topic takes the whole screen
    clear(main);
    if (s.route.name === "new") viewNew();
    else if (s.route.name === "topic") viewTopic(s.route.id);
    else { s.lastList = { tab: s.route.tab, page: s.route.page }; viewList(s.route.tab, s.route.page); }
    renderRecent();
    renderPane();
    loadPane();
  }
  const wide = matchMedia("(min-width:1024px)");
  const onWide = () => { if (s.signedIn) renderPane(); };
  wide.addEventListener("change", onWide);
  const listeners = [[window, "hashchange", openRoute], [wide, "change", onWide]];
  window.addEventListener("hashchange", openRoute);

  // ---------- list ----------
  // The list lives in its own column (the pane); this is only what the conversation area shows beside it.
  function viewList(tab, page) {
    const view = { kind: "list", tab, page, placeholder: true };
    s.view = view;
    clear(main).append(h("div", { class: "fd-placeholder", "data-testid": "no-topic-selected" }, h("p", { class: "fd-strong", text: t("selectTopic") }), h("p", { class: "fd-muted", text: t("selectTopicHint") })));
  }

  // ---------- new topic ----------
  function viewNew() {
    s.view = { kind: "new" };
    const subject = h("input", { id: "fd-subject", name: "subject", type: "text", maxlength: "120", autocomplete: "off" });
    const message = h("textarea", { id: "fd-message", name: "message", rows: "6", maxlength: "3000", required: true, placeholder: t("messagePlaceholder") });
    const error = h("p", { class: "fd-error", role: "alert", "data-testid": "form-error", hidden: true });
    const submit = h("button", { type: "submit", class: "fd-btn fd-primary", "data-testid": "create", text: t("create") });
    const tray = s.limits ? createTray({ t, limits: s.limits, labelled: true }) : null;
    const form = h("form", { class: "fd-card fd-form", novalidate: true },
      h("label", { for: "fd-subject", text: t("subject") }), subject, h("p", { class: "fd-muted fd-small", text: t("subjectHint") }),
      h("label", { for: "fd-message", text: t("message") }), message, tray?.list, tray?.error, tray ? h("div", { class: "fd-attach-row" }, tray.button, tray.input) : null, tray?.rules, error,
      h("div", { class: "fd-actions" }, h("a", { class: "fd-btn fd-ghost", href: backHref(), text: t("back") }), submit));
    if (tray) { tray.bindDrop(form); tray.bindPaste(message); }
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const text = message.value.trim(), title = subject.value.trim();
      if (!text) { error.hidden = false; error.textContent = t("err_message_required"); return; }
      // The same text keeps the same request id, so a retry after a lost answer cannot open a second topic.
      const sig = tray ? tray.signature() : "";
      if (!s.newDraft || s.newDraft.message !== text || s.newDraft.subject !== title || s.newDraft.sig !== sig) s.newDraft = { requestId: newRequestId(), subject: title, message: text, sig };
      submit.disabled = true; submit.textContent = t("creating"); error.hidden = true;
      const mine = s.epoch;
      const chosen = tray ? tray.files : [];
      let body = { requestId: s.newDraft.requestId, ...(title ? { subject: title } : {}), message: text };
      if (chosen.length) { body = new FormData(); body.set("requestId", s.newDraft.requestId); if (title) body.set("subject", title); body.set("message", text); for (const file of chosen) body.append("files", file, file.name); }
      const res = await api.createTopic(body);
      if (mine !== s.epoch) return;
      if (res.status === 401) return endSession("expired");
      if ((res.status === 200 || res.status === 201) && res.data?.id) {
        s.newDraft = null; saveDraft("new", {}); refreshLists();
        s.flash = res.data.filesFailed ? "filesNotSent" : null; // the topic exists but its files did not arrive: the topic page says so
        location.hash = `#/topic/${res.data.id}`; return;
      }
      submit.disabled = false; submit.textContent = t("create");
      error.hidden = false; error.textContent = errorText(res);
      if (res.data?.error === "conflict") s.newDraft = null;
    });
    const kept = loadDraft("new");
    if (kept) { subject.value = kept.subject ?? ""; message.value = kept.message ?? ""; }
    const keep = () => saveDraft("new", { subject: subject.value, message: message.value });
    subject.addEventListener("input", keep); message.addEventListener("input", keep);
    clear(main).append(h("div", { class: "fd-page-head" }, h("h2", { text: t("newTopicTitle") })), form);
    message.focus();
  }

  // ---------- topic ----------
  function viewTopic(id) {
    const view = { kind: "topic", id, messages: [], hasMore: false, topic: null, atBottom: true, loadingOlder: false };
    s.view = view; s.replyDraft = null;
    const title = h("h2", { "data-testid": "topic-title" });
    const badgeSlot = h("span", { "data-testid": "topic-status" });
    const actionSlot = h("span", {});
    const notice = h("p", { class: "fd-error", role: "alert", "data-testid": "topic-error", hidden: true });
    const list = h("ol", { class: "fd-messages" });
    const log = h("div", { role: "log", "aria-live": "polite", "aria-relevant": "additions", "aria-label": t("messagesList") }, list); // the log role belongs on a wrapper, not on the list
    const olderSlot = h("div", { class: "fd-older" });
    const scroller = h("div", { class: "fd-thread", role: "region", tabindex: "0", "aria-label": t("conversation"), "data-testid": "thread" }, olderSlot, log);
    const jump = h("button", { type: "button", class: "fd-jump", hidden: true, "data-testid": "new-message", text: t("newMessageBelow"), onclick: () => toBottom(true) });
    const box = h("textarea", { id: "fd-reply", rows: "1", maxlength: "3000", "aria-label": t("reply"), placeholder: t("replyPlaceholder") });
    const keptReply = loadDraft("reply-" + id);
    if (keptReply) box.value = keptReply.message ?? "";
    box.addEventListener("input", () => saveDraft("reply-" + id, { message: box.value }));
    // Send icon: dashboard-icons.json "send-outline" (Chatwoot shared/components/FluentIcon); the text stays for screen readers and for the "Sending…" state.
    const sendLabel = h("span", { class: "fd-sr", text: t("send") });
    const sendIcon = () => { const ns = "http://www.w3.org/2000/svg"; const svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("width", "20"); svg.setAttribute("height", "20"); svg.setAttribute("aria-hidden", "true"); const p = document.createElementNS(ns, "path"); p.setAttribute("fill", "currentColor"); p.setAttribute("d", "M5.694 12 2.299 3.272c-.236-.607.356-1.188.942-.982l.093.04 18 9a.75.75 0 0 1 .097 1.283l-.097.058-18 9c-.583.291-1.217-.244-1.065-.847l.03-.096L5.694 12 2.299 3.272 5.694 12ZM4.402 4.54l2.61 6.71h6.627a.75.75 0 0 1 .743.648l.007.102a.75.75 0 0 1-.649.743l-.101.007H7.01l-2.609 6.71L19.322 12 4.401 4.54Z"); svg.append(p); return svg; };
    const send = h("button", { type: "submit", class: "fd-send", "data-testid": "send" }, sendIcon(), sendLabel);
    const status = h("p", { class: "fd-muted fd-small", role: "status", "data-testid": "sent", hidden: true });
    const hint = h("p", { class: "fd-muted fd-small", "data-testid": "composer-hint", id: "fd-reply-hint", hidden: true });
    box.setAttribute("aria-describedby", "fd-reply-hint");
    const tray = s.limits ? createTray({ t, limits: s.limits, onChange: () => { status.hidden = true; } }) : null;
    const composeBox = h("div", { class: "fd-compose-box", "data-testid": "compose-box" }, box, tray?.button, send);
    const grow = () => { box.style.height = "auto"; box.style.height = Math.min(240, Math.max(32, box.scrollHeight)) + "px"; };
    box.addEventListener("input", grow);
    const composer = h("form", { class: "fd-composer", novalidate: true }, tray?.list, tray?.error, composeBox, tray?.input, hint, tray?.rules, status);
    if (tray) { tray.bindDrop(composer); tray.bindPaste(box); }
    const ratingSlot = h("section", { class: "fd-rating", "data-testid": "rating", hidden: true, "aria-label": t("ratePrompt") });
    Object.assign(view, { ratingSlot, title, badgeSlot, actionSlot, notice, list, olderSlot, scroller, jump, box, send, status, composer, hint });
    clear(main).append(h("div", { class: "fd-topic" },
      h("div", { class: "fd-topic-head" }, (() => { // chevron-left-outline from Chatwoot's FluentIcon set; the word stays for screen readers
        const ns = "http://www.w3.org/2000/svg"; const svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("width", "24"); svg.setAttribute("height", "24"); svg.setAttribute("aria-hidden", "true");
        const p = document.createElementNS(ns, "path"); p.setAttribute("fill", "currentColor"); p.setAttribute("d", "M15.53 4.22a.75.75 0 0 1 0 1.06L8.81 12l6.72 6.72a.75.75 0 1 1-1.06 1.06l-7.25-7.25a.75.75 0 0 1 0-1.06l7.25-7.25a.75.75 0 0 1 1.06 0Z"); svg.append(p);
        return h("a", { class: "fd-back", href: backHref() }, svg, h("span", { class: "fd-sr", text: t("back") }));
      })(), title, badgeSlot, actionSlot),
      notice, h("div", { class: "fd-thread-wrap" }, scroller, jump), ratingSlot, composer));
    requestAnimationFrame(grow); // a kept draft may be several lines
    scroller.addEventListener("scroll", () => {
      view.atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
      if (view.atBottom) jump.hidden = true;
    });
    composer.addEventListener("submit", async (event) => {
      event.preventDefault();
      const text = box.value.trim();
      const chosen = tray ? tray.files : [];
      if ((!text && !chosen.length) || view.sending) return; // a second Ctrl+Enter while sending must not send again
      const sig = text + "\u0000" + (tray ? tray.signature() : ""); // the same text and files keep the same request id, so a retry after a lost answer is not written twice
      if (!s.replyDraft || s.replyDraft.sig !== sig) s.replyDraft = { requestId: newRequestId(), sig };
      view.sending = true; send.disabled = true; sendLabel.textContent = t("sending"); notice.hidden = true;
      const mine = s.epoch;
      let body = { requestId: s.replyDraft.requestId, message: text };
      if (chosen.length) { body = new FormData(); body.set("requestId", s.replyDraft.requestId); body.set("message", text); for (const file of chosen) body.append("files", file, file.name); }
      const res = await api.reply(id, body);
      if (mine !== s.epoch || s.view !== view) return;
      view.sending = false; send.disabled = false; sendLabel.textContent = t("send");
      if (res.status === 401) return endSession("expired");
      if (res.status === 404) { notice.hidden = false; notice.textContent = t("topicNotFound"); return; }
      if (res.status === 200) {
        s.replyDraft = null;
        // Only what was sent is removed: words typed while the answer was on its way stay.
        if (box.value.trim() === text) { box.value = ""; grow(); saveDraft("reply-" + id, {}); } else saveDraft("reply-" + id, { message: box.value });
        if (tray && tray.signature() === sig.split("\u0000")[1]) tray.clear(); // the files that went are removed, files added meanwhile stay
        status.hidden = false; status.textContent = t("sent"); await pullTopic(view, true); loadRecent(); return; }
      notice.hidden = false; notice.textContent = errorText(res);
    });
    box.addEventListener("input", () => { status.hidden = true; });
    box.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") composer.requestSubmit(); });
    if (s.flash) { status.hidden = false; status.textContent = t(s.flash); s.flash = null; } // e.g. the topic was created but its files were not
    loadTopic(view);
  }

  function toBottom(smooth = false, markSeen = true) {
    const v = s.view; if (!v || v.kind !== "topic") return;
    // A hidden tab never finishes a smooth scroll, so the newest message would stay out of sight.
    v.scroller.scrollTo({ top: v.scroller.scrollHeight, behavior: smooth && !document.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
    v.atBottom = true; if (markSeen) v.jump.hidden = true;
  }

  function applyTopic(view, data) {
    if (data.topic) {
      view.topic = data.topic;
      view.title.textContent = data.topic.subject;
      view.hint.hidden = false;
      view.hint.textContent = String(data.topic.status).toLowerCase() === "resolved" ? t("reopenHint") + " " + t("ctrlEnterHint") : t("ctrlEnterHint");
      clear(view.badgeSlot).append(badge(data.topic.status));
      clear(view.actionSlot);
      const acts = data.topic.actions ?? [];
      const act = acts.includes("resolve") ? "resolve" : acts.includes("reopen") ? "reopen" : null;
      if (act) view.actionSlot.append(h("button", { type: "button", class: "fd-action", "data-testid": act, onclick: () => changeStatus(view, act) }, icon(act === "resolve" ? "check" : "rotate", 16), h("span", { text: t(act) })));
      renderRating(view);
    }
  }

  // The satisfaction question of a closed topic (Chatwoot sends it itself when the inbox has it on). Stars 1 to 5 and an optional comment; the answer can be changed until Chatwoot locks it.
  // The card is only rebuilt when the answer changes, so a comment being typed is not lost when the page refreshes.
  function renderRating(view) {
    const topic = view.topic, rating = topic?.rating, box = view.ratingSlot;
    const shown = rating && (rating.value || !rating.locked) && String(topic.status).toLowerCase() === "resolved";
    const key = shown ? JSON.stringify(rating) : "";
    if (!shown) { box.hidden = true; view.ratingKey = ""; clear(box); return; }
    if (view.ratingKey === key && !box.hidden) return;
    view.ratingKey = key; box.hidden = false; clear(box);
    let chosen = rating.value ?? 0;
    const stars = [];
    const paint = () => stars.forEach((b, i) => { const on = i < chosen; b.setAttribute("aria-pressed", String(i + 1 === chosen)); b.classList.toggle("fd-on", on); b.firstChild.setAttribute("fill", on ? "currentColor" : "none"); });
    for (let n = 1; n <= 5; n += 1) {
      const b = h("button", { type: "button", class: "fd-star", "data-testid": "star-" + n, "aria-label": t("rateStar", { n }), disabled: rating.locked || undefined, onclick: () => { chosen = n; paint(); send.disabled = false; } }, icon("star", 24));
      stars.push(b);
    }
    const comment = h("textarea", { rows: "2", maxlength: "500", "data-testid": "rating-comment", "aria-label": t("rateComment"), placeholder: t("rateComment"), disabled: rating.locked || undefined });
    comment.value = rating.feedback ?? "";
    const msg = h("p", { class: "fd-muted fd-small", role: "status", "data-testid": "rating-status", text: rating.value ? t("rateThanks") + (rating.locked ? "" : " " + t("rateChangeHint")) : "" });
    const send = h("button", { type: "button", class: "fd-btn fd-primary", "data-testid": "rating-send", text: t("rateSend"), disabled: true, onclick: async () => {
      const mine = s.epoch; send.disabled = true; send.textContent = t("rateSending");
      const res = await api.rate(view.id, { rating: chosen, feedback: comment.value.trim() });
      if (mine !== s.epoch || s.view !== view) return;
      if (res.status === 401) return endSession("expired");
      send.textContent = t("rateSend");
      if (res.status === 200 && res.data?.rating) { view.topic = { ...view.topic, rating: res.data.rating }; view.ratingKey = ""; renderRating(view); return; }
      send.disabled = false; msg.className = "fd-error fd-small"; msg.textContent = res.status === 404 ? t("topicNotFound") : errorText(res);
    } });
    send.disabled = true;
    box.append(h("p", { class: "fd-rating-title", text: t("ratePrompt") }), h("div", { class: "fd-stars", role: "group", "aria-label": t("ratePrompt") }, stars), comment, rating.locked ? null : h("div", { class: "fd-actions" }, send), msg);
    paint();
  }

  function renderMessages(view, keepFrom) {
    const el = view.scroller; const before = keepFrom ? { height: el.scrollHeight, top: el.scrollTop } : null;
    clear(view.list);
    if (!view.messages.length) view.list.append(h("li", { class: "fd-muted fd-center", text: t("noMessages") }));
    // Built from the Chatwoot widget (widget/assets/scss/views/_conversation.scss, UserMessageBubble, AgentMessageBubble): bubbles of 20 px radius,
    // a follow-up bubble of the same sender flattens the corner next to the previous one, 2 px inside a group and 16 px between groups,
    // the support person's name above the first bubble of a group and a 24 px avatar beside the last. The time sits inside the bubble (dashboard Base.vue, MessageMeta.vue).
    const day = (m) => (Number.isFinite(m?.at) ? dayLabel(m.at) : null);
    view.messages.forEach((m, i) => {
      const mine = m.direction === "visitor";
      const prev = view.messages[i - 1], next = view.messages[i + 1];
      const newDay = Number.isFinite(m.at) && (!Number.isFinite(prev?.at) || day(prev) !== day(m));
      if (newDay) view.list.append(h("li", { class: "fd-day", text: dayLabel(m.at) }));
      const follows = !!prev && !newDay && (prev.direction === "visitor") === mine;
      const last = !(next && (next.direction === "visitor") === mine && (!Number.isFinite(next.at) || day(next) === day(m)));
      const name = mine ? t("you") : m.author ? t("teamNamed", { name: m.author }) : t("team");
      const time = Number.isFinite(m.at) ? h("time", { class: "fd-bubble-time", datetime: new Date(m.at * 1000).toISOString(), text: clock(m.at) }) : null;
      // Files first, then the text; a message of files only carries the time itself. Older Workers send no attachments field.
      const attached = (Array.isArray(m.attachments) ? m.attachments : []).map((attachment) => attachmentEl({ t, url: api.attachmentUrl(view.id, m.id, attachment.id), attachment }));
      const bubble = m.text || !attached.length ? h("p", { class: "fd-bubble" }, h("span", { class: "fd-bubble-text", text: m.text }), time) : null;
      const filesBubble = attached.length ? h("div", { class: "fd-bubble fd-bubble-files", "data-testid": "attachments" }, attached, bubble ? null : time) : null;
      const column = h("div", { class: "fd-msg-col" },
        mine || follows ? h("span", { class: "fd-sr", text: name + ": " }) : h("span", { class: "fd-sender", text: name }),
        filesBubble, bubble);
      view.list.append(h("li", { class: "fd-msg " + (mine ? "fd-mine" : "fd-theirs") + (follows ? " fd-follow" : " fd-first") + (last ? " fd-last" : ""), "data-testid": "message" },
        mine ? null : h("span", { class: "fd-msg-avatar fd-av-" + avatarIndex(name), "aria-hidden": "true", ...(last ? {} : { style: "visibility:hidden" }), text: initials(m.author || name) }),
        column));
    });
    clear(view.olderSlot);
    if (view.hasMore) view.olderSlot.append(h("button", { type: "button", class: "fd-btn fd-ghost", "data-testid": "load-earlier", onclick: () => loadEarlier(view), text: t("loadEarlier") }));
    if (before) el.scrollTop = before.top + (el.scrollHeight - before.height);
  }

  const merge = (current, more) => [...new Map([...current, ...more].map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id);

  async function loadTopic(view) {
    const mine = s.epoch;
    const res = await api.messages(view.id);
    if (mine !== s.epoch || s.view !== view) return;
    if (res.status === 401) return endSession("expired");
    if (res.status === 404) { view.notice.hidden = false; view.notice.textContent = t("topicNotFound"); view.composer.hidden = true; return; }
    if (res.status !== 200) {
      view.notice.hidden = false; view.notice.textContent = errorText(res) + " "; view.composer.hidden = true;
      view.notice.append(h("button", { type: "button", class: "fd-btn fd-ghost", "data-testid": "retry", text: t("tryAgain"), onclick: () => { view.notice.hidden = true; view.composer.hidden = false; loadTopic(view); } }));
      return;
    }
    view.notice.hidden = true;
    view.messages = res.data.messages ?? []; view.hasMore = Boolean(res.data.hasMore);
    applyTopic(view, res.data); renderMessages(view); toBottom(false);
    view.lastId = view.messages.at(-1)?.id ?? 0;
    loadRecent(); // reading marks the topic as seen on the server
  }

  async function pullTopic(view, mineSent = false) {
    const mine = s.epoch;
    const res = await api.messages(view.id, `?after=${view.lastId ?? 0}`);
    if (mine !== s.epoch || s.view !== view) return;
    if (res.status === 401) return endSession("expired");
    if (res.status !== 200) return;
    applyTopic(view, res.data);
    const fresh = (res.data.messages ?? []).filter((m) => m.id > (view.lastId ?? 0));
    if (!fresh.length) return;
    view.messages = merge(view.messages, fresh); view.lastId = view.messages.at(-1).id;
    const stick = view.atBottom || mineSent || fresh.every((m) => m.direction === "visitor");
    renderMessages(view);
    if (stick && !document.hidden) toBottom(true);
    else if (stick) toBottom(false, false);
    else view.jump.hidden = false;
    if (document.hidden) { view.pendingUnread = true; }
  }

  async function loadEarlier(view) {
    if (view.loadingOlder || !view.messages.length) return;
    view.loadingOlder = true;
    const mine = s.epoch;
    const res = await api.messages(view.id, `?before=${view.messages[0].id}`);
    view.loadingOlder = false;
    if (mine !== s.epoch || s.view !== view) return;
    if (res.status !== 200) { view.notice.hidden = false; view.notice.textContent = t("loadEarlierFailed"); return; }
    view.notice.hidden = true;
    view.messages = merge(view.messages, res.data.messages ?? []); view.hasMore = Boolean(res.data.hasMore);
    renderMessages(view, true);
  }

  async function changeStatus(view, action) {
    const mine = s.epoch;
    const res = await (action === "resolve" ? api.resolve(view.id) : api.reopen(view.id));
    if (mine !== s.epoch || s.view !== view) return;
    if (res.status === 401) return endSession("expired");
    if (res.status === 200) { applyTopic(view, { topic: { ...view.topic, status: res.data.status, actions: res.data.actions } }); refreshLists(); return; }
    view.notice.hidden = false; view.notice.textContent = errorText(res);
  }

  // ---------- connection notice, like the dashboard's NetworkNotification: Offline, Reconnecting…, Reconnected (shown for 2 s) ----------
  const net = h("div", { class: "fd-net", role: "status", "aria-live": "polite", hidden: true, "data-testid": "net-banner" });
  root.append(net);
  let netState = null, netTimer = null;
  function showNet(state) {
    clearTimeout(netTimer); netState = state;
    if (!state) { net.hidden = true; return; }
    clear(net); net.className = "fd-net fd-net-" + state; net.hidden = false;
    net.append(h("span", { class: "fd-net-text", text: t(state === "offline" ? "netOffline" : state === "reconnecting" ? "netReconnecting" : "netReconnected") }));
    if (state === "offline") net.append(h("button", { type: "button", class: "fd-net-btn", "data-testid": "net-refresh", onclick: () => location.reload(), text: t("netRefresh") }));
    if (state === "reconnected") netTimer = setTimeout(() => showNet(null), 2000);
  }
  const liveDown = () => s.signedIn && !s.wsOpen && s.wasLive;
  const settleNet = () => { if (!navigator.onLine) showNet("offline"); else if (liveDown()) showNet("reconnecting"); else if (netState === "offline" || netState === "reconnecting") { showNet("reconnected"); } };
  const onOffline = () => showNet("offline");
  const onOnline = () => { s.attempts = 0; if (s.signedIn && !s.ws) { clearTimeout(s.timers.retry); connect(); } refresh(null); settleNet(); };
  window.addEventListener("offline", onOffline); listeners.push([window, "offline", onOffline]);
  window.addEventListener("online", onOnline); listeners.push([window, "online", onOnline]);
  if (!navigator.onLine) showNet("offline");

  // ---------- live ----------
  function refresh(changedId) {
    if (!s.signedIn) return;
    if (Date.now() - s.lastRun < MIN_GAP_MS) { clearTimeout(s.timers.gap); s.timers.gap = setTimeout(() => refresh(changedId), MIN_GAP_MS); return; }
    s.lastRun = Date.now();
    refreshLists();
    const v = s.view;
    if (v?.kind === "topic" && (changedId === null || changedId === v.id)) pullTopic(v);
  }
  function scheduleSafety() {
    clearTimeout(s.timers.safety);
    if (!s.signedIn || document.hidden) return;
    s.timers.safety = setTimeout(() => { refresh(null); scheduleSafety(); }, s.wsOpen ? SAFETY_MS : FALLBACK_MS);
  }
  function connect() {
    if (s.ws || !s.signedIn) return;
    let ws;
    try { ws = new WebSocket(api.streamUrl()); } catch { return; }
    s.ws = ws;
    ws.onopen = () => {
      s.attempts = 0; s.wsOpen = true; s.wasLive = true; settleNet();
      s.timers.heartbeat = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send("ping"); }, HEARTBEAT_MS);
      scheduleSafety();
    };
    ws.onmessage = (event) => {
      const m = /^changed(?::([0-9]{1,12}))?$/.exec(String(event.data));
      if (m) refresh(m[1] ? Number(m[1]) : null);
    };
    ws.onclose = () => {
      if (s.ws !== ws) return;
      s.ws = null; s.wsOpen = false; clearInterval(s.timers.heartbeat); scheduleSafety(); settleNet();
      // Like the dashboard, keep trying while the person is signed in; the wait grows to a minute and the offline/online events retry at once.
      if (s.signedIn) { s.timers.retry = setTimeout(connect, Math.min(2000 * 2 ** Math.min(s.attempts++, 6), 60_000) * (0.75 + Math.random() * 0.5)); }
    };
  }
  function stopLive() {
    clearTimeout(s.timers.safety); clearTimeout(s.timers.retry); clearTimeout(s.timers.gap); clearInterval(s.timers.heartbeat);
    const ws = s.ws; s.ws = null; s.wsOpen = false;
    try { ws?.close(1000, "done"); } catch { /* already closed */ }
  }
  const onVisibility = () => {
    if (document.hidden) { clearTimeout(s.timers.safety); return; }
    if (s.signedIn) { if (Date.now() - s.lastRun >= SESSION_RESUME_MS) refresh(null); scheduleSafety(); }
    const v = s.view; if (v?.kind === "topic" && v.atBottom) toBottom(false);
  };
  const onPointer = () => {
    // A guest may have signed in elsewhere: one check, at most every 30 s, only when the visitor acts.
    if (s.access === "guest" && Date.now() - s.lastRun >= SESSION_RESUME_MS) { s.lastRun = Date.now(); boot(true); }
  };
  document.addEventListener("visibilitychange", onVisibility); listeners.push([document, "visibilitychange", onVisibility]);
  window.addEventListener("pointerdown", onPointer); listeners.push([window, "pointerdown", onPointer]);
  const onOutside = (e) => { if (s.menuOpen && asideCard && !asideCard.contains(e.target)) setMenu(false); };
  document.addEventListener("pointerdown", onOutside); listeners.push([document, "pointerdown", onOutside]);

  boot();
  return { destroy() { s.epoch += 1; stopLive(); for (const [target, name, fn] of listeners) target.removeEventListener(name, fn); net.remove(); clearTimeout(netTimer); document.title = baseTitle; for (const el of inerted) el.inert = false; theme.destroy(); for (const link of tabIcons) link.remove(); wrap.remove(); } };
}
