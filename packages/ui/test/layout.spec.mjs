import { expect, test } from "@playwright/test";
import { mockApi, msg, row, openAccountMenu } from "./mock.mjs";

// The portal is an application, like the Chatwoot dashboard, not a block inside a web page:
// it fills the window with its own background, the person's block is pinned at the bottom of the left column
// (components-next/sidebar/Sidebar.vue: border-t, px-1 py-1.5, avatar 32 px with name and e-mail),
// the left column is 200 px (sidebar/provider.js DEFAULT_WIDTH) and the list is 340 px (components/ChatList.vue: w-[340px]).
// These tests measure geometry, which colour tests cannot see.
const topics = [row(1, { subject: "Certificate shows the wrong name", unread: true, preview: "Thanks" }), row(2, { subject: "Invoice" })];
const go = async (page, hash = "/#/") => { await mockApi(page, { topics, messages: { 1: [msg(1, "visitor", "Hello"), msg(2, "support", "Hi")] } }); await page.goto(hash); await expect(page.getByTestId("account-card")).toBeVisible(); };
const box = (page, sel) => page.locator(sel).first().boundingBox();

test("the portal fills the window, covers the host page's header and footer, and the page itself does not scroll", async ({ page }) => {
  await go(page);
  const vp = page.viewportSize();
  const app = await box(page, ".fd");
  expect([Math.round(app.x), Math.round(app.y), Math.round(app.width), Math.round(app.height)]).toEqual([0, 0, vp.width, vp.height]);
  for (const [x, y] of [[vp.width / 2, 10], [vp.width / 2, 60], [10, vp.height - 10]]) {
    expect(await page.evaluate(([px, py]) => !!document.elementFromPoint(px, py)?.closest(".fd"), [x, y]), `(${x}, ${y}) belongs to the portal`).toBe(true);
  }
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".fd")).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 || getComputedStyle(document.documentElement).overflow === "hidden")).toBe(true);
});

test("desktop: left column 200 px, list 340 px, conversation takes the rest; the person's block is pinned bottom-left", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop layout");
  await go(page, "/#/topic/1");
  const vp = page.viewportSize();
  const side = await box(page, '[data-testid="sidebar"]'), list = await box(page, '[data-testid="topic-pane"]'), main = await box(page, ".fd-main");
  expect(Math.round(side.width)).toBe(200);
  expect(Math.round(list.width)).toBe(340);
  expect(Math.round(side.x)).toBe(0);
  expect(Math.round(list.x)).toBe(200);
  expect(Math.round(main.x)).toBe(540);
  expect(Math.round(main.width)).toBe(vp.width - 540);
  for (const b of [side, list, main]) expect([Math.round(b.y), Math.round(b.height)]).toEqual([0, vp.height]);
  const me = await box(page, '[data-testid="account-card"]');
  expect(me.x).toBeGreaterThanOrEqual(0);
  expect(me.x + me.width).toBeLessThanOrEqual(200);
  expect(Math.round(me.y + me.height)).toBeGreaterThanOrEqual(vp.height - 8); // at the very bottom of the left column
  await expect(page.getByTestId("account-card")).toContainText("Alex Example");
  await expect(page.getByTestId("account-menu-button")).toBeInViewport({ ratio: 1 });
  const av = await box(page, '[data-testid="account-card"] .fd-avatar, [data-testid="account-card"] .fd-initials');
  expect([Math.round(av.width), Math.round(av.height)]).toEqual([32, 32]);
});

test("desktop: the person's block does not move when the conversation or the list is long", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop layout");
  const long = Array.from({ length: 80 }, (_, i) => msg(i + 1, i % 2 ? "support" : "visitor", `Line ${i + 1}`));
  await mockApi(page, { topics: Array.from({ length: 60 }, (_, i) => row(i + 1)), messages: { 1: long } });
  await page.goto("/#/topic/1");
  await expect(page.getByText("Line 80", { exact: true })).toBeVisible();
  const before = await box(page, '[data-testid="account-card"]');
  await page.getByTestId("thread").evaluate((el) => { el.scrollTop = 0; });
  await page.getByTestId("topic-list").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const after = await box(page, '[data-testid="account-card"]');
  expect(after).toEqual(before);
  await expect(page.getByTestId("account-menu-button")).toBeInViewport({ ratio: 1 });
});

test("phone: the list is a full screen with the person's block pinned at the bottom; a conversation is a full screen of its own", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phone layout");
  await go(page);
  const vp = page.viewportSize();
  const me = await box(page, '[data-testid="account-card"]'), list = await box(page, '[data-testid="topic-pane"]');
  expect(Math.round(me.x)).toBe(0);
  expect(Math.round(me.width)).toBe(vp.width);
  expect(Math.round(me.y + me.height)).toBeGreaterThanOrEqual(vp.height - 2);
  expect(list.width).toBeGreaterThanOrEqual(vp.width - 1);
  await page.getByTestId("topic-row").first().click();
  await expect(page.getByTestId("thread")).toBeVisible();
  const thread = await box(page, '[data-testid="thread"]');
  expect(thread.width).toBeGreaterThanOrEqual(vp.width - 2);
  await expect(page.getByTestId("topic-pane")).toBeHidden();
  const composer = await box(page, '[data-testid="compose-box"]');
  expect(composer.y + composer.height).toBeLessThanOrEqual(vp.height);
});

test("the sign-in and sign-out screens are full-window screens with the portal's own background", async ({ page }) => {
  await mockApi(page, { signedIn: false });
  await page.goto("/");
  await expect(page.getByTestId("sign-in-panel")).toBeVisible();
  const vp = page.viewportSize();
  const app = await box(page, ".fd");
  expect([Math.round(app.width), Math.round(app.height)]).toEqual([vp.width, vp.height]);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".fd")).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  expect(await page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, 40)?.closest(".fd"))).toBe(true);
});

test("a visitor who is not signed in, or has just signed out, still has a way back to the site", async ({ page }) => {
  await mockApi(page, { signedIn: false });
  await page.goto("/?home=%2Fsite");
  await expect(page.getByTestId("sign-in-panel").getByTestId("home-link")).toBeVisible();
  await expect(page.getByTestId("home-link")).toHaveAttribute("href", "/site");
});

test("the host page behind the portal cannot be reached with the keyboard or by a screen reader", async ({ page }) => {
  await go(page);
  expect(await page.evaluate(() => document.getElementById("host-header").inert)).toBe(true);
  expect(await page.evaluate(() => document.getElementById("host-footer").inert)).toBe(true);
  const outside = [];
  for (let i = 0; i < 25; i += 1) {
    await page.keyboard.press("Tab");
    outside.push(await page.evaluate(() => !document.activeElement?.closest(".fd") && document.activeElement !== document.body));
  }
  expect(outside.some(Boolean), "focus left the portal").toBe(false);
});

test("the portal gives the host page back when it is removed", async ({ page }) => {
  await go(page);
  await page.evaluate(() => window.__fd.destroy());
  expect(await page.evaluate(() => document.getElementById("host-header").inert)).toBe(false);
  expect(await page.locator(".fd").count()).toBe(0);
});

// The logo slot in the top left of the sidebar. Without options it is FoyerDesk's own mark and links to the project; an operator's logo is an option.
test("logo: by default the FoyerDesk mark sits in the top left of the sidebar and links to the project", async ({ page }) => {
  await mockApi(page, {});
  await page.goto("/#/");
  const mark = page.getByTestId("brand-mark");
  await expect(mark).toBeVisible();
  const b = await mark.boundingBox();
  expect(b.x).toBeLessThan(40); expect(b.y).toBeLessThan(40);
  expect([Math.round(b.width), Math.round(b.height)]).toEqual([24, 24]);
  const link = page.getByTestId("brand-link");
  await expect(link).toHaveAttribute("href", "https://github.com/foyerdesk/foyerdesk");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(link).toHaveAttribute("aria-label", /FoyerDesk/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Support");
});

test("logo: an operator's logo replaces the mark; an unsafe address is ignored", async ({ page }) => {
  await mockApi(page, {});
  await page.goto("/?logo=%2Flogo.png&logohref=https%3A%2F%2Fexample.com%2F#/");
  await expect(page.getByTestId("brand-mark")).toHaveAttribute("src", "/logo.png");
  await expect(page.getByTestId("brand-link")).toHaveAttribute("href", "https://example.com/");
  for (const bad of ["javascript:alert(1)", "//evil.example/x.png", "http://example.com/x.png", "data:image/svg+xml,<svg/>"]) {
    await page.goto("/?logo=" + encodeURIComponent(bad) + "#/");
    await expect(page.getByTestId("brand-mark"), bad).not.toHaveAttribute("src", /./); // falls back to the built-in mark (inline svg, no src)
  }
});

test("logo: the sign-in screen shows the same mark above the name", async ({ page }) => {
  await mockApi(page, { signedIn: false });
  await page.goto("/");
  await expect(page.getByTestId("sign-in-panel").getByTestId("brand-mark")).toBeVisible();
});
