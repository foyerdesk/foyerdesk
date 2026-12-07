#!/usr/bin/env node
// Retention for the support inbox: deletes resolved conversations (with their messages and files) that have had no activity for N months.
// Chatwoot never removes old files by itself; they go only with their conversation. Dry run by default: nothing is deleted without --apply.
//
//   node scripts/prune-resolved.mjs --url https://support.example.com --account 1 --inbox 5 [--months 12] [--max 200] [--keep-label keep] [--apply]
//
// The token is read from FOYERDESK_CHATWOOT_TOKEN, or from the file named by FOYERDESK_CHATWOOT_TOKEN_FILE. Use an administrator's token.
// A conversation is only chosen when ALL hold: it is in the given inbox, its status is resolved, its last activity is older than the cutoff,
// and it does not carry the keep label (default "keep": add that label in Chatwoot to protect a conversation).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const DAY = 86400;
// conversations: rows of Chatwoot's list answer. Returns the rows that may be deleted, oldest first.
export function selectExpired(conversations, { inboxId, months, now, keepLabel = "keep" }) {
  if (!Number.isInteger(inboxId) || inboxId <= 0) throw new Error("inbox is required");
  if (!Number.isFinite(months) || months < 1) throw new Error("months must be at least 1");
  const cutoff = Math.floor(now / 1000) - Math.round(months * 30.4375 * DAY);
  return (conversations ?? [])
    .filter((c) => c && c.status === "resolved" && Number(c.inbox_id) === inboxId && Number.isFinite(c.last_activity_at) && c.last_activity_at > 0 && c.last_activity_at < cutoff
      && !(Array.isArray(c.labels) && c.labels.includes(keepLabel)))
    .sort((a, b) => a.last_activity_at - b.last_activity_at);
}

export function parseArgs(argv) {
  const out = { months: 12, max: 200, keepLabel: "keep", apply: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--apply") out.apply = true;
    else if (a === "--url") out.url = next();
    else if (a === "--account") out.account = Number(next());
    else if (a === "--inbox") out.inbox = Number(next());
    else if (a === "--months") out.months = Number(next());
    else if (a === "--max") out.max = Number(next());
    else if (a === "--keep-label") out.keepLabel = next();
    else throw new Error("unknown option " + a);
  }
  if (!out.url || !/^https:\/\//.test(out.url)) throw new Error("--url (https) is required");
  if (!Number.isInteger(out.account) || out.account <= 0) throw new Error("--account is required");
  if (!Number.isInteger(out.inbox) || out.inbox <= 0) throw new Error("--inbox is required");
  if (!Number.isFinite(out.months) || out.months < 1) throw new Error("--months must be at least 1");
  if (!Number.isInteger(out.max) || out.max < 1 || out.max > 5000) throw new Error("--max must be between 1 and 5000");
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const token = (process.env.FOYERDESK_CHATWOOT_TOKEN ?? (process.env.FOYERDESK_CHATWOOT_TOKEN_FILE ? readFileSync(process.env.FOYERDESK_CHATWOOT_TOKEN_FILE, "utf8") : "")).trim();
  if (!token) throw new Error("set FOYERDESK_CHATWOOT_TOKEN or FOYERDESK_CHATWOOT_TOKEN_FILE");
  const base = `${args.url.replace(/\/+$/, "")}/api/v1/accounts/${args.account}`;
  const call = async (method, path) => {
    const response = await fetch(base + path, { method, headers: { api_access_token: token, "User-Agent": "foyerdesk-prune/1" }, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status}`);
    return response.status === 204 ? null : response.json().catch(() => null);
  };
  const found = [];
  for (let page = 1; page <= 400 && found.length < args.max; page += 1) {
    const rows = (await call("GET", `/conversations?status=resolved&inbox_id=${args.inbox}&page=${page}`))?.data?.payload ?? [];
    if (!rows.length) break;
    found.push(...selectExpired(rows, { inboxId: args.inbox, months: args.months, now: Date.now(), keepLabel: args.keepLabel }));
  }
  const chosen = [...new Map(found.map((c) => [c.id, c])).values()].sort((a, b) => a.last_activity_at - b.last_activity_at).slice(0, args.max);
  console.log(`${args.apply ? "APPLY" : "DRY RUN"}: ${chosen.length} resolved conversation(s) in inbox ${args.inbox} idle for more than ${args.months} month(s)${found.length > args.max ? ` (limited to ${args.max})` : ""}`);
  for (const c of chosen) console.log(`  #${c.id}  last activity ${new Date(c.last_activity_at * 1000).toISOString().slice(0, 10)}`);
  if (!args.apply) { console.log("Nothing was deleted. Add --apply to delete these."); return; }
  let done = 0;
  for (const c of chosen) { await call("DELETE", `/conversations/${c.id}`); done += 1; await new Promise((r) => setTimeout(r, 250)); }
  console.log(`Deleted ${done}.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((error) => { console.error("error:", error.message); process.exit(1); });
