---
name: wp-activate-gdpr
description: Use when a client has approved the Mill3 GDPR / cookie-consent solution and it must be turned on in a Mill3 WP theme, or when asked to "activate", "enable" or "turn on" GDPR, the cookie banner, the consent panel or the footer "Cookies preferences" button.
---

# Activate GDPR in a Mill3 WP theme

GDPR ships disabled in every Mill3 WP theme: the template include, the SCSS and the footer button are commented out, and the JS
is kept out of the shared bundle. It is fully built otherwise. Activating it means uncommenting three things in the theme, moving
the JS into the shared bundle, plus one CMS setting that the user does. The JS code itself needs no change.

## Setup

Resolve the theme root: find the project root (it holds `docker-compose.yml` and `.env`), read `THEME_NAME` from `.env`
(or `.env.sample`), and work in `wp-content/themes/${THEME_NAME}`.

## Changes (exactly these)

| # | File | Change |
|---|---|---|
| 1 | `templates/base.twig` | Uncomment `{% include 'gdpr.twig' with {'site': site, 'options': options} only %}`. Leave it where it is: it must stay **outside** `[data-windmill="wrapper"]`. |
| 2 | `src/scss/ui/index.scss` | `//@use "gdpr";` → `@use "gdpr";` |
| 3 | `templates/site-footer.twig` | Uncomment the `{# {% if gdpr.active %} … site-footer__toggleGDPR … {% endif %} #}` block (the "Cookies preferences" button). |
| 4 | `vite.config.js` | Add `"core/gdpr"`, `"ui/gdpr"` and `"js-cookie"` to `bundle_files` (next to the other `core/*`, `ui/*` and package entries). Once active, the panel is in every page, so a lazy chunk only adds a request waterfall (app → `ui-gdpr` → shared `gdpr` chunk). |
| 5 | WP admin → Theme options → GDPR | **The user does this, not you**: turn on `active` and fill in title, intro and the necessary / analytics / ads texts in every language. The panel renders only when `options.gdpr.active` is true. |

If a line in the table is already uncommented, or doesn't exist in this theme, say so and don't invent an equivalent.

**Footer button placement (change 3):** the footer is redesigned per project, so the commented block is often stale. It may sit
outside `<footer>`, or use classes (`site-footer__gdpr`, `site-footer__toggleGDPR`) that the current `_site-footer.scss` no longer
styles. If so, don't move or restyle it on your own: the button's place and look come from the project's GDPR design in Figma. Report
where the block is and what's missing, and ask the user where it goes. The button works wherever it ends up, as long as it keeps `aria-controls="gdpr"`.

## Already handled: leave these alone

- **The footer button and any other opener.** `ui/gdpr`'s `start()` binds a click on **every** `[aria-controls="gdpr"]` in the
  document, and windmill re-runs `stop()`/`start()` on each page transition, so buttons in new pages work too. Don't write JS in
  `ui/site-footer` for it, and don't touch the footer's `data-ui`. To open it from elsewhere, give an element `aria-controls="gdpr"`
  or call `EMITTER.emit('GDPR.open')`.
- **Other `ui/gdpr` imports** (`utils/dom`, `utils/listener`, `utils/resize`, `components/Accordion`). Add only the three entries of
  change 4; whatever the build leaves out of the shared bundle is reported in Verify, not fixed by adding more entries.
- **`ui/index.dom-controller.js`.** The header comment in `gdpr.twig` says to uncomment GDPR there. That only applies to themes using
  `WindmillDomController`. If `App.js` uses `WindmillChunks` with `import.meta.glob('./ui/**/index.js')`, skip it.
- **PurgeCSS.** `gdpr__*` classes are in `gdpr.twig` and JS state classes match the `/^--/` safelist, so no safelist change is needed.

## Verify

1. `npm run build`, then check the `app-shared.bundle` sourcemap `sources`: it includes `ui/gdpr`, `core/gdpr` and `js-cookie`, and
   `dist/theme/.vite/manifest.json` has no separate `ui-gdpr-*.js` or `gdpr-*.js` chunk left. Grep the built `app_style-*.css`
   for `.gdpr__container`.
2. With the CMS option on, in a private window (no consent cookies): the panel opens by itself, no extra gdpr JS file is requested, and there are no console errors.
3. Try Accept all, Reject all, and Customize + Save. Each one closes the panel and sets the `consent_analytics`, `consent_ads`,
   `consent_status=closed` and `consent_user_id` cookies; reloading keeps the panel closed. Accepting pushes `consent_submit` to `window.dataLayer`.
4. After a windmill page transition, the footer "Cookies preferences" button reopens the panel.

In the Vite dev server, to drive the app from the console, `import()` the module URL the page actually loaded (read it from
`performance.getEntriesByType('resource')`: after HMR it ends in `?t=…`). Without it you get a second instance. `bundle_files` only
applies to `npm run build`, so check chunk placement in the build, not in dev.

## Report to the user

Mention the trade-off of change 4: if the client later turns the CMS option off, the GDPR JS stays in the shared bundle and
`core/gdpr` still runs on every page (it reads the consent cookies and pushes `consent_submit` to `dataLayer` only if consent was
given before). To fully deactivate, revert all the changes above, `bundle_files` included.

List the four theme files changed. Remind the user to:
- turn on the CMS option and fill in its texts;
- check that the client's GTM container waits for `consent_submit` / the consent state (the theme only pushes the event).
