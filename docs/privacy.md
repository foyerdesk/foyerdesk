# Privacy: what Foyerdesk processes and keeps

Foyerdesk has no database of its own and does not copy conversations. Conversations, messages and contacts live in your Chatwoot. This page lists what the Worker itself handles, read from the code (`packages/worker/src`) on 2026-11-25. It is technical information for the site operator, not legal advice; the operator is the data controller and must publish its own privacy notice.

## Data and where it lives
| Data | Where | How long | Why |
|---|---|---|---|
| Name, e-mail, sign-in provider and picture address that the identity provider returns | Session record in a Durable Object (Cloudflare) | until the session ends: 30 minutes without use, 8 hours at most, or sign-out | show "signed in as", find the Chatwoot contact |
| Chatwoot contact id, inbox id, contact source id | same session record | same | every call is scoped to the signed-in contact |
| Idempotency records: request id, a hash of the request text, outcome | Durable Object of that customer | 48 hours, then removed by a daily alarm | a repeated request (lost answer) is not written twice. The text itself is not stored, only its hash |
| "Last seen message" marker per conversation | same Durable Object | kept with it (no expiry is set; removed if the object is purged) | tell Chatwoot the customer read the reply |
| E-mailed sign-in link (only when enabled): hash of the token, address, rate counters | Durable Object | 15 minutes, then removed | one-time link |
| Contact and conversation data, message text | **Chatwoot** (your server) | as you configure in Chatwoot | the support itself |
| Live-update channel | WebSocket, no message text, only "changed:<id>" | while the page is open; closed at session end | tell the page to reload |

## Cookies (all `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax`, no `Domain`)
`__Host-foyerdesk-session` (signed session id, 8 hours), `__Host-foyerdesk-oidc` and `-oidc-retry` (sign-in in progress, minutes), `__Host-foyerdesk-reauth` (set at sign-out so the next sign-in asks again, 24 hours). No analytics, advertising or third-party cookies. The page may keep a draft of an unsent message in the browser's session storage and removes it at sign-out.

## What is sent to others
- The identity provider (for example Logto, Google, LinkedIn through it) receives the sign-in request. Foyerdesk does not send message content there.
- Chatwoot receives the contact (name, e-mail, identifier, country when the host provides it) and the customer's messages.
- Cloudflare processes the traffic as the hosting provider.
- If the e-mailed link is enabled, your mail provider receives the recipient address and the link.

## Access, correction, deletion
Foyerdesk keeps nothing that outlives the session except the 48-hour records and the seen markers. To delete a customer, delete the contact in Chatwoot (the next call of that customer ends the session and creates a new contact). To remove the Worker's records at once, purge the customer's Durable Object (`FULL_PAGE_THREAD`, key `[identifier, inbox]`).

## Not verified
Retention of Cloudflare logs on your account, and the legal basis, notices and transfers for your jurisdiction, depend on your own setup and have not been reviewed by a lawyer.
