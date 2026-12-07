import assert from "node:assert/strict";
import test from "node:test";
import { DAY, parseArgs, selectExpired } from "../../../scripts/prune-resolved.mjs";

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
