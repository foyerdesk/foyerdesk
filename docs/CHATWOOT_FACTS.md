# Facts about Chatwoot 4.20.1 (and 4.20.3) that Foyerdesk relies on

> Read from 4.20.1. The dependency files were compared with 4.20.3 on 2026-12-07 and the live tests pass on a 4.20.3 server; the one behaviour that changed for FoyerDesk (the satisfaction answer window) is described in `docs/COMPATIBILITY.md`.

Proved by `probes/probe_chatwoot.py` and `probes/probe_list_limit.py` against a live installation (temporary contact, deleted at the end), and by source.

- One contact holds several conversations in one inbox; the subject is kept in `custom_attributes.subject`.
- Close and reopen: `POST /conversations/{id}/toggle_status` (`resolved`, `open`). A message written into a resolved conversation is accepted and reopens it.
- Statuses: open, pending, snoozed, resolved. The customer sees Open, Pending (snoozed too) and Resolved.
- The service token reads every conversation of the account: ownership must be checked by Foyerdesk (conversation `meta.sender.id` and `inbox_id`).
- `GET /contacts/{id}/conversations` returns at most 25, no paging. `POST /conversations/filter?page=N` with `contact_id`, `inbox_id`, `status` pages properly (25 a page, `meta.all_count`), newest activity first. The last condition must have `query_operator: null`.
- `GET /conversations/{id}/messages` returns the latest 20; `?before=<id>` the 20 before; `?after=<id>` up to 100 after.
- Status changes are stored as activity messages (type 2); they must not be shown to the customer.
- Webhook signature: header `X-Chatwoot-Signature: sha256=` + HMAC-SHA256(secret, `<X-Chatwoot-Timestamp>.<raw body>`).

## Capability table: what Chatwoot 4.20.1 already has, what the API gives a customer portal, what Foyerdesk must build
Read from the source (tag v4.20.1, `config/routes.rb`, `app/controllers/public/api/v1/**`, `app/views/public/**`, `app/javascript/widget/**`) on 2026-11-25. Label: SOURCE = read in the code, LIVE = proved on an installation (probes). "Client API" = `public/api/v1/inboxes/{inbox}/contacts/{contact}/...` (made for customers); "App API" = `api/v1/accounts/{id}/...` with the server token. Nothing here is in `enterprise/` unless stated; a live check of each customer function on the installed edition is still to be done.

| # | Function | Exists in Chatwoot | Client API (customer side) | App API (server) | Foyerdesk today | Foyerdesk must build |
|---|---|---|---|---|---|---|
| 1 | Customer sees a list of own conversations | Not in the widget (it shows one conversation: `widget/views` = Home, Messages, PreChat, Unread, Campaigns) | `GET .../conversations` exists but returns every message of every conversation, and for a verified contact all inboxes; no subject, no paging (SOURCE) | `POST /conversations/filter` by contact, inbox, status, paged (LIVE) | Done through App API | Nothing in the API; this is the gap Foyerdesk fills |
| 2 | Subject of a conversation | No such field | none | `custom_attributes.subject` (LIVE) | Done | nothing |
| 3 | Message history | Yes | `GET .../messages` with `before` (SOURCE) | 20 per request, `before`, `after` (LIVE) | Done | nothing |
| 4 | Send a message | Yes | `POST .../messages` (content, attachments) (SOURCE) | incoming message (LIVE) | Done | nothing |
| 5 | Start a conversation | Yes (inbox setting `lock_to_single_conversation`, default off) | `POST .../conversations` | `POST /conversations` | Done | nothing |
| 6 | Resolve | Yes | `toggle_status`: resolve only, no reopen (SOURCE) | `toggle_status` both ways (LIVE) | Done | nothing |
| 7 | Reopen | A message into a resolved conversation reopens it (LIVE) | not available | `toggle_status` | Done | nothing |
| 8 | Unread for the customer | Yes: `contact_last_seen_at` and `agent_last_seen_at` | `POST .../update_last_seen` (SOURCE) | read from the conversation | Uses `update_last_seen` plus its own seen marker | list "unread" badge from it (UI only) |
| 9 | Live updates | Yes: ActionCable with the contact's `pubsub_token` (used by the widget) | official but needs a token per contact in the browser | account webhook (signed) | Webhook, then a Durable Object tells the page "changed" (no text) | nothing; ActionCable is a possible alternative, not needed |
| 10 | Typing indicator | Yes | `toggle_typing` | no | no | optional, low value |
| 11 | Attachments | Yes (widget direct uploads) | `POST .../messages` as multipart with `attachments[]` (SOURCE and LIVE 2026-12-07, `probes/probe_attachments.mjs`: content_attributes as a JSON string is stored as an object; an empty text with files is accepted; one message is read with `after=id-1&before=id+1`; the file address is `/rails/active_storage/blobs/redirect/...`, a 302 to `/disk/...`, fetched without a token; the address names Chatwoot's `FRONTEND_URL`, not the configured address; `last_non_activity_message` in the filter answer carries the attachments, the plain `messages` of it do not; a new conversation cannot carry files, so they follow as a second message) | yes | Done, off unless `ATTACHMENTS=1`; see [attachments.md](attachments.md) | none |
| 12 | Satisfaction rating (CSAT) | Yes, if the inbox has `csat_survey_enabled`. On resolve `CsatSurveyService` adds a message of type `template` (3) and content type `input_csat`; one per conversation; the answer is locked 14 calendar days after it | public `GET` and `PATCH /public/api/v1/csat_survey/{conversation uuid}` without a token (SOURCE: `public/api/v1/csat_survey_controller.rb`; body `message.submitted_values.csat_survey_response {rating 1..5, feedback_message}`); the uuid is in the conversation the Application API returns | read | Done 2026-12-07: the Worker reads and answers the public survey; the uuid stays on the server; page shows 1 to 5 stars and an optional comment under a closed topic (route `POST /api/support/topics/{id}/rating`). The "please rate" text itself stays hidden. LIVE 2026-12-07 on the Artanovskaya API inbox (id 5): resolving a conversation created the `input_csat` message at once (type 3, "Please rate the conversation"); `GET` showed no answer; `PATCH` with rating 5 and a comment was stored (the `PATCH` answer still shows the old state, a second `GET` shows the new one). The earlier note "unverified for an API inbox" is closed |
| 13 | Help Center search | Yes (portals, categories, articles) | public JSON `GET /hc/{slug}/{locale}/articles.json?query=` without a token (SOURCE); search page is HTML | `portals/{id}/articles` with `query`, status filter | none | article suggestions while typing the subject through the Worker; needs a published portal (NOT VERIFIED on Lavatti) |
| 14 | Contact profile | Yes | `contacts` show and update (needs HMAC identity) | yes | Worker provisions the contact from the sign-in | nothing |
| 15 | Identity check | Yes: `identifier_hash` HMAC, inbox "mandatory" option | yes | contact created by the server | Server-created contact, not the browser | nothing |
| 16 | E-mail to the customer on a reply | Yes: `ConversationReplyMailer` (needs account email continuity and SMTP) | no | no | Working on Lavatti (LIVE) | nothing |
| 17 | Transcript by e-mail | Yes in the widget (`widget/conversations/transcript`) | not in the public API | `POST /conversations/{id}/transcript` | none | optional |
| 18 | Search in own history | Account search is for operators | none | `conversations/search` is account-wide (unsafe for a customer); `conversations/filter` can match `custom_attributes.subject` | none | search by subject through `filter`, scoped to contact and inbox; text search inside messages is not offered |
| 19 | Support names and avatars | Yes, on every message (`sender.available_name`, `avatar_url`) | in messages | in messages | Shows first name only | show avatar and name (UI only) |
| 20 | Working hours, "we reply in X" | Yes (inbox working hours, widget config) | widget config | inbox | none | optional line later |
| 21 | Translations of widget texts | Yes, many languages in `widget/i18n` (MIT) | n/a | n/a | English dictionary | reuse the wording for new languages when needed |
| 22 | Assignment, notes, teams, labels, macros, automation, SLA, Captain | Yes, operator side (SLA and some others under `enterprise/` or paid) | n/a | n/a | not offered | never: stays in the Chatwoot Dashboard |

### What this changes
- Nothing in the customer data path needs a second source of truth: everything above comes from Chatwoot. Foyerdesk stores nothing but idempotency records, session and seen markers.
- The App API is the right choice for the list (rows 1 and 2): the Client API cannot give subject, preview or paging, and for a verified contact it returns conversations of all inboxes.
- Real gaps are UI only: list rows with preview and unread badge, avatars, CSAT stars, and later attachments and Help Center suggestions.
