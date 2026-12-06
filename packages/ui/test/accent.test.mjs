import assert from "node:assert/strict";
import test from "node:test";
import { accentVars, contrast, parseAccent } from "../src/accent.js";

const L = [[255, 255, 255], [247, 247, 247], [240, 240, 243]], D = [[23, 23, 26], [28, 29, 32], [33, 34, 37]];
const rgb = (h) => parseAccent(h);
const worst = (c, s) => Math.min(...s.map((x) => contrast(c, x)));

test("only a plain six-digit hex colour is accepted", () => {
  for (const bad of ["red", "#12", "#12345", "#1234567", "#12345g", "e11d48", "#e11d48;x", "url(x)", "", null, undefined, 12, {}]) assert.equal(accentVars(bad), null, String(bad));
  assert.ok(accentVars("#E11D48") && accentVars("#e11d48"));
});

test("for 3000 random accents: text on the button 4.5:1, links and the active tab 4.5:1, underline and focus ring 3:1, in both themes", () => {
  let seed = 12345; const next = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const colours = [...Array.from({ length: 3000 }, () => "#" + [0, 0, 0].map(() => Math.floor(next() * 256).toString(16).padStart(2, "0")).join("")), "#000000", "#ffffff", "#ffe500", "#111827", "#fde68a", "#808080", "#767676", "#0000ff", "#00ff00"];
  for (const colour of colours) {
    const v = accentVars(colour);
    for (const [k, surfaces] of [["l", L], ["d", D]]) {
      assert.ok(contrast(rgb(v[`--fd-a-btn-${k}`]), rgb(v[`--fd-a-on-${k}`])) >= 4.5, `${colour} button text ${k}`);
      assert.ok(worst(rgb(v[`--fd-a-text-${k}`]), surfaces) >= 4.5, `${colour} link ${k}`);
      assert.ok(worst(rgb(v[`--fd-a-blue-${k}`]), surfaces) >= 3, `${colour} graphic ${k}`);
    }
  }
});

test("a pleasant colour stays recognisable: a red accent gives a red button in the light theme", () => {
  const [r, g, b] = rgb(accentVars("#e11d48")["--fd-a-btn-l"]);
  assert.ok(r > g + 60 && r > b + 40);
});

test("a very light accent gets dark text on the accent, not a washed-out button", () => {
  const v = accentVars("#ffe500");
  assert.equal(v["--fd-a-on-l"], "#1c2024");
  const [r, g] = rgb(v["--fd-a-btn-l"]);
  assert.ok(r > 200 && g > 180);
});

test("a near-black accent is lifted in the dark theme so the button stands out from the page", () => {
  const v = accentVars("#111827");
  assert.ok(worst(rgb(v["--fd-a-btn-d"]), D) >= 3);
  assert.ok(contrast(rgb(v["--fd-a-btn-d"]), rgb(v["--fd-a-on-d"])) >= 4.5);
});
