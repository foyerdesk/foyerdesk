# Releasing and keeping sites in step

FoyerDesk is one code base used by several sites (Artanovskaya, Lavatti). Each site is a separate deployment, so a site falls behind unless somebody deploys it. The version shown under the name at the top left of every screen (`FoyerDesk 0.2.0`) is how anyone sees it.

## Rules

1. **Every change that reaches a customer raises the version.** Patch (0.2.1) for a fix, minor (0.3.0) for a feature. One version, three places that must be equal: `packages/ui/src/version.js`, the `version` of the root `package.json`, and of `packages/ui` and `packages/worker`. A test (`version.spec.mjs`) fails when `version.js` and the root package differ, or when `CHANGELOG.md` has no `## <version>` section.
2. **Write the CHANGELOG section first**: what the customer sees, what the site owner must set (new variables), what was verified.
3. **Tests before deploy**: `npm run test:unit -w packages/worker`, `npm run test:acceptance -w packages/worker`, `npx playwright test` in `packages/ui`. For a change that touches Chatwoot calls also `npm run test:live -w packages/worker` (see `docs/COMPATIBILITY.md`).
4. **Push to GitHub, then deploy every site that is meant to follow**, in the same working session. A site that is deliberately kept back is named in the table below with the reason.
5. **Check the result**: `node scripts/site-versions.mjs https://portal.artanovskaya.com https://lavatti.com`. Exit 0 means all sites serve this version. A site that shows `-` is older than 0.2.0 (it has no version file).
6. **A Chatwoot update** is a release event of its own: follow `docs/COMPATIBILITY.md` before the sites rely on it.
7. Production deploys, DNS changes and moves of data need the owner's written approval ("Утверждаю CHG-xxx") for that change.

## After the push

Look at GitHub, not only at the local tests: `gh run list --repo foyerdesk/foyerdesk --workflow CI --branch main --limit 3` must show success. A red build is fixed before the next piece of work (on 2026-12-07 CI was red for two days on a race in two tests and nobody looked). Dependabot pull requests are merged one at a time, each after a green build on top of the current `main`.

## Sites

| Site | Deploy | Follows | Notes |
|---|---|---|---|
| portal.artanovskaya.com | `deploy/portal/build.sh` and `wrangler deploy` in the Artanovskaya site repository | always the newest | version 0.2.0 on 2026-12-07 |
| lavatti.com/support | Two parts. The Worker `lavatti-web-support`: `wrangler deploy` with `infrastructure/foyerdesk-deploy/wrangler.lavatti.jsonc` of the Lavatti project. The screens: copy `packages/ui/src` into `src/lib/foyerdesk` of the Lavatti project (see its README), `npm run build` and `npm test` in its `src/`, then `npm run deploy` (Cloudflare Pages `lavatti-traffic`) | follows the newest | 0.2.1 on 2026-12-07. The site is a bundled app: it has no `version.js` file, so `site-versions.mjs` shows `-` for it; read the version under the name at the top left, or search the served bundle for `FoyerDesk "` |
