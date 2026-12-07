import { expect, test } from "@playwright/test";
import { mockApi, openAccountMenu, row } from "./mock.mjs";

// The dashboard follows the operating system and lets the person choose Light, Dark or System (dashboard/helper/themeHelper.js, command-bar appearance commands).
// The portal does the same: "auto" by default, the choice is remembered, and a site that manages the "dark" class itself can opt out with theme "host".
const open = async (page, query = "") => { await mockApi(page, { topics: [row(1)] }); await page.goto("/?" + query + "#/"); await expect(page.getByTestId("account-card")).toBeVisible(); };
const isDark = (page) => page.evaluate(() => document.body.classList.contains("dark"));
const bg = (page) => page.evaluate(() => { const m = getComputedStyle(document.querySelector(".fd-sidebar")).backgroundColor.match(/[\d.]+/g).map(Number); return (m[0] + m[1] + m[2]) / 3; });

test("theme: with a light system the portal is light, with a dark system it is dark, with no setting made by the person", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page);
  expect(await isDark(page)).toBe(false); expect(await bg(page)).toBeGreaterThan(200);
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);
  // The second open is a same-address navigation, so the page is not reloaded: the portal learns of the change through the system's colour-scheme event, which arrives a moment later (it was read at once, and failed now and then on a slow CI machine).
  await expect.poll(() => isDark(page)).toBe(true); await expect.poll(() => bg(page)).toBeLessThan(60);
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("color-scheme"))).toBe("dark");
});

test("theme: the portal follows the system while it is open, without a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page);
  expect(await isDark(page)).toBe(false);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => isDark(page)).toBe(true);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => isDark(page)).toBe(false);
});

test("theme: the person's choice in the menu beats the system, is kept after a reload, and System returns to following it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);
  await openAccountMenu(page);
  await expect(page.getByTestId("theme-auto")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("theme-light").click();
  expect(await isDark(page)).toBe(false);
  await expect(page.getByTestId("account-menu")).toBeHidden(); // choosing closes the menu, as in the dashboard
  await page.reload(); await expect(page.getByTestId("account-card")).toBeVisible();
  expect(await isDark(page)).toBe(false); // remembered
  await openAccountMenu(page);
  await expect(page.getByTestId("theme-light")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("theme-auto").click();
  expect(await isDark(page)).toBe(true); // the system is dark again
  await openAccountMenu(page);
  await page.getByTestId("theme-dark").click();
  await page.emulateMedia({ colorScheme: "light" });
  expect(await isDark(page)).toBe(true); // an explicit Dark ignores the system
});

test("theme: a host that manages the dark class itself (theme host) is not touched and the menu has no Appearance choice", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "theme=host");
  expect(await isDark(page)).toBe(false);
  await openAccountMenu(page);
  await expect(page.getByTestId("theme-light")).toHaveCount(0);
  await expect(page.getByTestId("sign-out")).toBeVisible();
});

test("theme: the option sets the starting scheme, and removing the portal restores the page", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "theme=dark");
  expect(await isDark(page)).toBe(true);
  await page.evaluate(() => window.__fd.destroy());
  expect(await isDark(page)).toBe(false);
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("color-scheme"))).toBe("");
});

test("theme: the sign-in screen is dark too when the system is dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await mockApi(page, { signedIn: false });
  await page.goto("/");
  await expect(page.getByTestId("sign-in-panel")).toBeVisible();
  const m = await page.evaluate(() => getComputedStyle(document.querySelector(".fd-auth-card")).backgroundColor.match(/[\d.]+/g).map(Number));
  expect((m[0] + m[1] + m[2]) / 3).toBeLessThan(60);
});
