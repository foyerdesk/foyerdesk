# Chatwoot compatibility

FoyerDesk reads and writes Chatwoot through its Application API and one webhook. Chatwoot changes under it, so every release a site runs must be known to be checked. This file says which are checked, how a new one is checked, and how the running site tells.

One Chatwoot server may serve several projects (Artanovskaya and Lavatti share one). A release verified for one project is verified for the server: run the live test against the server once and record it here. Each project still needs its own Worker deployed with the same code.

## Verified releases

The list is `docs/chatwoot-compat.json` (the Worker holds the same list in `packages/worker/src/compat.mjs`; a unit test keeps them equal).

| Chatwoot | Checked | How |
|---|---|---|
| 4.20.1 | 2026-11-25 | Source read, live probes (`probes/`) |
| 4.20.3 | 2026-12-07 | Diff of the dependency files against 4.20.1 read; `npm run test:live` (13 checks) against a 4.20.3 server; attachments, sign-in and ratings in daily use |

## How the running version is watched

* `node scripts/chatwoot-compat.mjs check --url https://support.example.com` reads `/api` (the version), compares it with the list and exits 0 (verified), 1 (not verified), 2 (cannot tell). Run it after every Chatwoot update, by hand or in a deployment script.
* The Worker's weekly run (see `docs/attachments.md`, retention) writes one log line, `compat {"version":"4.20.3","verified":true}`. A site that has set `RETENTION_MONTHS` therefore also gets a weekly record; read it with `wrangler tail`. It changes no behaviour.
* Nothing blocks a site on an unverified version: customers keep working, the warning is for the operator.

## What to do when Chatwoot is updated

1. `node scripts/chatwoot-compat.mjs check --url ...`. Verified: done.
2. Not verified: `node scripts/chatwoot-compat.mjs diff v<last verified> v<new>`. It lists what changed in the files FoyerDesk depends on (`docs/chatwoot-dependencies.txt`; the reference copy fetches the tags). Read the full diff of every file listed; look for changed answers, changed routes, changed rules for messages, contacts, the satisfaction survey and the webhook.
3. `npm run test:live -w packages/worker` against the new server (it creates a throwaway contact and deletes it) and `probes/probe_attachments.mjs`. A failure is a real incompatibility.
4. Adapt the code and tests where the diff or the run says so, then add the release to `docs/chatwoot-compat.json` and `packages/worker/src/compat.mjs`, with the date and how it was checked, and update this table.
5. Do not mark a release verified from a diff alone, or from a run alone.

## What changed from 4.20.1 to 4.20.3 and what FoyerDesk did about it

| Change in Chatwoot | Effect on FoyerDesk | Done |
|---|---|---|
| The satisfaction answer window is the inbox's `csat_config.response_window_days` (default 14), counted in elapsed 24-hour days, not a fixed 14 calendar days (`Message#csat_survey_expired?`, `InboxCsat`) | The "locked" state of a rating was a hard 14 calendar days | The Worker reads the window from the inbox (cached 10 minutes) and counts elapsed days; Chatwoot's refusal still maps to `rating_locked` |
| `last_message_at` added next to `last_activity_at`; conversation lists load their messages through `MessageSummaryLoader`; `sort_by` accepts `last_message_at_*` only when the account has the `last_message_sort` feature | None: the portal uses `last_activity_at`, which is still set by every message and system line; the answer shape of the list is the same | Checked by the live test; kept |
| `Messages::MessageBuilder` rejects an unknown `message_type` and takes it as a string | The Worker sends `incoming`; nothing changes | none |
| Webhook payloads gain `status` on messages; `article_*` events are allowed | The webhook is verified by signature and only reads the event, conversation and sender | none |
| The public contact endpoint's identity check moved to `ContactIdentity::Verifier` | FoyerDesk uses the Application API for contacts, not this endpoint | none |
| Attachments must come from the account's own blobs when given as an id | FoyerDesk uploads files in the request itself (multipart) | none; checked by the attachment probe |

## Not covered

Chatwoot 4.21 and later, Enterprise-only behaviour, and Chatwoot Cloud (a site on Cloud cannot choose its version).
