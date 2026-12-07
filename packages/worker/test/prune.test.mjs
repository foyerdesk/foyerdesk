import assert from "node:assert/strict";
import test from "node:test";
import { parseArgs } from "../../../scripts/prune-resolved.mjs";
import { DAY, retentionMonths, runRetention, selectExpired } from "../src/retention.mjs";

const now = Date.parse("2026-12-07T12:00:00Z"), at = (days) => Math.floor(now / 1000) - days * DAY;
const row = (id, over = {}) => ({ id, status: "resolved", inbox_id: 5, last_activity_at: at(400), labels: [], ...over });

test("retention: only resolved, idle past the cutoff, in the given inbox, not labelled keep; oldest first", () => {
  const rows = [row(1, { last_activity_at: at(500) }), row(2, { last_activity_at: at(100) }), row(3, { status: "open" }), row(4, { inbox_id: 6 }), row(5, { labels: ["keep"] }),
    row(6, { status: "pending" }), row(7, { last_activity_at: at(366) }), row(8, { last_activity_at: at(364) }), row(9, { last_activity_at: 0 }), row(10, { last_activity_at: undefined }), null];
  assert.deepEqual(selectExpired(rows, { inboxId: 5, months: 12, now }).map((c) => c.id), [1, 7]);
  assert.deepEqual(selectExpired(rows, { inboxId: 5, months: 12, now, keepLabel: "never" }).map((c) => c.id), [1, 5, 7]); // another label name: "keep" no longer protects
  assert.deepEqual(selectExpired(rows, { inboxId: 5, months: 3, now }).map((c) => c.id), [1, 7, 8, 2]);                      // a shorter window reaches 100 days; 5 stays protected
});

test("retention: a missing inbox or a window under a month is refused instead of guessing", () => {
  assert.throws(() => selectExpired([], { months: 12, now }));
  assert.throws(() => selectExpired([], { inboxId: 5, months: 0, now }));
  assert.throws(() => selectExpired([], { inboxId: 5, months: NaN, now }));
  assert.deepEqual(selectExpired(undefined, { inboxId: 5, months: 12, now }), []);
});

test("retention: the command line is checked; dry run is the default", () => {
  const ok = parseArgs(["--url", "https://support.example.com", "--account", "1", "--inbox", "5"]);
  assert.deepEqual([ok.apply, ok.months, ok.max, ok.keepLabel], [false, 12, 200, "keep"]);
  assert.equal(parseArgs(["--url", "https://x.test", "--account", "1", "--inbox", "5", "--apply", "--months", "6"]).apply, true);
  for (const bad of [[], ["--url", "http://x.test", "--account", "1", "--inbox", "5"], ["--url", "https://x.test", "--account", "1"], ["--url", "https://x.test", "--account", "1", "--inbox", "5", "--months", "0"],
    ["--url", "https://x.test", "--account", "1", "--inbox", "5", "--max", "99999"], ["--url", "https://x.test", "--account", "1", "--inbox", "5", "--delete-everything"]]) assert.throws(() => parseArgs(bad));
});

// The scheduled run, against a stand-in Chatwoot.
const env = (over = {}) => ({ CHATWOOT_BASE_URL: "https://chat.example.test/", CHATWOOT_ACCOUNT_ID: "1", CHATWOOT_APPLICATION_TOKEN: "tok", FULL_PAGE_INBOX_ID: "5", RETENTION_MONTHS: "12", ...over });
const chatwoot = (rows) => { const calls = []; const impl = async (url, init) => { const u = new URL(url); calls.push(init.method + " " + u.pathname + u.search);
  assert.equal(init.headers.api_access_token, "tok");
  if (init.method === "GET") { assert.equal(u.searchParams.get("sort_by"), "last_activity_at_asc"); const page = Number(u.searchParams.get("page"));
    const sorted = rows.filter((c) => c.status === "resolved" && c.inbox_id === 5).sort((a, b) => a.last_activity_at - b.last_activity_at);
    return Response.json({ data: { payload: sorted.slice((page - 1) * 25, page * 25) } }); }
  return new Response(null, { status: 200 }); }; return { impl, calls }; };
const run = (e, c) => runRetention(e, { fetchImpl: c.impl, now, pause: async () => {} });

test("scheduled retention: off unless RETENTION_MONTHS is a number of months, 1 or more", async () => {
  for (const bad of [undefined, "", "0", "-2", "abc", "0.5"]) { assert.equal(retentionMonths({ RETENTION_MONTHS: bad }), null, String(bad)); assert.deepEqual(await runRetention(env({ RETENTION_MONTHS: bad }), { fetchImpl: async () => { throw new Error("must not call"); } }), { ran: false, reason: "off" }); }
  assert.equal(retentionMonths({ RETENTION_MONTHS: "12" }), 12);
  assert.deepEqual(await runRetention(env({ FULL_PAGE_INBOX_ID: undefined }), { fetchImpl: async () => { throw new Error("must not call"); } }), { ran: false, reason: "no_inbox" });
});

test("scheduled retention: deletes only what selectExpired chooses, in the site inbox, and nothing else", async () => {
  const c = chatwoot([row(1, { last_activity_at: at(500) }), row(2, { last_activity_at: at(10) }), row(3, { labels: ["keep"] }), row(4, { inbox_id: 6 }), row(5, { last_activity_at: at(400) })]);
  const out = await run(env(), c);
  assert.deepEqual([out.ran, out.found, out.deleted], [true, 2, 2]);
  assert.deepEqual(c.calls.filter((x) => x.startsWith("DELETE")), ["DELETE /api/v1/accounts/1/conversations/1", "DELETE /api/v1/accounts/1/conversations/5"]);
  assert.ok(c.calls[0].includes("status=resolved&inbox_id=5&sort_by=last_activity_at_asc"));
});

test("scheduled retention: a dry run deletes nothing; the cap limits a run; a Chatwoot error is reported and stops it", async () => {
  const rows = [row(1, { last_activity_at: at(500) }), row(2, { last_activity_at: at(450) }), row(3, { last_activity_at: at(420) })];
  const dry = chatwoot(rows); const d = await run(env({ RETENTION_DRY_RUN: "1" }), dry);
  assert.deepEqual([d.dryRun, d.found, d.deleted, d.ids], [true, 3, 0, [1, 2, 3]]); assert.equal(dry.calls.some((x) => x.startsWith("DELETE")), false);
  const capped = chatwoot(rows); const k = await run(env({ RETENTION_MAX: "2" }), capped);
  assert.deepEqual([k.found, k.deleted], [2, 2]); assert.equal(capped.calls.filter((x) => x.startsWith("DELETE")).length, 2);
  const failing = { calls: [], impl: async (url, init) => (init.method === "GET" ? Response.json({ data: { payload: rows } }) : new Response(null, { status: 500 })) };
  const f = await run(env(), failing); assert.equal(f.deleted === undefined, true); assert.match(f.error, /DELETE .* 500/);
});

test("scheduled retention: with nothing old it costs one request however many conversations there are; many old ones stay inside the request budget", async () => {
  const fresh = Array.from({ length: 300 }, (_, i) => row(100 + i, { last_activity_at: at(5 + i % 50) }));
  const quiet = chatwoot(fresh); const out = await run(env(), quiet);
  assert.deepEqual([out.found, out.deleted, quiet.calls.length], [0, 0, 1]);
  const old = Array.from({ length: 300 }, (_, i) => row(1000 + i, { last_activity_at: at(400 + i) }));
  const busy = chatwoot(old); const b = await run(env({ RETENTION_MAX: "40" }), busy);
  assert.equal(b.deleted, 40); assert.ok(busy.calls.length <= 45, "calls: " + busy.calls.length);
  const keeps = Array.from({ length: 60 }, (_, i) => row(2000 + i, { last_activity_at: at(600 + i), labels: ["keep"] })).concat([row(3000, { last_activity_at: at(380) })]);
  const protectedFirst = chatwoot(keeps); const k = await run(env(), protectedFirst);
  assert.deepEqual([k.found, k.deleted], [1, 1]); // the old protected ones fill the first pages; the one that may go is still found
});

import { readFileSync } from "node:fs";
import { VERIFIED_CHATWOOT, chatwootVersion, isVerified } from "../src/compat.mjs";
test("compatibility: the Worker's list equals docs/chatwoot-compat.json; the version is read from /api and never throws", async () => {
  const doc = JSON.parse(readFileSync(new URL("../../../docs/chatwoot-compat.json", import.meta.url), "utf8")).verified.map((v) => v.version);
  assert.deepEqual([...VERIFIED_CHATWOOT], doc);
  assert.deepEqual(["4.20.1", "4.20.3", "4.20.2", "", undefined, "4.20.3 "].map(isVerified), [true, true, false, false, false, true]);
  assert.equal(await chatwootVersion("https://x.test/", async (url) => { assert.equal(url, "https://x.test/api"); return Response.json({ version: "4.20.3" }); }), "4.20.3");
  for (const impl of [async () => new Response("no", { status: 500 }), async () => Response.json({}), async () => { throw new Error("down"); }, async () => new Response("<html>", { status: 200 })]) assert.equal(await chatwootVersion("https://x.test", impl), null);
});
