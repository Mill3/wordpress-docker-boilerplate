---
name: css-selector-compaction
description: Use when a Mill3 WP theme is near launch and its production CSS (app_style, acf_preview_style, editor_style) should be made smaller without changing any rendering, or when asked to "compact", "lighten" or "optimise" compiled CSS, fold repeated SCSS selector lists into :is(), or check that PurgeCSS/cssnano output is unchanged after an SCSS refactor.
---

# CSS selector compaction

Sass emits a full copy of the parent chain for each selector in a list (`&.--a, &.--b`, `&:hover, &:focus`,
`#{$self}__x, #{$self}__y`). Folding these lists into `:is()` makes the compiled CSS smaller and leaves
rendering unchanged, as long as every fold keeps specificity the same. A typical project saves 10–15 KB on `app_style`.

**Core rule:** a change is done only when `compare-css.cjs` reports `OK: equivalent` between a production build from
before the change and one from after it. Being sure a change is "obviously safe" doesn't count. PurgeCSS and specificity break things silently.

## Setup

1. Resolve the theme root. Find the project root (it holds `docker-compose.yml` and `.env`), read `THEME_NAME` from `.env`
   (or `.env.sample`), and use `wp-content/themes/${THEME_NAME}`. Run every command below from that folder.
2. `SK=<path to this skill>/scripts`. Use the scratchpad for builds, never `dist/`.
3. Check `.postcssrc.mjs`. PurgeCSS `safelist.standard` must contain `/^:/`. Without it, PurgeCSS 7 strips any
   pseudo-class-only argument inside `:is()`/`:where()`, so `.a:is(:hover, .b)` becomes `.a:is(.b)`. Add it if it is missing
   (alone it changes no output), with a comment explaining why.
4. Note the `safelist.deep` prefixes (gform, gfield, swiper, hsfc…). They become `EXCL`, for example `'gform|gfield|swiper|hsfc|hs-'`.
5. Baseline: `bash $SK/build-css.sh $SCRATCH/base`. This builds every `DISTRIBUTION` (default `theme admin`) in production mode.

## Loop: one folder at a time

Work through `src/scss/` folder by folder (ui → commons, including `mixins/` → modules → page-builder → post-type…). After each
folder, report the results and **ask before starting the next folder**, so the user can commit in between.

1. **Automatic folds:**
   `python3 $SK/fold-selectors.py --exclude="$EXCL" $(find src/scss/<folder> -name '*.scss')`. This is a dry run.
   Read the diff, then run it again with `--write`. It only folds lists where every item has the same shape, so specificity can't change.
2. **Manual candidates:** `node $SK/find-candidates.cjs $SCRATCH/base/theme/assets/app_style-*.css --exclude="$EXCL"`.
   This lists compiled rules with equal specificity, no pseudo-elements and ≥ 25 B estimated savings. Grep the SCSS for each one and fold
   it by hand only if it fits the rules below. Skip anything that needs restructuring for less than ~50 B.
3. **Verify:** `bash $SK/build-css.sh $SCRATCH/<folder>` then `node $SK/compare-css.cjs $SCRATCH/base $SCRATCH/<folder>`.
   - `MISSING (purged?)`: PurgeCSS dropped a selector. Revert that fold (see the safelist traps below).
   - `CHANGED` / `ADDED`: the fold isn't equivalent. Revert it.
   - `SPECIFICITY`: an expanded selector weighs more inside `:is()` than it did alone. Split it out (see the example below).
   - Repeat until you get `OK: equivalent`. That build becomes the next `base`.
4. **Report:** a table of before/after bytes per CSS file, the files changed, what you skipped and why, and the verification line.

## What may go in `:is()`

| Fold | OK? | Why |
|---|---|---|
| `&.--a, &.--b` → `&:is(.--a, .--b)` | ✅ | same weight |
| `&:hover, &:focus` → `&:is(:hover, :focus)` | ✅ | needs `/^:/` safelist |
| `#{$self}__a, #{$self}__b` → `:is(#{$self}__a, #{$self}__b)` | ✅ | `&__x` can't go inside `:is()`; use `#{$self}` |
| `a, button` → `:is(a, button)` | ✅ | both are type selectors |
| `:nth-child(1), :nth-child(3)` | ✅ | |
| `.x, .y > li > a` | ❌ | 0,1,0 vs 0,1,2: `:is()` raises `.x` to 0,1,2 |
| `:hover, :has(.x[aria-hidden])` | ❌ | `:has()` weighs as its argument (0,2,0) |
| `.fb-video, iframe` | ❌ | class vs type |
| anything with `::before`, `:after`, `::placeholder`, `::marker` | ❌ | pseudo-elements are invalid in `:is()` and kill the rule |
| any list inside a third-party parent (`.gform_wrapper …`, `.swiper …`) | ❌ | the `deep` safelist doesn't protect selectors inside `:is()`, so PurgeCSS removes them |
| `&__a, &__b` at the block root | ❌ | Sass can't express it; `:is(#{$self}__a…)` changes nothing at root |
| `:not(.a):not(.b)` → `:not(.a, .b)` | ❌ | lowers specificity |

If a list mixes weights, fold only the items that weigh the same and keep the others as a separate selector in the same rule:

```scss
// ❌ nav link (0,1,2) raises every class (0,1,0) inside :is()
.inverted & :is(#{$self}__logo, #{$self}__burger, #{$self}__nav > ul > li > a) { color: white; }

// ✅ same output size give or take a few bytes, exact original specificity
.inverted & {
  :is(#{$self}__logo, #{$self}__burger),
  #{$self}__nav > ul > li > a { color: white; }
}
```

## Common mistakes

- **Trusting the dev build.** PurgeCSS and cssnano only run in production. Always compare with `build-css.sh` output.
- **Comparing only the theme bundle.** `admin` (acf_preview_style, editor_style) imports the same SCSS. Build and compare both.
- **Reading cssnano output literally.** It rewrites `:nth-child(1)` as `:first-child`, sorts selectors and merges rules. `compare-css.cjs` normalises this. Hand diffs don't.
- **Folding lists that contain comments or interpolation other than `#{$self}`.** `fold-selectors.py` skips them. Do the same by hand.
- **Batching folders.** Do one folder, verify it, report, then wait. A purge regression is easier to find in a small diff.
- **Committing.** Leave commits to the user unless they ask you to commit.

## Scripts

| Script | Does |
|---|---|
| `build-css.sh <out> [dists…]` | production `vite build` per `DISTRIBUTION` into `<out>/<dist>` |
| `fold-selectors.py [--write] [--exclude=RE] files…` | safe automatic folds (shapes A/B/C/D, see its docstring); skips files that match `--exclude` |
| `find-candidates.cjs <css> [--min=25] [--exclude=RE]` | lists equal-specificity selector lists worth folding by hand |
| `compare-css.cjs <before> <after>` | expands `:is()`, compares declarations per at-rule + selector, flags purged, added and specificity changes. Exits 1 on any problem |

They need `postcss` and `postcss-selector-parser` in the theme's `node_modules` (both come with the Vite/PurgeCSS stack).
