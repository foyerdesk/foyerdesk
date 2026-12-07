import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { mockApi, row } from "./mock.mjs";
import { VERSION } from "../src/version.js";

const root = JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8")).version;

test("the three packages carry the same version", () => {
  for (const f of ["../../ui/package.json", "../../worker/package.json"]) expect(JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8")).version).toBe(root);
});
test("the version in the screens equals the package version and the newest CHANGELOG release", () => {
  expect(VERSION).toBe(root);
  expect(readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8")).toContain("## " + VERSION);
});
test("signed out: the version is on the sign-in card", async ({ page }) => {
  await mockApi(page, { signedIn: false });
  await page.goto("/");
  await expect(page.getByTestId("version")).toHaveText("FoyerDesk " + VERSION);
  await expect(page.getByTestId("version")).toHaveAttribute("href", "https://github.com/foyerdesk/foyerdesk");
});
test("signed in: the version is under the name at the top left of the sidebar", async ({ page }) => {
  await mockApi(page, { topics: [row(1)] });
  await page.goto("/#/");
  const version = page.locator(".fd-side-top").getByTestId("version");
  await expect(version).toHaveText("FoyerDesk " + VERSION);
  await expect(version).toHaveAttribute("href", "https://github.com/foyerdesk/foyerdesk");
  await expect(version).toHaveAttribute("rel", "noopener");
  const [name, small] = await Promise.all([page.locator(".fd-side-top .fd-brand").boundingBox(), version.boundingBox()]);
  expect(small.y).toBeGreaterThanOrEqual(name.y + name.height - 2); // under the name
  expect(Math.abs(small.x - name.x)).toBeLessThan(3);                 // aligned with it
});
