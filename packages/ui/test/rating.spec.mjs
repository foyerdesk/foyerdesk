import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mockApi, msg, row } from "./mock.mjs";

// The satisfaction question of a closed topic (Chatwoot sends it; the Worker reads and answers it). Stars 1 to 5, an optional comment, changeable until locked.
const open = async (page, { rating, status = "Resolved", lang = "en" } = {}) => {
  const st = await mockApi(page, { topics: [row(1, { status, tab: status === "Resolved" ? "resolved" : "open" })], messages: { 1: [msg(1, "visitor", "Hello"), msg(2, "support", "Done")] } });
  if (rating) st.topics[0].rating = rating;
  await page.goto(`/?lang=${lang}#/topic/1`);
  await expect(page.getByTestId("topic-title")).toBeVisible();
  return st;
};

test("a closed topic with a survey shows the stars; picking one enables Send and the answer goes to the Worker", async ({ page }) => {
  const st = await open(page, { rating: { value: null, feedback: "", locked: false } });
  await expect(page.getByTestId("rating")).toBeVisible();
  await expect(page.getByTestId("rating-send")).toBeDisabled();
  await page.getByTestId("star-4").click();
  await expect(page.getByTestId("star-4")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("star-3")).toHaveClass(/fd-on/);
  await expect(page.getByTestId("star-5")).not.toHaveClass(/fd-on/);
  await page.getByTestId("rating-comment").fill("Quick and kind");
  await page.getByTestId("rating-send").click();
  await expect(page.getByTestId("rating-status")).toHaveText(/Thank you for your rating/);
  expect(st.posts.at(-1)).toEqual({ path: "/topics/1/rating", body: { rating: 4, feedback: "Quick and kind" } });
  await expect(page.getByTestId("star-4")).toHaveAttribute("aria-pressed", "true");
});

test("an earlier answer is shown and can be changed", async ({ page }) => {
  const st = await open(page, { rating: { value: 2, feedback: "Slow", locked: false } });
  await expect(page.getByTestId("star-2")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("rating-comment")).toHaveValue("Slow");
  await page.getByTestId("star-5").click();
  await page.getByTestId("rating-send").click();
  await expect(page.getByTestId("star-5")).toHaveAttribute("aria-pressed", "true");
  expect(st.posts.at(-1).body.rating).toBe(5);
});

test("a locked answer is read only; a locked survey nobody answered is not shown", async ({ page }) => {
  await open(page, { rating: { value: 3, feedback: "", locked: true } });
  await expect(page.getByTestId("star-3")).toBeDisabled();
  await expect(page.getByTestId("rating-send")).toHaveCount(0);
});
test("a locked survey with no answer shows nothing", async ({ page }) => {
  await open(page, { rating: { value: null, feedback: "", locked: true } });
  await expect(page.getByTestId("rating")).toBeHidden();
});

test("no survey, or a topic that is not closed, shows nothing", async ({ page }) => {
  await open(page, {});
  await expect(page.getByTestId("rating")).toBeHidden();
});
test("an open topic never shows the card, even if the server sent one", async ({ page }) => {
  await open(page, { status: "Open", rating: { value: 5, feedback: "", locked: false } });
  await expect(page.getByTestId("rating")).toBeHidden();
});

test("a refused answer is explained and Send is available again", async ({ page }) => {
  const st = await open(page, { rating: { value: null, feedback: "", locked: false } });
  st.ratingFault = "rating_locked";
  await page.getByTestId("star-1").click();
  await page.getByTestId("rating-send").click();
  await expect(page.getByTestId("rating-status")).toHaveText(/can no longer be changed/);
  await expect(page.getByTestId("rating-send")).toBeEnabled();
});

test.describe("Russian", () => {
  test("the question and the stars are in Russian", async ({ page }) => {
    await open(page, { rating: { value: null, feedback: "", locked: false }, lang: "ru" });
    await expect(page.getByTestId("rating")).toContainText("Как прошло обращение?");
    await expect(page.getByTestId("star-5")).toHaveAttribute("aria-label", "Звёзд: 5 из 5");
  });
});

test("the card has no accessibility violations in light and dark", async ({ page }) => {
  await open(page, { rating: { value: 4, feedback: "", locked: false } });
  for (const mode of ["light", "dark"]) {
    await page.evaluate((m) => document.documentElement.classList.toggle("dark", m === "dark"), mode);
    const result = await new AxeBuilder({ page }).include("[data-testid=rating]").analyze();
    expect(result.violations, mode).toEqual([]);
  }
});
