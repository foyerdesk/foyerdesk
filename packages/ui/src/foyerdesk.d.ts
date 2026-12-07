export interface FoyerdeskOptions {
  /** Interface language: a code ("en", "ru") or "auto" to follow the person's saved choice, then the browser languages, then English. With "auto" the account menu offers a language choice. Default "en". */
  lang?: string;
  apiBase?: string;
  authBase?: string;
  loginUrl?: string;
  brand?: string;
  /** Logo in the top left, an https address or a path on the same site ("/logo.png"). Anything else is ignored. Without it the FoyerDesk mark is shown and links to the project. */
  logoUrl?: string;
  /** Where the logo links to (https or a path). Defaults to homeUrl. */
  logoHref?: string;
  /** Address of the site the portal belongs to. When set, the person's block has a "Back to site" link (the portal fills the window and hides the site's own menu). */
  homeUrl?: string;
  /** The site's brand colour, "#rrggbb". Anything else is ignored. Text on it stays readable in both themes. */
  accent?: string;
  /** Colour scheme before the person chooses one in the account menu: "auto" (default, follows the system like the Chatwoot dashboard), "light", "dark", or "host" when the site manages the "dark" class itself and the portal must not touch it. */
  theme?: "auto" | "light" | "dark" | "host";
  /** Tab icon, an https address or a path on the same site. Used only when the page has no icon of its own; without it the FoyerDesk mark that ships with the UI is used. */
  iconUrl?: string;
  /** 1 (default) or 2: use 2 when the host page already has its own h1. */
  headingLevel?: 1 | 2;
}
export function mountFoyerdesk(root: HTMLElement, options?: FoyerdeskOptions): { destroy(): void };
