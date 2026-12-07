import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mockApi } from "./mock.mjs";

// Parity with the Chatwoot dashboard: the design values come from Chatwoot's own files (test/chatwoot-tokens.json, written by
// scripts/chatwoot-tokens.mjs from a checkout of the version named in "source"). Every colour variable of the screens is either
// traced to one of those values or listed below as a deliberate deviation with its reason. A new variable that is neither fails the test,
// so nothing can enter the interface without a Chatwoot source or a written reason. No pixel comparison: Chatwoot has no customer screen to compare with.
const tokens = JSON.parse(readFileSync(new URL("./chatwoot-tokens.json", import.meta.url), "utf8"));

// our variable -> Chatwoot value (same name in both themes unless two are given: [light, dark])
const traced = {
  "--fd-text": "slate-12", "--fd-surface": "surface-1", "--fd-muted": "slate-11", "--fd-bg": "background-color", "--fd-white": "solid-1",
  "--fd-line": "slate-3", "--fd-hover": "slate-3", "--fd-border": "border-strong", "--fd-strong": "border-strong",
  "--fd-button": "button-color", "--fd-blue": "blue-9", "--fd-blue-dark": "blue-11", "--fd-tab": "slate-11", "--fd-tab-active": "blue-11",
  "--fd-agent-bg": ["background-color", "solid-3"], "--fd-agent-border": ["slate-5", "slate-11"], "--fd-alpha-1": "alpha-1",
};
// Deliberate deviations: the value differs from Chatwoot or there is no Chatwoot counterpart.
const deviations = {
  "--fd-btn": "own bubble, primary button and avatar: Chatwoot's brand blue with white text measures 3.9:1, WCAG AA needs 4.5:1",
  "--fd-btn-hover": "hover state of --fd-btn",
  "--fd-button-hover": "hover of the status action: Chatwoot lays alpha-2 over the button, the portal uses a flat fill with the same effect",
  "--fd-button-line": "outline of the status action: Chatwoot draws it almost invisible (border-container) and relies on its shadow; here it is a visible grey so the action reads as a button",
  "--fd-btn-text": "text on --fd-btn: white by default, chosen for contrast when the site owner sets an accent",
  "--fd-unread-bg": "unread dot: Chatwoot's teal-9 measures 2.9:1 against the selected row, a graphic needs 3:1",
  "--fd-chip-text": "the sign-in chip (\"via Google\") has no Chatwoot counterpart",
  "--fd-green": "the signed-in dot has no Chatwoot counterpart",
  "--fd-err": "error text: Chatwoot shows errors in toasts, the portal in the page",
  "--fd-err-bg": "see --fd-err", "--fd-err-border": "see --fd-err",
  "--fd-b-open": "status badge: the classic Chatwoot card has no status badge (the portal needs one)", "--fd-b-open-bg": "see --fd-b-open",
  "--fd-b-res": "see --fd-b-open", "--fd-b-res-bg": "see --fd-b-open", "--fd-b-pen": "see --fd-b-open", "--fd-b-pen-bg": "see --fd-b-open",
};
const notColours = new Set(["--fd-radius", "--fd-shadow", "--fd-chrome", "--fd-top"]);

const rgb = (page, css) => page.evaluate((value) => { const probe = document.createElement("i"); probe.style.color = value; document.body.append(probe); const out = getComputedStyle(probe).color; probe.remove(); return out; }, css);

for (const theme of ["light", "dark"]) {
  test(`Chatwoot parity (${theme}): every traced variable equals its Chatwoot value`, async ({ page }) => {
    await mockApi(page, { signedIn: false });
    await page.goto("/");
    if (theme === "dark") await page.evaluate(() => document.documentElement.classList.add("dark"));
    const vars = await page.evaluate(() => { const el = document.querySelector(".fd"), s = getComputedStyle(el); return Object.fromEntries([...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).flatMap((r) => (r.style ? [...r.style] : [])).filter((n) => n.startsWith("--fd-")).map((n) => [n, s.getPropertyValue(n).trim()])); });
    for (const [name, key] of Object.entries(traced)) {
      const token = Array.isArray(key) ? key[theme === "light" ? 0 : 1] : key;
      let want = tokens[theme][token];
      if (name === "--fd-agent-border" && theme === "dark") want = want.replace("rgb(", "rgba(").replace(")", ", 0.5)"); // Chatwoot: border-n-slate-11/50
      expect(await rgb(page, vars[name]), `${name} (${theme}) should be Chatwoot ${token}`).toBe(await rgb(page, want));
    }
  });

  test(`Chatwoot parity (${theme}): the six avatar colour pairs are Chatwoot's`, async ({ page }) => {
    await mockApi(page, { signedIn: false });
    await page.goto("/");
    if (theme === "dark") await page.evaluate(() => document.documentElement.classList.add("dark"));
    const seen = await page.evaluate(() => [0, 1, 2, 3, 4, 5].map((i) => { const el = document.createElement("span"); el.className = "fd-row-avatar fd-av-" + i; document.querySelector(".fd").append(el); const s = getComputedStyle(el); const out = [s.backgroundColor, s.color]; el.remove(); return out; }));
    const want = await Promise.all(tokens.avatar[theme].map(async ([bg, fg]) => [await rgb(page, bg), await rgb(page, fg)]));
    expect(seen).toEqual(want);
  });
}

test("Chatwoot parity: every colour variable is traced or has a written reason", async ({ request }) => {
  const css = await (await request.get("/src/foyerdesk.css")).text();
  const all = [...new Set([...css.matchAll(/(--fd-[a-z0-9-]+)\s*:/g)].map((m) => m[1]))].filter((n) => !notColours.has(n));
  const missing = all.filter((n) => !(n in traced) && !(n in deviations));
  expect(missing, "add each of these to `traced` (with the Chatwoot file value) or to `deviations` (with the reason)").toEqual([]);
  const stale = [...Object.keys(traced), ...Object.keys(deviations)].filter((n) => !all.includes(n));
  expect(stale, "listed here but no longer in the stylesheet").toEqual([]);
});

test("Chatwoot parity: the token file names its source and Chatwoot version", async () => {
  expect(tokens.source).toMatch(/^Chatwoot v\d+\.\d+\.\d+ \(MIT/);
  expect(tokens.files.length).toBeGreaterThan(0);
});
