# Troubleshooting

Each entry is a problem that really happened during the first deployment (Lavatti, Chatwoot 4.20.1, Logto, Cloudflare), with the cause and the check.

| Symptom | Cause | Check and fix |
|---|---|---|
| Operator replies show "Failed" with "scheme must be http or https" | The inbox webhook URL was saved as the text `null` | Chatwoot, Settings, Inboxes, the inbox: clear or set a valid https webhook URL. `probes` and Lavatti's `health/live.mjs` check it |
| The customer gets no e-mail when the team replies | Account e-mail continuity is off, `support_email` is not an address, or SMTP is not set | Chatwoot Settings, Account, "Conversation continuity via e-mail"; set `MAILER_SENDER_EMAIL` and the `SMTP_*` variables; read Sidekiq logs for `ConversationReplyMailer` |
| E-mail is refused with "Invalid `reply_to` field" | `MAILER_INBOUND_EMAIL_DOMAIN` was an address (`support@...`) instead of a domain | Set it to the domain that receives replies (for example `reply.example.com`) |
| Customer replies by e-mail never reach Chatwoot | The inbound webhook is challenged by Cloudflare Bot Fight Mode (Managed Challenge on `/rails/action_mailbox/...`); Skip rules do not apply to Bot Fight Mode | Turn Bot Fight Mode off for the zone, or serve the inbound route from a host that is not proxied |
| Sign-in ends on a page with `error=missing_transaction` | The sign-in cookie was lost: the callback was opened in another browser or after 15 minutes, or the page was reached twice | Start again from the site's Sign in; check that the site and the callback share one host |
| `contact_provisioning_unavailable` / `contact_search_failed_401` | The Chatwoot token is wrong, expired, or belongs to another account | Create the token for a user of the right account; set it with `wrangler secret put CHATWOOT_APPLICATION_TOKEN`; never use a Platform token |
| `explicit_contact_linking_required` | A contact with the same e-mail but another identifier already exists | Merge or delete the old contact in Chatwoot, or let the first sign-in link it (see `docs/authentication.md`) |
| After sign-out and sign-in with Google or LinkedIn no password is asked | The provider keeps its own session in the browser; the next sign-in does ask the identity provider again but the provider accepts the browser's session | Expected. On shared computers the customer must sign out of the provider too (the sign-out screen says so) |
| After Back, the identity provider shows "unknown session" | The identity provider's "Unknown session redirect URL" is empty | Set it to the support page URL in the provider's sign-in settings |
| A page you removed is still served | Cloudflare caches the old HTML (`s-maxage`) | Purge the cache for the URL |
| The signed-in page shows no live updates | The webhook is not subscribed to `message_created`, or the signature secret differs | Chatwoot webhook list; `CHATWOOT_WEBHOOK_SECRET`; the page falls back to a periodic refresh (about a minute) |
| Everything answers 503 `misconfigured` | `FULL_PAGE_INBOX_ID` is not set | Set it to the id of the website inbox |
| `/api/support/session` returns 404 in production | Routes are not attached to the zone | Check `routes` in the Wrangler file; the Worker must own `<site>/api/auth/*` and `<site>/api/support/*` |
