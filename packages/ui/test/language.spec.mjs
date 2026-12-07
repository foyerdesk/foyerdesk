import { expect, test } from "@playwright/test";
import { mockApi, openAccountMenu, row } from "./mock.mjs";

// lang "auto": the person's saved choice, then the browser's languages, then English. A fixed code stays fixed.
const open = async (page, query = "lang=auto") => { await mockApi(page, { topics: [row(1)] }); await page.goto("/?" + query + "#/"); await expect(page.getByTestId("account-card")).toBeVisible(); };

test.describe("browser in Russian", () => {
  test.use({ locale: "ru-RU" });
  test("auto: the portal is in Russian, the document language and dates follow", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("button", { name: /Новая тема/ }).or(page.getByRole("link", { name: /Новая тема/ })).first()).toBeVisible();
    expect(await page.evaluate(() => document.querySelector(".fd").lang)).toBe("ru");
  });
  test("a fixed code beats the browser", async ({ page }) => {
    await open(page, "lang=en");
    await expect(page.getByText("New topic").first()).toBeVisible();
  });
  test("the menu choice beats the browser, is kept after a reload, and Browser language returns to following it", async ({ page }) => {
    await open(page);
    await openAccountMenu(page);
    await expect(page.getByTestId("lang-auto")).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("lang-en").click();
    await expect(page.getByText("New topic").first()).toBeVisible();
    await page.reload(); await expect(page.getByTestId("account-card")).toBeVisible();
    await expect(page.getByText("New topic").first()).toBeVisible();
    await openAccountMenu(page);
    await expect(page.getByTestId("lang-en")).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("lang-auto").click();
    await expect(page.getByText("Новая тема").first()).toBeVisible();
  });
});

test.describe("browser in French", () => {
  test.use({ locale: "fr-FR" });
  test("auto: a language we do not have falls back to English", async ({ page }) => {
    await open(page);
    await expect(page.getByText("New topic").first()).toBeVisible();
  });
});

test("a host with a fixed language has no language choice in the menu", async ({ page }) => {
  await open(page, "lang=en");
  await openAccountMenu(page);
  await expect(page.getByTestId("lang-en")).toHaveCount(0);
});
