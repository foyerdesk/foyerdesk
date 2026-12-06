# Branding (for the site owner)

Foyerdesk has three audiences and each has its own surface:

| Who | Where they work | What they can change |
|---|---|---|
| **Site owner** (installs and brands the portal) | the page that mounts Foyerdesk, the Worker settings, this documentation | name, accent colour, language, heading level, the CSS variables below |
| **Operator** (answers customers) | the Chatwoot Dashboard, never Foyerdesk | everything about conversations; not the portal's look |
| **Customer** | the portal screens | nothing: no theme, colour or language switches; they see the owner's choices |

Chatwoot works the same way: the owner sets the "widget colour" and texts in the inbox settings, and customers see the result.

## Options of `mountFoyerdesk(element, options)`
| Option | Meaning |
|---|---|
| `brand` | Name shown as the heading of the portal. Default: the dictionary word "Support" |
| `accent` | Your brand colour as `#rrggbb`. Anything else is ignored. See below |
| `logoUrl` | Logo in the top left: an https address or a path on your site (`/logo.png`). Anything else is ignored and the FoyerDesk mark stays. **Open today: see [EDITIONS.md](EDITIONS.md); it is planned to become a paid-edition option** |
| `logoHref` | Where the logo links to (https or a path); defaults to `homeUrl`. Without `logoUrl` the FoyerDesk mark links to the project |
| `lang` | Dictionary to use (`en` today); see `docs/configuration.md` |
| `headingLevel` | `2` when your page already has its own `h1` |

## The accent colour
Set one colour. Foyerdesk derives the button, the customer's message bubble, the links, the active tab and the focus ring from it, for the light and the dark theme, and moves each value until it is readable: text on the button 4.5:1, links and the active tab 4.5:1, underline and focus ring 3:1 (WCAG 2.x). A very light colour (yellow) gets dark text; a very dark colour is lifted on the dark theme. You cannot make the portal unreadable by choosing a colour. The result is checked by `test/accent.test.mjs` (3,000 random colours) and `test/branding.spec.mjs` (five colours, both themes, axe accessibility rules). This is the same idea as Chatwoot's `adjustColorForContrast` (`shared/helpers/colorHelper.js`).

```js
mountFoyerdesk(document.getElementById("support"), { brand: "Acme support", accent: "#e11d48" });
```

## CSS variables (advanced)
The colours are CSS variables on `.fd` (and `.dark .fd` for the dark theme). They hold Chatwoot's own values (see `UI_SOURCE_MAP.md`). Overriding them is allowed but then **you** are responsible for contrast. Stable: `--fd-radius`. Not promised stable: all colour variables; prefer `accent`. The dark theme turns on when your page puts the class `dark` on `<html>`, or `data-theme="dark"` on the Foyerdesk element.

## Not available yet (planned, see ROADMAP.md)
A live preview page for owners (Chatwoot has one in the inbox settings), and a font option.
