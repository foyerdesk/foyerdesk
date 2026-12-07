#!/usr/bin/env node
// Which FoyerDesk version does each site serve? Reads <site>/foyerdesk/version.js (or the path given) and compares with this repository.
//   node scripts/site-versions.mjs https://portal.artanovskaya.com https://lavatti.com [--path /foyerdesk/version.js]
// Exit 0: every site serves the version of this repository; 1: some site is behind or unreadable.
import { readFileSync } from "node:fs";
export const parseVersion = (text) => /VERSION\s*=\s*"(\d+\.\d+\.\d+)"/.exec(String(text))?.[1] ?? null;
export const compare = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };
async function main() {
  const args = process.argv.slice(2), pi = args.indexOf("--path"), path = pi >= 0 ? args.splice(pi, 2)[1] : "/foyerdesk/version.js";
  const mine = parseVersion(readFileSync(new URL("../packages/ui/src/version.js", import.meta.url), "utf8"));
  let bad = 0;
  console.log("this repository: " + mine);
  for (const site of args) {
    let found = null;
    try { const r = await fetch(site.replace(/\/+$/, "") + path, { signal: AbortSignal.timeout(15000) }); found = r.ok ? parseVersion(await r.text()) : null; } catch { /* unreadable */ }
    const state = !found ? "no version (older build, or unreachable)" : compare(found, mine) === 0 ? "current" : compare(found, mine) < 0 ? "BEHIND" : "ahead";
    if (state !== "current") bad += 1;
    console.log(`${site}: ${found ?? "-"}  ${state}`);
  }
  process.exit(bad ? 1 : 0);
}
if (process.argv[1] && import.meta.url === new URL(process.argv[1], "file:///").href) main();
