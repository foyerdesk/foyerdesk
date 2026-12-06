// Reads the design values that Foyerdesk takes from Chatwoot and writes test/chatwoot-tokens.json.
// Run it when Chatwoot is upgraded:  node scripts/chatwoot-tokens.mjs [path to a Chatwoot checkout]
// The checkout lives in foyerdesk-references/ (git-ignored); the JSON it produces is committed, so CI needs no checkout.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = process.argv[2] ?? join(here, "../../../foyerdesk-references/chatwoot-v4.20.1");
const colors = "app/javascript/dashboard/assets/scss/_next-colors.scss";
const avatar = "app/javascript/dashboard/components-next/avatar/Avatar.vue";
const text = readFileSync(join(root, colors), "utf8");
const darkAt = text.indexOf(".dark {");
if (darkAt < 0) throw new Error("no .dark block in " + colors);
const read = (chunk) => Object.fromEntries([...chunk.matchAll(/--([a-z0-9-]+):\s*([0-9]+)\s+([0-9]+)\s+([0-9]+);/g)].map((m) => [m[1], `rgb(${m[2]}, ${m[3]}, ${m[4]})`]));
const alpha = (chunk) => { const m = chunk.match(/--alpha-1:\s*([0-9.]+),\s*([0-9.]+),\s*([0-9.]+),\s*([0-9.]+);/); if (!m) throw new Error("no alpha-1"); return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${m[4]})`; };
const light = { ...read(text.slice(0, darkAt)), "alpha-1": alpha(text.slice(0, darkAt)) }, dark = { ...read(text.slice(darkAt)), "alpha-1": alpha(text.slice(darkAt)) };
const keep = ["slate-3", "slate-4", "slate-5", "slate-11", "slate-12", "blue-3", "blue-9", "blue-11", "teal-9", "background-color", "surface-1", "border-strong", "solid-1", "solid-3", "solid-blue", "alpha-1"];
const pick = (all) => Object.fromEntries(keep.map((k) => { if (!all[k]) throw new Error("missing " + k); return [k, all[k]]; }));
const av = readFileSync(join(root, avatar), "utf8");
const pairs = (name) => { const block = av.match(new RegExp("\\b" + name + ": \\[([\\s\\S]*?)\\n  \\]")); return block ? [...block[1].matchAll(/\['(#[0-9A-Fa-f]{6})', '(#[0-9A-Fa-f]{6})'\]/g)].map((m) => [m[1].toLowerCase(), m[2].toLowerCase()]) : []; };
const out = {
  source: "Chatwoot " + execSync("git describe --tags", { cwd: root }).toString().trim() + " (MIT, outside enterprise/)",
  files: [colors, avatar],
  light: pick(light), dark: pick(dark),
  avatar: { light: pairs("light"), dark: pairs("dark") },
};
if (out.avatar.light.length !== 6 || out.avatar.dark.length !== 6) throw new Error("avatar palette not found");
writeFileSync(join(here, "../test/chatwoot-tokens.json"), JSON.stringify(out, null, 2) + "\n");
console.log("written, " + out.source);
