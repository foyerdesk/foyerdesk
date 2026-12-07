import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mockApi, msg, row } from "./mock.mjs";

// The site owner's side: one `accent` colour (like Chatwoot's inbox "widget colour"), whatever it is, text on it stays readable.
// The customer never sees an option, only the result.
const lum = (css) => { const m = css.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const colours = (page) => page.evaluate(() => { const g = (sel, prop, pseudo) => getComputedStyle(document.querySelector(sel), pseudo)[prop]; return { btn: g(".fd-primary", "backgroundColor"), btnText: g(".fd-primary", "color"), link: g(".fd-tab.fd-active", "color"), underline: g(".fd-tab.fd-active", "backgroundColor", "::after"), surface: g(".fd", "backgroundColor") }; });
const start = async (page, query = "") => { await page.emulateMedia({ reducedMotion: "reduce" }); /* no colour transitions while the theme is switched */ await mockApi(page, { topics: [row(1, { unread: true }), row(2, { status: "Pending" })], messages: { 1: [msg(1, "visitor", "Hi"), msg(2, "support", "Hello")] } }); await page.goto("/?" + query + "#/"); await expect(page.getByTestId("topic-row").first()).toBeVisible(); };

test("branding: without an accent the Chatwoot colours are used", async ({ page }) => {
  await start(page);
  const c = await colours(page);
  expect(c.btn).toBe("rgb(29, 111, 214)");
  expect(c.link).toBe("rgb(8, 109, 224)");
});

for (const accent of ["#e11d48", "#16a34a", "#ffe500", "#111827", "#fde68a"]) {
  for (const theme of ["light", "dark"]) {
    test(`branding: accent ${accent} keeps text readable (${theme})`, async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) < 1024, "the tabs are in the side column of a desktop");
      await start(page, "accent=" + encodeURIComponent(accent));
      if (theme === "dark") await page.evaluate(() => document.documentElement.classList.add("dark"));
      const c = await colours(page);
      expect(ratio(c.btn, c.btnText), "text on the button").toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.link, c.surface), "link and active tab on the page").toBeGreaterThanOrEqual(4.5);
      expect(ratio(c.underline, c.surface), "underline against the page").toBeGreaterThanOrEqual(3);
      const result = await new AxeBuilder({ page }).include(".fd").analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }
}

test("branding: the accent really changes the interface", async ({ page }) => {
  await start(page, "accent=%23e11d48");
  const c = await colours(page);
  const [r, g, b] = c.btn.match(/\d+/g).map(Number);
  expect(r).toBeGreaterThan(g + 60); // a red button, not the default blue
});

test("branding: a value that is not a plain hex colour is ignored and never reaches the page's CSS", async ({ page }) => {
  for (const bad of ["red", "#12", "#12345g", "#e11d48;background:url(//evil.example/x)", "url(//evil.example/x)", ""]) {
    await start(page, "accent=" + encodeURIComponent(bad));
    expect((await colours(page)).btn, bad).toBe("rgb(29, 111, 214)");
    expect(await page.evaluate(() => document.querySelector(".fd").getAttribute("style") ?? ""), bad).not.toContain("evil");
  }
});

test("branding: brand names the screen heading and nothing else changes for the customer", async ({ page }) => {
  await start(page, "brand=Acme%20support");
  await expect(page.locator(".fd-brand")).toHaveText("Acme support");
});

// A site owner chooses the name, so it can be long: "Artanovskaya Support" does not fit next to the mark in the 200 px left column.
// It has to break at the spaces and stay readable, never be cut with an ellipsis, never push the column or the page wider.
const NAMES = ["Artanovskaya Support", "Artanovskaya Talent Foundry Creator and Career Support", "Supercalifragilisticexpialidocious-Customer-Support-Portal"];
const fitsInside = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s); const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
  const side = el.closest(".fd-side-top, .fd-auth-card")?.getBoundingClientRect();
  return { clipped: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1, ellipsis: cs.textOverflow === "ellipsis" || cs.whiteSpace === "nowrap",
    inside: !side || (r.left >= side.left - 1 && r.right <= side.right + 1), pageScroll: document.documentElement.scrollWidth > innerWidth + 1, lines: Math.round(r.height / parseFloat(cs.lineHeight)) };
}, sel);

for (const name of NAMES) {
  test(`branding: a long brand name wraps in the left column and is shown in full (${name.slice(0, 24)}…)`, async ({ page }) => {
    await start(page, "brand=" + encodeURIComponent(name));
    const brand = page.locator(".fd-side-top .fd-brand, .fd-brandrow-side .fd-brand").first();
    await expect(brand).toBeVisible(); await expect(brand).toHaveText(name);
    const f = await fitsInside(page, ".fd-brandrow-side .fd-brand, .fd-side-top .fd-brand");
    expect(f.clipped, "text is cut off").toBe(false); expect(f.ellipsis, "still styled to be cut with an ellipsis").toBe(false);
    expect(f.inside, "text sticks out of the column").toBe(true); expect(f.pageScroll, "the page scrolls sideways").toBe(false);
    await expect(page.getByTestId("side-new-topic").or(page.getByTestId("new-topic")).first()).toBeVisible();
  });

  test(`branding: a long brand name wraps on the sign-in card (${name.slice(0, 24)}…)`, async ({ page }) => {
    await mockApi(page, { signedIn: false });
    await page.goto("/?brand=" + encodeURIComponent(name));
    const brand = page.getByTestId("sign-in-panel").locator(".fd-brand");
    await expect(brand).toHaveText(name);
    const f = await fitsInside(page, '[data-testid="sign-in-panel"] .fd-brand');
    expect(f.clipped, "text is cut off").toBe(false); expect(f.ellipsis).toBe(false); expect(f.inside).toBe(true); expect(f.pageScroll).toBe(false);
    await expect(page.getByTestId("sign-in-panel").getByRole("link").or(page.getByTestId("sign-in-panel").getByRole("button")).first()).toBeVisible();
  });
}
