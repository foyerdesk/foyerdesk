# Branding (for the site owner)

Foyerdesk has three audiences and each has its own surface:

| Who | Where they work | What they can change |
|---|---|---|
| **Site owner** (installs and brands the portal) | the page that mounts Foyerdesk, the Worker settings, this documentation | name, accent colour, language, heading level, the CSS variables below |
| **Operator** (answers customers) | the Chatwoot Dashboard, never Foyerdesk | everything about conversations; not the portal's look |
| **Customer** | the portal screens | Appearance (Light, Dark, System) and, when the owner sets `lang: "auto"`, Language; colours and logo are the owner's |

Chatwoot works the same way: the owner sets the "widget colour" and texts in the inbox settings, and customers see the result.

## Options of `mountFoyerdesk(element, options)`
| Option | Meaning |
|---|---|
| `brand` | Name shown as the heading of the portal. Default: the dictionary word "Support" |
| `accent` | Your brand colour as `#rrggbb`. Anything else is ignored. See below |
| `logoUrl` | Logo in the top left: an https address or a path on your site (`/logo.png`). Anything else is ignored and the FoyerDesk mark stays. **Open today: see [EDITIONS.md](EDITIONS.md); it is planned to become a paid-edition option** |
| `logoHref` | Where the logo links to (https or a path); defaults to `homeUrl`. Without `logoUrl` the FoyerDesk mark links to the project |
| `lang` | Interface language: a code (`en`, `ru`) fixes it; `"auto"` follows the person's saved choice, then the browser's languages, then English, and adds a Language choice to the account menu (the choice is kept in `localStorage` key `fd-lang`). Default `en`. See `docs/configuration.md` |
| `headingLevel` | `2` when your page already has its own `h1` |

## The accent colour
Set one colour. Foyerdesk derives the button, the customer's message bubble, the links, the active tab and the focus ring from it, for the light and the dark theme, and moves each value until it is readable: text on the button 4.5:1, links and the active tab 4.5:1, underline and focus ring 3:1 (WCAG 2.x). A very light colour (yellow) gets dark text; a very dark colour is lifted on the dark theme. You cannot make the portal unreadable by choosing a colour. The result is checked by `test/accent.test.mjs` (3,000 random colours) and `test/branding.spec.mjs` (five colours, both themes, axe accessibility rules). This is the same idea as Chatwoot's `adjustColorForContrast` (`shared/helpers/colorHelper.js`).

```js
mountFoyerdesk(document.getElementById("support"), { brand: "Acme support", accent: "#e11d48" });
```

## CSS variables (advanced)
The colours are CSS variables on `.fd` (and `.dark .fd` for the dark theme). They hold Chatwoot's own values (see `UI_SOURCE_MAP.md`). Overriding them is allowed but then **you** are responsible for contrast. Stable: `--fd-radius`. Not promised stable: all colour variables; prefer `accent`. ## Light, dark and the system

Like the Chatwoot dashboard, the portal follows the operating system by default (`theme: "auto"`) and changes while it is open. The person can choose **Light**, **Dark** or **System** in the menu above their name (bottom left); the choice is kept in the browser (`localStorage`, key `fd-color-scheme`). The portal sets the class `dark` on `<body>` and `color-scheme` on `<html>`, the same as the dashboard.

`theme` sets only the starting scheme: `"auto"` (default), `"light"`, `"dark"`. Use `theme: "host"` when your page manages the `dark` class itself: the portal then leaves the class alone and the menu has no Appearance choice. Removing the portal (`destroy()`) restores the page.

## Tab icon

A page that already has its own icon keeps it. Otherwise the portal adds the FoyerDesk mark that ships next to the UI (`favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`; same origin, so a strict Content-Security-Policy allows it). Give your own with `iconUrl` (https or a path on your site). A data: address is not used because the Worker's policy would block it. For browsers that ask for `/favicon.ico` by name, put that file in your site root (the Artanovskaya build does this).

## Not available yet (planned, see ROADMAP.md)
A live preview page for owners (Chatwoot has one in the inbox settings), and a font option.
