import { test } from "@playwright/test";
import { mockApi, row, openAccountMenu } from "./mock.mjs";
test("shot", async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await mockApi(page, { topics: [row(1, { subject: "Certificate shows the wrong name", unread: true }), row(2, { subject: "Invoice" })] });
  await page.goto("/?brand=Artanovskaya%20Support&home=/site#/");
  await page.waitForTimeout(600);
  await openAccountMenu(page);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `/tmp/portal-menu-${info.project.name}.png` });
});
