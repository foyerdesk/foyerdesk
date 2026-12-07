# Free and paid edition, the site owner's side, the MVP (plan, not built)

Status 2026-11-25. **Owner's direction, recorded as given:** FoyerDesk is a commercial product that can grow, built the way Chatwoot is. There are two kinds of users: the **customers** of a site, and the **site owner** who installs and brands the portal. There is a free edition and a paid edition. **Nothing of the editions or the protection is designed yet; this file lists what is decided, what is built, and what must be answered before anything is built.**

## Decided by the owner
| Topic | Decision |
|---|---|
| Free edition, top-left logo | The FoyerDesk mark (`assets/brand/icon.svg`). It links to the project (GitHub or the project site). Free users cannot change it. |
| Paid edition | The owner of the site puts their own branding there and gets more functions. The functions are not yet defined. |
| Protection of the paid features | Not designed. |
| Site owner's view | The owner configures their side (inside Chatwoot and in the portal's settings). Where the owner sees and changes the settings of the FoyerDesk project is not designed. |
| Lavatti's MVP site | The Lavatti site is an MVP. The portal's place in it (same page, not a new page) has no logic or proof yet. |

## Built today (2026-11-25)
- The top-left slot exists: the built-in FoyerDesk mark linking to `https://github.com/foyerdesk/foyerdesk` by default; options `logoUrl` and `logoHref` replace it (an https address or a path on the same site; `javascript:`, `data:`, `http:` and `//host` are refused). Tests: `packages/ui/test/layout.spec.mjs` (three logo tests).
- Lavatti sets `logoUrl: "/images/support-mark.webp"` (the mark from the Chatwoot brand folder, `logo_thumbnail.svg` points to it with a relative path that cannot load as an image).
- **There is no gate.** Anyone who installs the code can set `logoUrl`, or edit the code. So "free users cannot change the logo" is **not true yet**.

## What the facts allow
| Fact | Source | Consequence |
|---|---|---|
| FoyerDesk is Apache-2.0 | `LICENSE` | Anyone may modify and redistribute the code, including removing the logo. The licence cannot force the logo to stay; at most the `NOTICE` keeps the attribution and the name and logo can be protected as trademarks. |
| Chatwoot is MIT everywhere except `enterprise/`, which has its own `LICENSE` | `foyerdesk-references/chatwoot-v4.20.1/LICENSE` | Chatwoot's model is open core: a free core, and paid features in a separate directory under a proprietary licence. This is the reference the owner wants to follow. |
| The Worker is the only part that holds secrets and talks to Chatwoot | `docs/architecture.md` | A paid feature that must not be bypassed has to depend on something a self-hoster cannot edit (for example a service we run), not on a browser option. |

## Questions the owner must answer before design starts
1. **What does "cannot change the logo" protect?** The brand (trademark and a notice are enough), or technically any change (then the free edition must be a service we host, or the core must carry a signed licence check)?
2. **Who runs the Worker for a paying customer:** the customer in their own Cloudflare account (self-hosted), or us (hosted)? Enforcement is possible only in the second case, or with a licence key checked by a service of ours.
3. **Which functions are paid?** Candidates already listed in `ROADMAP.md`: custom logo and accent, attachments, more languages, e-mail notifications of replies, CSAT, several inboxes. Which of them, and which stay free?
4. **Which licence for the paid part:** a separate directory under a proprietary licence like Chatwoot's `enterprise/`, or a source-available licence for the whole repository?
5. **Where does the site owner configure the portal?** Options to evaluate: the existing options and Worker variables only (documented, no screen); a settings page in the portal for an owner role; Chatwoot's own inbox settings as the source. Chatwoot's web-widget settings (colour, name) belong to the web-widget channel and the portal uses the API channel, so this is not assumed to work.

## Work items (each starts with a proof, not with code)
| # | Item | Proof needed first |
|---|---|---|
| E1 | Edition model and licence | Answers to 1 to 4; a comparison of Chatwoot, Plausible, Cal.com and similar open-core projects (licence, what is paid, how it is enforced) |
| E2 | Protection design | A threat model: who may bypass, how, at what cost; one enforcement option proved in a test that tries to bypass it |
| E3 | Owner's settings and documentation | Answer to 5; documentation written as Chatwoot documents its settings |
| E4 | Portal in the MVP site: same page, not a new page | Evidence for the choice (how Chatwoot, Intercom and Zendesk open support; usability research), then a test on the live site: menu entry, back button, deep link `#/topic/<id>`, return after sign-in |
| E5 | Free-edition behaviour of the logo | Follows E1 and E2; until then the option stays open and is documented as such |
