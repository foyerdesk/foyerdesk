import { expect, test } from "@playwright/test";
import { mockApi, row } from "./mock.mjs";

// The dashboard shows Offline, Reconnecting… and Reconnected (components/NetworkNotification.vue). The portal does the same and keeps trying to reconnect.
const open = async (page) => { const st = await mockApi(page, { topics: [row(1)] }); await page.goto("/#/"); await expect(page.getByTestId("account-card")).toBeVisible(); await expect.poll(() => st.sockets.length).toBeGreaterThan(0); return st; };

test("no notice while the connection is fine", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("net-banner")).toBeHidden();
});

test("going offline shows Offline with Refresh, coming back shows Reconnected and then it disappears", async ({ page, context }) => {
  await open(page);
  await context.setOffline(true);
  await expect(page.getByTestId("net-banner")).toHaveText(/Offline/);
  await expect(page.getByTestId("net-refresh")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByTestId("net-banner")).toHaveText(/Reconnected/);
  await expect(page.getByTestId("net-banner")).toBeHidden({ timeout: 6000 });
});

test("a closed live connection shows Reconnecting… and the portal connects again by itself", async ({ page }) => {
  const st = await open(page);
  st.sockets[0].close();
  await expect(page.getByTestId("net-banner")).toHaveText(/Reconnecting/);
  await expect.poll(() => st.sockets.length, { timeout: 15000 }).toBeGreaterThan(1);
  await expect(page.getByTestId("net-banner")).toHaveText(/Reconnected/);
  await expect(page.getByTestId("net-banner")).toBeHidden({ timeout: 6000 });
});

test("the connection is retried more than six times (it used to give up)", async ({ page }) => {
  await page.clock.install();
  const st = await open(page);
  for (let i = 0; i < 9; i++) { const n = st.sockets.length; st.sockets.at(-1).close(); await page.clock.runFor(70_000); await expect.poll(() => st.sockets.length).toBeGreaterThan(n); }
  expect(st.sockets.length).toBeGreaterThan(8);
});

test("in Russian the notice is in Russian", async ({ page, context }) => {
  await mockApi(page, { topics: [row(1)] }); await page.goto("/?lang=ru#/"); await expect(page.getByTestId("account-card")).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByTestId("net-banner")).toHaveText(/Нет сети/);
});
