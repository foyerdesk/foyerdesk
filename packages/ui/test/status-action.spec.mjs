import { expect, test } from "@playwright/test";
import { LIMITS, mockApi, msg, row } from "./mock.mjs";

// "Mark as resolved" must read as a button in both themes (it looked like a plain label): size sm of the dashboard's Button, a fill that differs from the page, an outline, a shadow, an icon.
for (const scheme of ["light", "dark"]) {
  test(`the status action is a recognisable button (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await mockApi(page, { topics: [row(1)], messages: { 1: [msg(1, "visitor", "Hello")] } });
    await page.goto("/#/topic/1");
    const button = page.getByTestId("resolve");
    await expect(button).toBeVisible();
    await expect(button.locator("svg")).toHaveCount(1);
    const look = await button.evaluate((el) => {
      const own = getComputedStyle(el), around = getComputedStyle(el.closest(".fd-topic-head"));
      return { height: el.getBoundingClientRect().height, border: own.borderTopWidth, shadow: own.boxShadow, fill: own.backgroundColor, behind: getComputedStyle(el.closest(".fd")).backgroundColor, parentFill: around.backgroundColor, font: own.fontSize };
    });
    expect(look.height).toBe(32);
    expect(look.font).toBe("14px");
    expect(look.border).toBe("1px");
    expect(look.shadow).not.toBe("none");
    expect(look.fill).not.toBe(look.behind); // the button is not the colour of the page behind it
  });
}

test("closing swaps the action for Reopen with its own icon", async ({ page }) => {
  await mockApi(page, { topics: [row(1)], messages: { 1: [msg(1, "visitor", "Hello")] } });
  await page.goto("/#/topic/1");
  await page.getByTestId("resolve").click();
  await expect(page.getByTestId("reopen")).toBeVisible();
  await expect(page.getByTestId("reopen").locator("svg")).toHaveCount(1);
});

test("what may be attached is said before anything is picked: count, size and types", async ({ page }) => {
  await mockApi(page, { topics: [row(1)], messages: { 1: [msg(1, "visitor", "Hello")] }, attachments: LIMITS });
  await page.goto("/#/topic/1");
  const rules = page.getByTestId("file-rules");
  await expect(rules).toBeVisible();
  await expect(rules).toContainText("5 files");
  await expect(rules).toContainText("10 MB");
  for (const kind of ["PDF", "PNG", "JPG", "DOCX", "XLSX"]) await expect(rules).toContainText(kind);
  await expect(page.getByTestId("attach")).toHaveAttribute("title", /10 MB/);
  await page.goto("/#/new");
  await expect(page.getByTestId("file-rules")).toBeVisible();
});
test("in Russian the rule is in Russian", async ({ page }) => {
  await mockApi(page, { topics: [row(1)], messages: { 1: [msg(1, "visitor", "Hello")] }, attachments: LIMITS });
  await page.goto("/?lang=ru#/topic/1");
  await expect(page.getByTestId("file-rules")).toContainText("До 5 файлов");
});
