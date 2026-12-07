# Screens (packages/ui): plan v2 (2026-11-25), Chatwoot-style customer portal

Every visual value is traced to a Chatwoot file in [UI_SOURCE_MAP.md](UI_SOURCE_MAP.md). Corrections made when the files were read: avatars are rounded squares (8 px), not circles; the unread badge belongs under the time at the right of the row.

**Decision (owner, 2026-11-25):** the customer portal must look and behave like the official Chatwoot dashboard, reduced to what a customer needs. Chatwoot is the platform and the UX reference; FoyerDesk is its customer-facing counterpart. We take structure and visual language (Chatwoot is MIT outside `enterprise/`), we do not take Vue code, the name or the logo. Nothing is invented: remove what a customer does not need, adapt the rest. The earlier table-based layout came from DelvyG/FreeScout and is replaced. No server change is needed: the topics API already returns subject, preview, time, status and unread state.

## What is taken from Chatwoot 4.20.1 (read in `foyerdesk-references/chatwoot-v4.20.1`)
| Part | Chatwoot (source) | FoyerDesk (customer) |
|---|---|---|
| Layout | sidebar (200 px), conversation list (340 px), conversation, contact panel | sidebar with brand, New topic, navigation and account block; topic list; conversation; no contact panel (the customer is the contact) |
| List row | avatar, name, preview, relative time, unread badge (`UnreadBadge.vue`: teal-9 pill, count, 9+ overflow), labels | support avatar or initials, subject, preview, relative time, unread badge, status; no labels, no assignee, no inbox |
| List tabs | Mine / Unassigned / All with counts | Open / Resolved with counts |
| Bubbles (`message/bubbles/Base.vue`) | own (agent) = `solid-blue` + slate-12, other = `slate-4`, `rounded-xl` with the tail corner `rounded-sm`, activity = centred `alpha-1` pill, text-sm | roles swapped for the customer: customer's own messages on the right in `solid-blue`, support on the left in `slate-4` with avatar, status changes as centred pills (only resolved and reopened) |
| Colours | Radix slate and blue, brand `#2781F6`, teal-9 for unread, ruby for errors, light and dark sets (`_next-colors.scss`) | the same values as CSS variables; dark follows the system |
| Font | system stack, Inter optional | system stack |
| Composer | one box, buttons inside (emoji, attach, send), Shift+Enter | one box, the paperclip and send inside; the paperclip appears only when the site switches files on |
| Account block | bottom of the left sidebar, always visible | same, so Sign out never scrolls away; on a phone it sits at the bottom of the list screen |
| Not taken | assignment, private notes, teams, labels, macros, copilot, contact attributes, previous conversations panel | none of these reach a customer |

## Steps (each starts with a failing test; production only after "Утверждаю CHG-XXX")
0. Done: reference and internal folders moved inside `foyerdesk/` and git-ignored.
1. Done: tokens and bubble rules read from the Chatwoot source (table above).
2. Done: baseline in `foyerdesk-internal/baseline-ui-2026-11-25/` (screenshots, old CSS). Tests that depend on the table: signed-in list, unread dot, dark panel/table, phone table fit, the badge/table geometry test.
3. Done (palette part): replace the palette in `foyerdesk.css` with the Chatwoot light and dark variables. Test: computed colours of bubble, badge, text in both schemes.
4. Done (colours, radii, tail corner; avatar, tick and status pills remain): own right in `solid-blue`, support left in `slate-4` with avatar, radii as Chatwoot, time and tick under the bubble, status pills. Tests: roles, alignment, contrast (AA), pills for resolved and reopened only.
5. Done: list rows replace the table: avatar, subject, preview, relative time, unread badge, status. Tabs with counts. Tests: row content, badge 9+, counts, keyboard and screen reader names.
6. Done (tab counts deferred, see UI_SOURCE_MAP.md): desktop split view (list and conversation side by side), mobile stack (list, then conversation, Back). Tests: widths 360, 768, 1024, 1280, zoom 150%, no page jump when a topic opens.
7. Done (2026-11-25, corrected): the account block is at the bottom of the left sidebar, as in Chatwoot (`Sidebar.vue`, `SidebarProfileMenu.vue`): avatar, name, email, "Signed in via X", Sign out. The earlier decision to keep it at the top ("cosmetic, not planned") was wrong: the owner's requirement is an app that looks like the Chatwoot dashboard, and a floating block at the top is the first thing that breaks that. Test: `test/layout.spec.mjs` (block at the bottom left, in view at every scroll position, phone layout).
7a. Done: the application frame. The portal fills the whole window with its own background (`.fd` fixed, `inset:0`), so the visitor feels they entered an application, not a block inside a website. Sidebar 200 px, list column 340 px, conversation takes the rest (`sidebar/provider.js`, `ChatList.vue`, `Dashboard.vue`). On a phone one screen at a time: the list (with brand, New topic and the account block), then a topic or the new-topic form full screen with Back. The page behind is made inert while the portal is open and restored on `destroy()`. Option `homeUrl` adds a "Back to site" link.
8. Done (composer from the widget `ChatInputWrap.vue`, icon from `dashboard-icons.json`): composer as Chatwoot (single box, send inside). New topic as a panel in the same layout.
9. Done (screenshots and demo.gif regenerated 2026-11-25): rewritten table-dependent tests, 12 axe-core accessibility checks (list, conversation, new topic; light and dark), the rest of new screenshots (light, dark, desktop, mobile) for `docs/screenshots`, accessibility pass, `npm test` green.
10. Copy the module to the Lavatti site, CHG with rollback, approval, deploy, live check by the owner.
Steps 3 to 9 change only `packages/ui` and its tests.

---

# Earlier plan (v1, kept for history)

# Screens (packages/ui): plan

Decisions (2026-11-24): several topics per customer; the support page with a side panel (account, topics, Sign out) and a conversation with its own scroll; design follows DelvyG (list of topics as a table with status badges, create form, ticket card) and FreeScout (short "recent topics" list in the side panel with "View all N", tabs with paging); English only, one dictionary file per language; attachments off; statuses Open, Pending, Resolved.

Technology: plain browser modules, no framework, no React. One call, `mountFoyerdesk(element, options)`, draws everything; an Astro page only holds the element and loads the script and the stylesheet. All text goes in with `textContent`, never as HTML (DelvyG's XSS in `ticket.ejs` is the case this avoids). The same module works on the old Vite site and on Astro.

| Screen | Route (hash) | Data |
|---|---|---|
| Guest: one Sign in button, reason notice (signed out / session ended) | none | `/api/support/session` 401 |
| Side panel: account card (name, email, sign-in method), New topic, Recent topics (5, unread dot), View all, Sign out, unread badge | always | session, topics page 1 |
| Topics | `#/` and `#/resolved` | `GET /api/support/topics?tab=&page=` |
| New topic | `#/new` | `POST /api/support/topics` |
| Topic | `#/topic/{id}` | `GET/POST /api/support/topics/{id}/messages`, resolve, reopen |

Live: socket `/api/support/stream` sends `changed` or `changed:<id>`; the page refreshes the list and the open topic. With the socket open one safety check every 5 minutes; without it every 20 s while the tab is visible; nothing for a guest or a hidden tab.
Languages: add `src/i18n/<code>.json` and register it in `src/i18n/index.js`; a test fails if any key is missing or extra compared with `en.json`.

Tests (Playwright on a static harness page with the API mocked to the Worker's contract): guest, list with tabs and paging, new topic (subject optional, repeat uses one request id), topic view (own scroll, newest message shown, resolve and reopen), unread dot and badge, push refresh, no timers for a guest or a hidden tab, text injected as `<img onerror>` stays text, sign out, session end, language parity. Then the same screens against the real Worker (P2b) once a v4 page can host them.


## Why the frame was missed (2026-11-25, recorded so it is not repeated)
1. Only the components were read (card, bubbles, tabs, composer), not the frame (`Sidebar.vue`, `Dashboard.vue`, `ChatList.vue`). Parts matched; the whole did not.
2. The parity tests compared colours only, never geometry, so a layout that looked nothing like Chatwoot passed.
3. The block at the bottom left was ruled "cosmetic" against the owner's intent, and the rule that the portal is a Chatwoot-style application was not applied to the frame.
4. Screenshots of our own mock-ups were reviewed, never side by side with the live Chatwoot dashboard.
Countermeasures: `layout.spec.mjs` checks geometry (200 / 340 / rest, account block bottom left, phone one screen at a time, background page inert); every frame element has a row in UI_SOURCE_MAP.md; a screenshot of the live Chatwoot dashboard is compared with the portal before any release.


## Gaps against the Chatwoot dashboard, status 2026-12-07
Done: application frame, colours, accent, avatar colours, composer, tabs, topic header, dark theme that follows the system with a choice in the menu, profile menu, tab icon, long brand names.
Open (checked against `foyerdesk-references/chatwoot-v4.20.1`, none started): keyboard shortcuts dialog (`SidebarProfileMenu` item), collapsible sidebar (`isCollapsed`), unread count in the tab title is done but not in the favicon, right-to-left languages, more interface languages than English, ~~attachments~~ (done), ~~CSAT~~ (done 2026-12-07).

## Connection notice and languages (2026-12-07)

Chatwoot's dashboard shows a banner when the network or the live connection drops (`components/NetworkNotification.vue`: Offline with a Refresh button, Reconnecting…, Reconnected for 2 s, and `BaseActionCableConnector` retries without limit). The portal does the same: a notice at the top ("Offline" from the browser's `offline` event, "Reconnecting…" when the live connection (WebSocket) closes, "Reconnected" for 2 s), and the live connection is retried for as long as the person is signed in (wait grows to a minute; `online` retries at once). While it is down the portal checks for news every 20 s, as before. Tests: `test/network.spec.mjs`.

Languages: `en` and `ru`. `lang: "auto"` picks the saved choice, then the browser's languages, then English; the account menu has Language (Browser language, English, Русский). A fixed `lang` has no choice. Tests: `test/language.spec.mjs`, key parity in `test/i18n.test.mjs`.

## Status action and attachment rules (2026-12-07)
Audit of the topic header against the dashboard's `ResolveAction.vue` / `components-next/button/Button.vue`: the action used a 40 px white ghost button that had the colour of the page in the dark theme, so it did not read as a button. It is now the dashboard's slate solid Button, size sm: 32 px high, 14 px text, fill `button-color` (white; `#2a2b33` in the dark theme), a visible outline, the shadow, and an icon (check for "Mark as resolved", rotate for "Reopen"). The accepted files (count, size, types) are said under the reply box and in the new topic form. Tests: `status-action.spec.mjs`; parity test traces `--fd-button` to Chatwoot's `button-color` and lists the hover and the outline as deviations with their reasons.

## Satisfaction rating (2026-12-07)
Source: `survey/components/Rating.vue` and `CsatSurveyService` of Chatwoot 4.20.1. Chatwoot adds the "please rate" message by itself when the inbox has the survey on; the page does not send it.
- Worker: `ratingOf` reads `GET /public/api/v1/csat_survey/{uuid}` for a resolved topic and adds `topic.rating = { value, feedback, locked }` to the messages answer (nothing when there is no survey). `POST /api/support/topics/{id}/rating` (`{ rating: 1..5, feedback }`, same Origin rule, owner check, write limit) answers it with `PATCH`. The uuid never leaves the Worker. Errors: `invalid_rating` and `feedback_too_long` 400, `rating_unavailable` and `rating_locked` 409.
- Page: a card above the composer under a closed topic: five stars, an optional comment of up to 500 characters, Send. An earlier answer is shown and may be changed until Chatwoot locks it (14 calendar days); a locked unanswered survey shows nothing. The card is rebuilt only when the answer changes, so typing is never lost. English and Russian.
- Tests: Worker unit (`ratingState`, `validateRating`), acceptance (ownership, bad values, lock, uuid not exposed, token never sent to the public address), UI `rating.spec.mjs` (18, with axe in light and dark).
