#!/usr/bin/env node
// Which Chatwoot is running, is it a release FoyerDesk has been checked against, and what changed in the files it depends on.
//   node scripts/chatwoot-compat.mjs check --url https://support.example.com     exit 0: verified, 1: not verified, 2: cannot tell
//   node scripts/chatwoot-compat.mjs diff v4.20.1 v4.20.3 [--repo foyerdesk-references/chatwoot-v4.20.1]   what changed in docs/chatwoot-dependencies.txt
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { chatwootVersion } from "../packages/worker/src/compat.mjs";

export const verifiedList = () => JSON.parse(readFileSync(new URL("../docs/chatwoot-compat.json", import.meta.url), "utf8")).verified.map((v) => v.version);
export const dependencyPaths = () => readFileSync(new URL("../docs/chatwoot-dependencies.txt", import.meta.url), "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const flag = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
  if (command === "check") {
    const url = flag("--url"); if (!url) throw new Error("--url is required");
    const version = await chatwootVersion(url);
    if (!version) { console.log("Cannot read the version from " + url + "/api"); process.exit(2); }
    const ok = verifiedList().includes(version);
    console.log(`Chatwoot ${version}: ${ok ? "verified" : "NOT verified"} (verified: ${verifiedList().join(", ")})`);
    if (!ok) console.log("Next: node scripts/chatwoot-compat.mjs diff v<last verified> v" + version + ", then follow docs/COMPATIBILITY.md");
    process.exit(ok ? 0 : 1);
  }
  if (command === "diff") {
    const [from, to] = rest.filter((x) => !x.startsWith("--") && x !== flag("--repo"));
    if (!from || !to) throw new Error("usage: diff <from-tag> <to-tag> [--repo <path>]");
    const repo = flag("--repo") ?? "foyerdesk-references/chatwoot-v4.20.1";
    const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    for (const tag of [from, to]) { try { git("rev-parse", "--verify", tag + "^{commit}"); } catch { git("fetch", "--depth", "1", "origin", "tag", tag); } }
    const paths = dependencyPaths();
    const stat = git("diff", "--stat", from, to, "--", ...paths).trim();
    console.log(stat || `No change in the ${paths.length} dependency paths between ${from} and ${to}.`);
    console.log(`\nRead the full change with: git -C ${repo} diff ${from} ${to} -- $(grep -v '^#' docs/chatwoot-dependencies.txt)`);
    return;
  }
  console.log("usage: check --url <chatwoot> | diff <from-tag> <to-tag> [--repo <path>]");
  process.exit(2);
}
if (process.argv[1] && import.meta.url === new URL(process.argv[1], "file:///").href) main().catch((e) => { console.error("error:", e.message); process.exit(2); });
