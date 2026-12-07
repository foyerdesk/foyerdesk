# Changelog

## 0.2.2 - 2026-12-08
Dependencies updated (jose 6.2.19, wrangler 4.171.0, Playwright 1.65.2, GitHub actions 7). Three test races removed (CI was red for two days). No change for customers.

## 0.2.1 - 2026-12-07
The version under the name (top left and sign-in card) is a link to the FoyerDesk project on GitHub, opening in a new tab.

## 0.2.0 - 2026-12-07
Satisfaction rating (stars and a comment), a status action that looks like a button, attachments (opt-in) with a daily and hourly budget and the accepted files said before choosing, English and Russian with automatic choice, connection notice (Offline, Reconnecting, Reconnected), scheduled clean-up of old resolved conversations (`RETENTION_MONTHS`), Chatwoot 4.20.3 verified with compatibility tracking (`docs/COMPATIBILITY.md`). The screens show their version (`FoyerDesk 0.2.0`) on the sign-in card and in the account menu.

## Unreleased - attachments (2026-12-07)
Files in messages (off unless `ATTACHMENTS=1`): up to 5 files, 10 MB each, 20 MB together, an hourly budget; the type is decided by the bytes of the file; download only through the Worker after the owner check; files from the team are never shown as pictures unless they are; a topic with files, the second message, retries without duplicates. Paperclip, chips, paste of a screenshot and drag and drop on the page. See `docs/attachments.md`. Found by the probe against a real Chatwoot: its file address names the old public domain, so the Worker fetches a signed file path from the configured Chatwoot.

## Unreleased - dashboard parity (2026-12-07)
- Dark theme follows the system by default and can be chosen in the menu (Light, Dark, System), as in the Chatwoot dashboard; `theme` and `iconUrl` options.
- The person's block is a button with a menu above it (Appearance, Back to site, Sign out), the pattern of Chatwoot's SidebarProfileMenu; keyboard and screen reader support.
- A basic tab icon for every page that has none (svg, png, touch icon).
- A long brand name wraps instead of being cut with an ellipsis; tests for long names on the sidebar and the sign-in card.
- 30 new browser tests (theme, menu, icon) and 12 for long brand names.

## Unreleased - public presentation
Brand assets (logo in light and dark, icon, favicon, social preview), README with real screenshots and an animation of the main scenario, documentation set (installation, configuration, Chatwoot integration, authentication, security, architecture, brand), CONTRIBUTING, CI workflow and Dependabot configuration (not yet run on GitHub), `npm run demo` (screens with demo data), `npm run media` (regenerates screenshots).
Code: sign-in is provider-neutral (OpenID Connect with discovery; Logto extras optional); built-in emailed-link sign-in; floating account card; the page no longer rebuilds while the visitor types; no site-specific names in the code (Chatwoot address and account are required settings, cookie names are `__Host-foyerdesk-*`).

## 0.1.0 - 2026-11-24 (initial import)
Imported from a working support Worker (history paging, live replies, topics API) together with its tests
and the Chatwoot probes. Behaviour unchanged. Known cleanup (not done on purpose, to keep the import faithful): Durable Object classes
`TestSupportSession` and `TestSupportThread` still carry "Test" in their names; renaming needs a Durable Object migration.

## Unreleased - screens (packages/ui)
Topics list with Open and Resolved tabs and paging, new topic (subject optional, one request id per text), topic view with its own scroll, resolve and reopen, side panel with account card, recent topics and unread marks, live refresh from `changed:<id>` pushes, safety checks, sign-out and session-end handling, English dictionary with a parity test for new languages. 38 browser tests; a deliberately broken text escaping was caught by the tests. Not yet run against the real Worker on a live page.

## Unreleased - fixes after the first real use (2026-11-24)
- Closed topics stayed out of sight (the default list and the side panel showed open topics only). The list is now the whole history (tabs All, Open, Resolved; `tab=all` in the API) and the side panel lists closed topics too, marked Resolved.
- Chatwoot's "Please rate the conversation" message appeared as a preview and inside the thread. Forms and rating requests are no longer shown to the customer.
- On a window narrower than 1024 px the open topic hid Sign out completely. A slim bar with Sign out now stays above the topic. Signing out also clears `#/topic/<id>` from the address.
- New real-browser test against the real Worker and a real Chatwoot (`packages/ui/test/live/real-worker.mjs`), which found and now guards the above.
