export interface FoyerdeskOptions {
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
  /** 1 (default) or 2: use 2 when the host page already has its own h1. */
  headingLevel?: 1 | 2;
}
export function mountFoyerdesk(root: HTMLElement, options?: FoyerdeskOptions): { destroy(): void };
