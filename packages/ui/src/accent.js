// One brand colour from the site owner, like Chatwoot's inbox "widget colour": the portal derives every accent from it and
// keeps text readable whatever the owner picks (WCAG 2.x: 4.5:1 for text, 3:1 for graphics).
// Chatwoot also adjusts a configured colour until it is readable (shared/helpers/colorHelper.js, adjustColorForContrast).
const INK = [28, 32, 36]; // Chatwoot slate-12, the dark text colour
const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
// The surfaces the accent can land on. The lightest dark surface and the darkest light surface are the worst cases.
const LIGHT_SURFACES = [[255, 255, 255], [247, 247, 247], [240, 240, 243]];
const DARK_SURFACES = [[23, 23, 26], [28, 29, 32], [33, 34, 37]];

export const parseAccent = (value) => (typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) : null);
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const channel = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = (c) => 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)); // whole numbers, so the value that is checked is the value that is written
const worst = (c, surfaces) => Math.min(...surfaces.map((s) => contrast(c, s)));

// Move `c` toward `target` in 2% steps until `ok(c)` holds (it always does at the target when the target is black or white).
const toward = (c, target, ok) => { for (let t = 0; t <= 1.0001; t += 0.02) { const m = mix(c, target, Math.min(t, 1)); if (ok(m)) return m; } return target; };

// Text colour on the accent and the accent itself, readable together (4.5:1). On a dark theme the button must also stand out from the page (3:1) when it can.
function button(accent, surfaces) {
  const ink = contrast(accent, INK) > contrast(accent, WHITE);
  const text = ink ? INK : WHITE;
  let bg = toward(accent, ink ? WHITE : BLACK, (m) => contrast(m, text) >= 4.5);
  if (surfaces === DARK_SURFACES && worst(bg, surfaces) < 3 && !ink) {
    const lighter = toward(bg, WHITE, (m) => worst(m, surfaces) >= 3);
    if (contrast(lighter, text) >= 4.5) bg = lighter; // otherwise keep the readable one: the label matters more than the outline
  }
  return { bg, text };
}

export function accentVars(value) {
  const accent = parseAccent(value);
  if (!accent) return null;
  const out = {};
  for (const [key, surfaces, away] of [["l", LIGHT_SURFACES, BLACK], ["d", DARK_SURFACES, WHITE]]) {
    const { bg, text } = button(accent, surfaces);
    out[`--fd-a-btn-${key}`] = hex(bg);
    out[`--fd-a-on-${key}`] = hex(text);
    out[`--fd-a-hover-${key}`] = hex(mix(bg, key === "l" ? BLACK : WHITE, 0.15));
    out[`--fd-a-blue-${key}`] = hex(toward(accent, away, (m) => worst(m, surfaces) >= 3)); // underline, focus ring: graphics, 3:1
    out[`--fd-a-text-${key}`] = hex(toward(accent, away, (m) => worst(m, surfaces) >= 4.5)); // links and the active tab: text, 4.5:1
  }
  return out;
}
