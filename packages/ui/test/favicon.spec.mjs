import { expect, test } from "@playwright/test";
import { mockApi, row } from "./mock.mjs";

// Every page that mounts the portal has a tab icon. The page's own is left alone; otherwise the FoyerDesk mark shipped beside the UI is used.
// It is a file on the same site, not a data: address, because the Worker's Content-Security-Policy only allows its own origin.
const open = async (page, query = "") => { await mockApi(page, { topics: [row(1)] }); await page.goto("/?" + query + "#/"); await expect(page.getByTestId("account-card")).toBeVisible(); };
const links = (page) => page.evaluate(() => [...document.head.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((l) => ({ rel: l.rel, type: l.type, sizes: l.sizes?.value ?? "", href: l.href })));

test("favicon: a page without an icon gets the FoyerDesk mark as svg, png and touch icon, and the files really load", async ({ page }) => {
  await open(page);
  const found = await links(page);
  expect(found.map((l) => l.rel + ":" + l.type)).toEqual(["icon:image/svg+xml", "icon:image/png", "apple-touch-icon:"]);
  for (const l of found) {
    const res = await page.request.get(l.href);
    expect(res.status(), l.href).toBe(200);
    expect(res.headers()["content-type"], l.href).toMatch(/svg|png/);
    expect((await res.body()).length, l.href).toBeGreaterThan(100);
  }
  expect(new URL(found[0].href).origin).toBe(new URL(page.url()).origin); // same origin, so a strict Content-Security-Policy allows it
});

test("favicon: a page that already has an icon keeps it and nothing is added", async ({ page }) => {
  await open(page, "ownicon=1");
  expect((await links(page)).map((l) => new URL(l.href).pathname)).toEqual(["/own.ico"]);
});

test("favicon: the site's own icon (iconUrl) is used; an unsafe address is ignored; removing the portal removes what it added", async ({ page }) => {
  await open(page, "icon=" + encodeURIComponent("/brand.png"));
  expect((await links(page)).map((l) => new URL(l.href).pathname)).toEqual(["/brand.png"]);
  await page.evaluate(() => window.__fd.destroy());
  expect(await links(page)).toEqual([]);
  await open(page, "icon=" + encodeURIComponent("javascript:alert(1)"));
  expect((await links(page)).map((l) => new URL(l.href).pathname)).toEqual(["/src/favicon.svg", "/src/favicon-32.png", "/src/apple-touch-icon.png"]);
});
