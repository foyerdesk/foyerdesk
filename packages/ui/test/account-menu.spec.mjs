import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mockApi, openAccountMenu, row } from "./mock.mjs";

// The person's block is the Chatwoot sidebar profile: one button, a menu above it (Appearance, Sign out), a real ARIA menu.
const open = async (page, query = "") => { await mockApi(page, { topics: [row(1)] }); await page.goto("/?" + query + "#/"); await expect(page.getByTestId("account-menu-button")).toBeVisible(); };
const btn = (page) => page.getByTestId("account-menu-button");

test("menu: closed at first, opens on a click, names its trigger and shows Appearance and Sign out", async ({ page }) => {
  await open(page, "home=/site");
  await expect(btn(page)).toHaveAttribute("aria-haspopup", "menu"); await expect(btn(page)).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("account-menu")).toBeHidden();
  await expect(btn(page)).toContainText("Alex Example"); await expect(btn(page)).not.toContainText("Sign out");
  await btn(page).click();
  await expect(btn(page)).toHaveAttribute("aria-expanded", "true");
  const menu = page.getByRole("menu", { name: "Account menu" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitemradio")).toHaveText(["Light", "Dark", "System"]);
  await expect(menu.getByRole("menuitem")).toHaveText(["Back to site", "Sign out"]);
  await expect(page.getByTestId("account-provider")).toHaveText("via Google");
  await btn(page).click();
  await expect(menu).toBeHidden();
});

test("menu: Escape closes it and returns to the button; a click outside closes it", async ({ page }) => {
  await open(page);
  await btn(page).click(); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Escape");
  await expect(page.getByTestId("account-menu")).toBeHidden(); await expect(btn(page)).toBeFocused();
  await btn(page).click(); await expect(page.getByTestId("account-menu")).toBeVisible();
  await page.mouse.click(700, 400);
  await expect(page.getByTestId("account-menu")).toBeHidden();
});

test("menu: arrow keys, Home and End move between items, ArrowUp on the button opens at the last item, Tab closes", async ({ page }) => {
  await open(page);
  await btn(page).focus(); await page.keyboard.press("ArrowDown");
  await expect(page.getByTestId("theme-light")).toBeFocused();
  await page.keyboard.press("ArrowDown"); await expect(page.getByTestId("theme-dark")).toBeFocused();
  await page.keyboard.press("End"); await expect(page.getByTestId("sign-out")).toBeFocused();
  await page.keyboard.press("ArrowDown"); await expect(page.getByTestId("theme-light")).toBeFocused(); // wraps
  await page.keyboard.press("Home"); await expect(page.getByTestId("theme-light")).toBeFocused();
  await page.keyboard.press("Escape");
  await btn(page).focus(); await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("sign-out")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("account-menu")).toBeHidden();
});

test("menu: it opens above the button, fully inside the window, on a desktop and on a phone", async ({ page }) => {
  await open(page);
  await btn(page).click();
  const m = await page.getByTestId("account-menu").boundingBox(), b = await btn(page).boundingBox(), vp = page.viewportSize();
  expect(m.y + m.height).toBeLessThanOrEqual(b.y + 1); expect(m.y).toBeGreaterThanOrEqual(0);
  expect(m.x).toBeGreaterThanOrEqual(0); expect(m.x + m.width).toBeLessThanOrEqual(vp.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await expect(page.getByTestId("sign-out")).toBeInViewport({ ratio: 1 });
  const top = await page.evaluate(() => { const r = document.querySelector('[data-testid="sign-out"]').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('[data-testid="sign-out"]') !== null; });
  expect(top, "the menu is covered by another part of the page").toBe(true);
});

for (const scheme of ["light", "dark"]) {
  test(`menu: no accessibility violations with the menu open (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await open(page, "home=/site");
    await btn(page).click(); await expect(page.getByTestId("account-menu")).toBeVisible();
    const res = await new AxeBuilder({ page }).include(".fd").analyze();
    expect(res.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).join(" | "))).toEqual([]);
  });
}
