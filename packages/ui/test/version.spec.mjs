import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { mockApi, openAccountMenu, row } from "./mock.mjs";
import { VERSION } from "../src/version.js";

const root = JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8")).version;

test("the version in the screens equals the package version and the newest CHANGELOG release", () => {
  expect(VERSION).toBe(root);
  expect(readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8")).toContain("## " + VERSION);
});
test("signed out: the version is on the sign-in card", async ({ page }) => {
  await mockApi(page, { signedIn: false });
  await page.goto("/");
  await expect(page.getByTestId("version")).toHaveText("FoyerDesk " + VERSION);
});
test("signed in: the version is at the foot of the account menu", async ({ page }) => {
  await mockApi(page, { topics: [row(1)] });
  await page.goto("/#/");
  await openAccountMenu(page);
  await expect(page.getByTestId("version")).toHaveText("FoyerDesk " + VERSION);
});
