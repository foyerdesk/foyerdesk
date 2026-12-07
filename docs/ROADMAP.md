# Repository roadmap

One place for what is open in this repository: housekeeping, known gaps, verification debts and planned features. Update it in the same pull request that closes or adds an item. State on 2026-11-24.

## Done at publication
Public repository whose history starts from a single commit (later work is ordinary commits), branch protection (check `test`), Dependabot, secret scanning with push protection, CodeQL, private vulnerability reporting, social preview uploaded, README with real screenshots, documentation set, CI green.

## Housekeeping (maintainer)
| Item | Notes |
|---|---|
| Check the name "FoyerDesk" against trademark registers | No other GitHub repository and no unscoped npm package of that name on 2026-11-24 |
| Tag `v0.1.0` and write the release notes | Copy the 0.1.0 entries of `CHANGELOG.md` |
| Review Dependabot pull requests | Five opened at publication, including a major `jose` upgrade (5 to 6). Merge only with `npm test` green |
| ~~Remove one site's ids from the examples~~ | Done 2026-11-25: the real settings of the first site live in its own private repository; `examples/lavatti` is removed. The ids stay in the Git history (not secrets) |
| Website, Discussions | Add a website URL when one exists; turn on Discussions when questions outnumber bugs |
| Decide about the npm scope `@foyerdesk` | Reserved with a placeholder `@foyerdesk/cli@0.0.1`; nothing is published from this repository yet |
| Review the first CodeQL results regularly | One finding was fixed at publication |

## Known gaps in the code
- The Worker has an internal test mode (used when `FULL_PAGE_INBOX_ID` is unset) that exists only for the acceptance tests. Remove it and move those tests to the real path.
- Two Durable Object classes are still named `TestSupportSession` and `TestSupportThread`. Renaming needs a migration.
- Only the emailed-link endpoint exists; the screens have no email field yet.
- An existing Chatwoot contact with the same email but another identifier blocks sign-in (`explicit_contact_linking_required`). A safe linking flow is not designed.
- No Docker image or Compose file. `wrangler dev` with `examples/dev.vars.example` is not covered by tests.
- Development dependencies (`wrangler`, `miniflare`, through `undici`) have known advisories; production dependencies are clean. Upgrade through Dependabot.

## Verification debts
- OpenID Connect has run end to end against Logto only. Keycloak, Auth0, Entra and Clerk are unverified.
- The emailed link was tested with a fake mail service only.
- Chatwoot 4.20.1 and 4.20.3 are the verified versions (`docs/COMPATIBILITY.md`). Not yet: a virus scan of attachments (`docs/attachments.md`).
- One site is in production; a second site has not been set up from the docs yet.
- No external security review.

## Planned features (not implemented)
The comparison with the reference projects, with priorities, is in [REFERENCE_GAP.md](REFERENCE_GAP.md).
0. ~~Sliding session with an absolute cap~~ done: 30 minutes idle, 8 hours cap.
1. Email field on the sign-in card for the emailed link.
2. A mode for sites that already have their own users (the site signs a short token).
3. Attachments, after server-side type and size checks and a security review.
4. Verified setups for other sign-in providers.
5. More interface languages (dictionary file per language already exists).
6. Rename the Durable Object classes and remove the test mode (see gaps).

## Open legal item
- Written confirmation from the author of DelvyG/chatwoot-portal about the use of its ideas and screen structure (see NOTICE). Until it exists the NOTICE text says so plainly.

## Commercial readiness (added 2026-11-25; every row starts as TO DO until checked)
Goal: a customer company can adopt Foyerdesk the way it adopts Chatwoot: read the docs, install, upgrade, get fixes, trust the licence.
| Area | What a buyer expects | State in the repository |
|---|---|---|
| Licence and provenance | One licence, third-party notices, no copied code with another licence | Apache-2.0 and `NOTICE` exist. Open: the DelvyG permission is verbal (see "Open legal item"); every Chatwoot-derived value is traced in `UI_SOURCE_MAP.md` (MIT) |
| Name and brand | Name cleared, logo and favicon, no confusion with Chatwoot | Name checked against GitHub and npm only. TO DO: trademark search; text "not affiliated with Chatwoot" in README |
| Versioning and releases | Semantic versions, tags, release notes, a changelog per release | `CHANGELOG.md` exists. TO DO: tag `v0.1.0`, GitHub release, release workflow, version shown in the package |
| Compatibility | A table: Foyerdesk version, Chatwoot versions tested, Cloudflare compatibility date, Node | Only 4.20.1 is probed. TO DO: table in `docs/installation.md`; re-run `probes` on each new Chatwoot release |
| Install and upgrade | Quick start in under 30 minutes, upgrade guide, rollback, migration notes for Durable Objects | `installation.md`, `SETUP_NEW_SITE.md`. TO DO: upgrade and rollback guide, "Deploy to Cloudflare" button, Docker or `wrangler dev` path tested |
| Documentation set (as Chatwoot's docs) | Introduction, quick start, configuration, authentication, security, architecture, API contract, troubleshooting, FAQ, glossary | Most exist. `docs/README.md` index and `TROUBLESHOOTING.md` (from real incidents) written 2026-11-25; TO DO: FAQ, glossary |
| Security | Policy, private reporting, dependency audit in CI, secret scanning, threat model, external review | `SECURITY.md`, CI audit, secret scanning. TO DO: written threat model, external review (none yet) |
| Privacy and data | What personal data is processed and where, retention, deletion, sub-processors | No own database; data lives in Chatwoot. `docs/privacy.md` written 2026-11-25 from the code; TO DO: review by a lawyer |
| Accessibility | Statement and automated checks | 12 axe checks in CI. TO DO: accessibility statement, keyboard and screen-reader pass by a person |
| Quality gates | CI green, coverage of the main flows, load budget, real-service tests | Unit, acceptance (Miniflare), UI (Playwright), live tests against a real Worker. Budget model for 100 customers an hour (`docs/budget-model.mjs`). TO DO: visual snapshots, a documented release checklist |
| Operations | Health checks, uptime monitoring, runbook | Lavatti runs its own checks (`infrastructure/monitoring`). UptimeRobot is configured in the agent's MCP list but its tools are not loaded in this session (OAuth, restart needed); planned monitors: `lavatti.com/support` 200, `lavatti.com/api/support/session` 401, `support.lavatti.com` 200, `auth.lavatti.com/oidc/.well-known/openid-configuration` 200. TO DO: generic `docs/operations.md` |
| Storage watch | Size of the Chatwoot folder, an alarm before it is full | Budget 20 GB for `/share/Docker/Chatwoot`, warning at 80 percent; `scripts/chatwoot-folder-size.sh` pings an UptimeRobot heartbeat only while under it (`docs/attachments.md`, section "Watching the size of the Chatwoot folder"). TO DO (postponed with the other NAS tasks): the monitor (free UptimeRobot has no Heartbeat type: paid plan, or an HTTP monitor with a keyword reading a size file), the daily cron line on the NAS, read the real size of the database folder, review the budget at 5 GB |
| Support policy | Where to ask, response expectations, supported versions | `SUPPORT.md` written 2026-11-25; TO DO: supported-versions table in `SECURITY.md` |
| Community files | Code of conduct, issue and PR templates, contributing guide | CONTRIBUTING, PR template, bug template. `CODE_OF_CONDUCT.md` (short) written; TO DO: feature-request template, Contributor Covenant text |
| Multi-site use | Documents per project: one site, one Chatwoot account. One Chatwoot server may serve several projects under several host names (Artanovskaya and Lavatti share one) | `SETUP_NEW_SITE.md`. TO DO: checklist per project, second site set up from the docs as proof |
| Demo | A public demo or a one-command local demo | `npm run demo` exists. TO DO: hosted demo |

## Audit of another agent's comparison with DelvyG (2026-11-25), checked against the code
| # | Finding | Check | Decision |
|---|---|---|---|
| 1, 7 | Reply notifications by email are missing | Not a Foyerdesk job. Chatwoot sends "New messages on this conversation" through `ConversationReplyMailer` (needs SMTP and account email continuity); live on Lavatti, the email carries a link to the portal (health check `Chatwoot email layout`). Foyerdesk's own mail provider only sends the sign-in link | No duplicate in the Worker. Document it in `installation.md` and add the settings to a setup checklist |
| 2 | Add a generic SMTP adapter | The Worker has one HTTP mail provider (Resend). Raw SMTP from a Worker needs `cloudflare:sockets`, STARTTLS and a library that runs there; Nodemailer does not | Add HTTP adapters (Mailgun, Postmark, SES, a generic webhook) behind the same `MAIL_PROVIDER` switch. SMTP only after a proof that it works in a Worker |
| 3 | Attachments | Done (2026-12-07), off unless `ATTACHMENTS=1` | Allow-list decided by the bytes, 5 files / 10 MB / 20 MB, an hourly budget, download through the Worker after the owner check. Rules and tests: [attachments.md](attachments.md). Security review: self-review done, independent review still to do |
| 4 | Ticket priority | A Chatwoot priority exists (none, low, medium, high, urgent) and is an operator tool; the Client API does not expose it | Not a customer function; a customer-set priority invites abuse. Not planned |
| 5 | Languages | One dictionary file per language; `en` and `ru` exist (`ru`: 2026-12-07, browser detection with `lang: "auto"`, Language choice in the account menu) | Add `es`, then a right-to-left language; wording taken from Chatwoot's `widget/i18n`; the existing key-parity test covers each new file |
| 6 | Email-link form missing in the UI | Backend and tests exist; the screen was left out | Add as an option that is off by default (Lavatti does not want it); needs one real mail provider test |
| 8 | Snoozed status | `topics.mjs` maps snoozed to Pending on purpose (customers never see "snoozed") | Keep; already covered by unit tests |
| 9 | Session | 30 minutes idle, 8 hours cap | Done |
| 10 | Second update channel | WebSocket plus signed webhook plus the safety refresh | Keep; email stays Chatwoot's |

## Owner side of the portal (added 2026-11-25)
The portal has three audiences (see [branding.md](branding.md)). The owner side was only a mount option and undocumented CSS variables; now: `accent` with a contrast guarantee, `docs/branding.md`, role-based `docs/README.md`. TO DO: logo option; a preview page where an owner changes name and accent and sees both themes (Chatwoot's inbox settings have one: `routes/dashboard/settings/inbox/Settings.vue`); a font option; a check at mount that warns in the console about a bad `accent`.

## Reference audits after Chatwoot parity
When the screens match the Chatwoot source (UI_SOURCE_MAP.md has no TO DO left), run one short audit per reference (DelvyG, FreeScout, KiteDesk, ICT Shift): list functions a customer sees, check each against Chatwoot (is it already there, is it in the API), and add only what Chatwoot lacks. Record the result in REFERENCE_GAP.md with the reference file read. Do not add a function because a reference has it.


## Product: free and paid edition (added 2026-11-25)
Not designed. Decisions, facts and the questions the owner must answer are in [EDITIONS.md](EDITIONS.md). Until the questions are answered no paid feature, licence check or settings screen is built.
