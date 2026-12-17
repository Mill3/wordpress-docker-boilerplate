---
name: wp-activate-site-video
description: Use when a Mill3 WP theme needs its full-screen video overlay (site-video) turned on, or when asked to "activate", "enable" or "turn on" site-video, or when links to on-site .mp4/.webm files, data-site-video-url or data-site-video-oembed buttons do nothing.
---

# Activate site-video in a Mill3 WP theme

`site-video` is a full-screen overlay that plays a local video or an oEmbed iframe. It ships disabled: the template include and
the SCSS are commented out, and its JS is kept out of the shared bundle. Activating it means uncommenting two lines and moving the JS into the shared bundle.
The JS code itself needs no change.

## Setup

Resolve the theme root: find the project root (it holds `docker-compose.yml` and `.env`), read `THEME_NAME` from `.env`
(or `.env.sample`), and work in `wp-content/themes/${THEME_NAME}`.

## Changes (exactly these)

| # | File | Change |
|---|---|---|
| 1 | `templates/base.twig` | `{# {% include 'site-video.twig' %} #}` → `{% include 'site-video.twig' %}`. Leave it where it is, outside `[data-windmill="wrapper"]`. |
| 2 | `src/scss/ui/index.scss` | `//@use "site-video";` → `@use "site-video";` |
| 3 | `vite.config.js` | Add `"ui/site-video"` to `bundle_files`, with the other `ui/*` entries. Once included, `data-ui="site-video"` is in every page, so a lazy chunk only adds a request after the app boots. |

If a line is already uncommented, or doesn't exist in this theme, say so and don't invent an equivalent.

## Already handled: leave these alone

- **`ui/index.dom-controller.js`.** It is only for themes using `WindmillDomController`. If `App.js` uses `WindmillChunks` with
  `import.meta.glob('./ui/**/index.js')`, skip it.
- **Triggers already exist**, so you don't need to add JS:
  - `partial/links-nav.twig` adds `data-site-video-url` to links pointing to a `.mp4`/`.webm` hosted on the site;
  - any element with `data-site-video-url="<video url>"` or `data-site-video-oembed="<iframe html>"` opens the overlay on click;
  - from JS: `EMITTER.emit('SiteVideo.play', url)`, `EMITTER.emit('SiteVideo.oembed', html)` and `EMITTER.emit('SiteVideo.stop')`.
- **PurgeCSS.** The `site-video__*` classes are in `site-video.twig`, and the JS state classes (`--js-animate-in` / `--js-animate-out`)
  match the `/^--/` safelist, so no safelist change is needed.

## Verify

1. `npm run build`, then check the `app-shared.bundle` sourcemap `sources`: it includes `ui/site-video`, and
   `dist/theme/.vite/manifest.json` has no separate `ui-site-video-*.js` chunk left. Grep the built `app_style-*.css` for `.site-video__container`.
2. In the browser, with no console errors: `.site-video[data-ui="site-video"]` is in the page, and a trigger (or
   `EMITTER.emit('SiteVideo.play', '<on-site .mp4 url>')`) opens the overlay. It plays the video, stops page scrolling and pauses
   other videos. The close button and Escape close it and bring scrolling back.
3. Repeat step 2 after a windmill page transition, with a trigger that sits in the new page.

In the Vite dev server, to drive the app from the console, `import()` the module URL the page actually loaded (read it from
`performance.getEntriesByType('resource')`: after HMR it ends in `?t=…`). Without it you get a second instance. `bundle_files` only
applies to `npm run build`, so check chunk placement in the build, not in dev.

## Report to the user

List the three files changed. Mention which triggers already exist on the site: grep templates and content for
`data-site-video-url`, `data-site-video-oembed` and links to on-site `.mp4`/`.webm` files. If there are none, the overlay will never open.
