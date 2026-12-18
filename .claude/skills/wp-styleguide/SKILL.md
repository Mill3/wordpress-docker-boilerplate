---
name: wp-styleguide
description: Use when building or regenerating the styleguide page of a Mill3 WordPress theme from a Figma design system — design tokens (colours, fonts, type scale), self-hosted @font-face, buttons, Gravity Forms inputs, and templates/page-styleguide.twig. Triggered by "build the styleguide", "/wp-styleguide", "tokens from Figma", or a Figma design-system / style-guide URL on a Mill3 theme.
argument-hint: <figma-url>
---

# /wp-styleguide — Figma design system → tokens, components, styleguide page

Takes a Figma design-system section and, in a Mill3 WP theme, writes the SCSS tokens, self-hosted fonts, button and input components, the `page-styleguide.twig` data, and a published `styleguide` page. Boilerplate styling is placeholder and may be replaced.

Lookup tables (naming, breakpoints, button catalog, GF markup, grid) live in `reference.md` next to this file. Read the section each phase points to. `reference.md` also records this project's Figma values, so it is written by the skill: in a fresh project it doesn't exist yet. Then read `reference.boilerplate.md` instead (same rules, with `«FILL: …»` markers), and create `reference.md` from it in Phase 2 ("Project reference"). Never edit `reference.boilerplate.md` for a project.

## Hard rules

- **No file writes before the user approves the manifest** (end of Phase 1).
- **Never commit.** Leave all changes in the working tree.
- **Never use the Google Fonts CDN and never download font files**, even for free families. Fonts come only from OTF/TTF files the user provides.
- **Never reproduce the Figma layout on the styleguide page.** Only add data and groups using the existing template conventions.
- **Only change what the manifest covers.** Never edit `_breakpoints.scss` (grid breakpoints, `$FIGMA_*_WIDTH`) or other boilerplate settings the manifest doesn't list.
- **Never delete a token key still referenced** in `src/` or `templates/`; alias it instead.
- Reuse existing maps, generators, partials and conventions. No semantic type classes, no new form partial, no data file.

## Setup

1. If no Figma URL was given, ask for one (a design-system / style-guide section). Extract `fileKey` and `nodeId` (`-` → `:`).
2. Resolve the theme root: project root = the directory with `docker-compose.yml` and `.env` (walk up from cwd). Read `THEME_NAME` from `.env` (fall back to `.env.sample`). Theme root = `wp-content/themes/${THEME_NAME}`. Read `LOCAL_PORT_WEB` from `.env` too.
3. Confirm these exist in the theme; if one is missing, stop and tell the user the theme isn't on the Mill3 boilerplate:
   - `templates/page-styleguide.twig`, `src/js/modules/styleguide/index.js`
   - `templates/partial/button.twig`, `src/scss/commons/_buttons.scss`, `src/scss/commons/_form.scss`, `src/scss/commons/_fonts.scss`
   - `src/scss/_lib/vars/_colors.scss`, `_typography.scss`, `_breakpoints.scss`, `src/scss/cssvars/index.scss`
   - `src/js/GridViewer.js` (dev grid overlay)
   - `fonts-convert.sh`
4. Follow the Figma MCP server's instructions: `create_session` first, and load the `figma:figma-design-to-code` skill before calling `get_design_context`. For this phase, use that skill only for how to call `get_design_context`; ignore its asset-download and code-writing steps.

## Phase 1 — Extract and checkpoint (read-only)

1. `get_metadata` on the node, only to list its top-level frames (it returns no text). `get_variable_defs` on the node. **Variables win over text typed on the canvas.** A unitless `letterSpacing` variable is a percent; confirm it against the canvas label. Also read the column grid of each page frame (Count, Gutter, Margin) with `reference.md` §7. If the design-system node has no page frames, ask the user for the section that holds the page designs.
2. Call `get_design_context` on each top-level frame. This is the source for every value; screenshots of the whole section are too small to read. Extract:
   - colour swatches and text colours → hex / rgba values
   - typefaces → family, weights, italic
   - type scale and responsive table → per style: weight, letter spacing, size/line height per Figma width
   - buttons → each type, its states (hover frames, disabled), the Specs table text; check `hasMotion` and call `get_motion_context` on animated nodes
   - inputs → states and specs
3. Read the theme's current state: `$colors`, `$font-family`, `$font-size`, `$line-height`, `$letter-spacing`, `$grid-breakpoints`, the `@font-face` blocks and font files in `src/fonts/`, the `style` whitelist in `partial/button.twig`, and whether `partial/pagination.twig` includes `partial/button.twig`.
4. Compute:
   - tokens with the naming rules (`reference.md` §1, §3, §4), translating French Figma names to English first
   - each type style's utility combo with the breakpoint algorithm (`reference.md` §2)
   - each Figma button's family and variation (`reference.md` §5)
   - type-style keys: kebab-case of the Figma style name (`Display / H1` → `display-h1`). Form text styles defined in Figma (label, input, helper) go in `type_styles` as single-size styles; components use them, and `stylings` doesn't list them.
   - `missing_families`: catalog families not shown in Figma (pagination included; if built, it's restyled per `reference.md` §5)
   - references for each boilerplate key, from the theme root with `git grep` (portable, unlike `grep --include`). Ignore `src/scss/_lib/` (vars, tests, doc comments). In `templates/page-styleguide.twig` only the data arrays get rewritten, so its markup (e.g. `color-secondary` on subtitles) still counts: check it separately with `git grep -nwE '<pattern>' -- templates/page-styleguide.twig` and ignore hits inside the `{% set … %}` arrays:
     `git grep -nwE '<pattern>' -- src templates ':!src/scss/_lib' ':!templates/page-styleguide.twig'` (`-w` instead of `\b`, which macOS git's `-E` mode doesn't support)
     Patterns: colour `<key>`; font size `fz-([a-z]+-)?<n>|font-size\(<n>\)`; line height `lh-([a-z]+-)?<k>|line-height\(<k>\)`; letter spacing `ls-([a-z]+-)?<k>`
   - `deletes`: boilerplate font files, `@font-face` blocks, and boilerplate token keys with no references
   - `aliases`: referenced boilerplate **colour** keys whose usage makes the role obvious (body text colour, accent) → the Figma token with that role. Its value becomes that token's value.
   - `legacy`: every other referenced boilerplate key (other colours, `fz`, `lh`, `ls`) keeps its **old value**, so unrelated components don't change. The user decides at the checkpoint whether to remap them.
   - `unmapped`: repeated visual patterns that aren't tokens, buttons or inputs (e.g. an eyebrow with a dot). Spec tables and state previews are documentation, not patterns.
5. Print the manifest in chat:

```yaml
colors:      { color-blue: "#…", … }
fonts:       { heading: { family: "…", weights: […], italic: false }, body: { … } }
grid:        # reference.md §7 — count → --default-column-count, gutter → --default-column-gap, margin → --container-fluid-margin
  xs:   { count: ?,  gutter: 20, margin: ? }   # 375 frame: no layout guide → ask
  md:   { count: 8,  gutter: 20, margin: 40 }
  xl:   { count: 12, gutter: 20, margin: 100 }
  xxxl: { count: 12, gutter: 20, margin: 160 }
type_styles:
  display-h1: { fw: 400, ls: -1.5%, xs: 40/42, md: 56/58, xl: 64/64, xxxl: 76/76, classes: "ff-heading fw-400 …" }
components:
  buttons:   [ { figma: "Primary", family: cta, variation: null }, … ]
  inputs:    { states: [default, focus, filled, error, disabled] }
missing_families: [ … ]
deletes:     [ … ]
aliases:     [ "color-secondary → color-blue", … ]
legacy:      [ "gray-400 (kept #cbd5e0, used in _gdpr.scss)", "fz-12 (kept, used in site-footer.twig)", … ]
unmapped:    [ … ]
unconfirmed: [ Figma values marked "Proposed" or similar ]
```

6. Ask about each family in `missing_families`, one at a time (AskUserQuestion): **build with tokens** (defaults in `reference.md` §5), **skip**, or **another Figma node** (then extract it like step 2).
7. Ask the user to approve the manifest, and ask about each breakpoint whose frame has no layout guide (default: the theme's current values). Apply any corrections, then continue. **Stop here if not approved.**

## Phase 2 — Tokens and fonts

**Project reference** (`reference.md` next to this file):

- **First run** (no `reference.md`): copy `reference.boilerplate.md` to `reference.md`, delete its "Boilerplate" note, and replace every `«FILL: …»` with the approved manifest: §0 project and Figma URLs, §1 extra French translations, §2 two worked examples (one heading, one body style), §5 how the Figma buttons differ from the defaults, §6 the inputs' surface `bg-*` / `color-*`, §7 the grid read. `grep -n 'FILL:' reference.md` must print nothing.
- **Later runs:** update §0 (read date) and the §2, §5, §6 and §7 project values when the Figma changed. Leave the rules alone.

**Tokens** in `src/scss/_lib/vars/`:

1. `_colors.scss`: replace `$colors` with the manifest colours + the four permanent keys + `aliases` (target token's value) + `legacy` colour keys (old value).
2. `_typography.scss`: set `$font-family` (`heading`, `body`, keep `mono`), and replace `$font-size` (keep `base`), `$line-height` (keep `normal`, `none`, `base`) and `$letter-spacing` with exactly the keys the type styles use, plus `legacy` keys at their old values. Set `$heading` `h1`, `h2`, `h3` to the `xl` font size of Figma's H1, H2 and H3 styles; leave `h4`–`h6` unless Figma defines them.
3. Never edit `_breakpoints.scss`: `$grid-breakpoints` and the `$FIGMA_*_WIDTH` values are boilerplate conventions (tablet stays 820px even when the Figma tablet frame is 768). Breakpoint mapping only reads `$grid-breakpoints`.
4. `src/scss/cssvars/index.scss`: write the manifest `grid:` values with `reference.md` §7: base values in `:root`, and in each `media-breakpoint-up(<bp>)` block only the values that change. Leave every other variable as is.
   Then update the `BREAKPOINTS` table in `src/js/GridViewer.js` (the dev-mode grid overlay) with the same values, per `reference.md` §7. Keep the table in the file; change nothing else in it.
5. `lib/setup.php`: replace the `add_theme_support('editor-color-palette', …)` array with black, white and the manifest colours. Leave out `color-transparent`, `color-current`, `aliases` and `legacy` keys. Each entry is `array('name' => 'Blue dark', 'slug' => 'blue-dark', 'color' => '#12469D')`: the slug is the `$colors` key without `color-`, the name its words capitalised. Keep the comment `// keep in sync with $colors in src/scss/_lib/vars/_colors.scss` above it. This palette feeds the block editor and the ACF Colors clone (`group_620fcc885ee5d`, palette display with the theme source). Check it with `docker compose run --rm -T wp-cli wp eval 'foreach (get_theme_support("editor-color-palette")[0] as $c) echo $c["slug"], " ", $c["color"], "\n";'`.

**Fonts:**

1. Ask the user for OTF or TTF files for each family/weight in the manifest (a folder path is fine; a variable font is fine). If they have none, skip the font steps and add them to the report's to-dos.
2. Preflight: `command -v pyftsubset`, then check `brotli` with **pyftsubset's own interpreter** (pipx installs it in a separate venv): `$(head -1 "$(command -v pyftsubset)" | sed 's/^#!//') -c "import brotli"`. If pyftsubset is missing, ask the user to run `! pipx install fonttools && pipx inject fonttools brotli` (or `! pip3 install fonttools brotli`); if only brotli is missing in a pipx install, `! pipx inject fonttools brotli`. Meanwhile continue with steps 3–4, 6–7 and Phases 3–4, and run the conversion (step 5) once it's installed.
3. Copy the sources into `src/fonts/`.
4. In `fonts-convert.sh`, replace the `fonts=( … )` array with the copied files (paths relative to the theme root, e.g. `"src/fonts/InterTight.ttf"`). Change nothing else in the script.
5. From the theme root, run `bash fonts-convert.sh`. Capture the `unicode-range: …;` line it prints. Confirm each `.woff2` exists. If the Vite dev server was already running, `touch src/scss/commons/_fonts.scss`: it caches the CSS with the woff2 URLs unresolved (they 404 at `/fonts/…`) until the file changes.
6. In `src/scss/commons/_fonts.scss`, remove the boilerplate `@font-face` blocks and write one per file:

```scss
@font-face {
  font-family: 'Inter Tight';
  src: url('#{$font-directory}InterTight.woff2') format('woff2');
  font-weight: 100 900;          // variable font: range; static file: its single weight
  font-style: normal;
  font-display: block;
  unicode-range: U+0020-007F, …; // exactly the line printed by fonts-convert.sh
}
```

7. Before deleting the boilerplate font files listed in `deletes`, `git grep` for their names outside `src/fonts/`. `lib/setup.php` preloads one in its `$fonts` array: point that entry at the new main woff2 (e.g. `"font_inter_tight" => Assets\Asset_File_path('src/fonts/InterTight-VariableFont_wght.woff2')`). Then delete the files.
8. If any Figma text contains Œ, œ or Ÿ, add a report note that the subset excludes them. Don't edit the script's ranges.

## Phase 3 — Components

**Buttons** (`reference.md` §5):

1. `partial/button.twig`: extend the `style in [...]` whitelist with the families being built. Change nothing else in the partial.
2. `_buttons.scss`: for each built family, write a `&.--{family}` block inside `.btn`, following the existing `.--cta` structure (CSS custom properties `--btn-bg-color`, `--btn-text-color`, `--btn-radius`; `:not([class*=" d-"])`-style defaults; `.btn__bg` as the fill layer). Values come from the Figma specs: height, padding, radius, colours via `colors.color(<token>)`, label font size/weight/line height from the matching type style.
3. Variations: one `&.--{family}-{token}` block per colour variation, overriding only the custom properties. Remove `--cta-outline` and `--cta-white` unless Figma defines them. Keep `.--link` as-is unless Figma defines a link style. Figma contexts that aren't new variants ("Full width", "On light surface", "Paired with…") get no class: full width uses the existing `w-100` utility, and the others are only shown on the page.
   Then make every variation selectable by editors: set the `choices` of `cta_variations` / `link_variations` in the shared Button/Link clone group (`group_60a3c488983d4`) to the built variations, with `reference.md` §5 "Editor choices".
4. States:
   - Hover goes inside the existing `@include mq.hoverDevice { &:not(.pointer-events-none) { &:hover, &:focus, &:active { … } } }` block. Base it on the Hover frames, the Specs text and the motion context. Build decorations (e.g. corner accents) with `::before` / `::after` on `.btn__bg`, never with new markup. Take durations and easings from the theme's easings vars.
   - Disabled: `&[disabled], &.--disabled { opacity: <spec>; pointer-events: none; }`
   - Tag selected: `&[aria-pressed="true"] { … }`
5. Replace `&:focus { outline: none; }` with:

```scss
&:focus { outline: none; }
&:focus-visible { outline: 2px solid colors.color(<primary token>); outline-offset: 2px; }
```

   If Figma defines no focus state, add a report note that the focus ring needs design review.
6. Icons: export each icon used by a button with `download_assets` into `src/svg/<name>.svg`. Set `fill` / `stroke` to `currentColor`, and strip fixed `width` / `height` and IDs.
7. Pagination: if `partial/pagination.twig` doesn't include `button.twig`, restyle it in its existing SCSS (find it with `grep -rln pagination src/scss`) instead of routing it through the button partial.

**Inputs** (`reference.md` §6):

1. Don't edit `src/scss/modules/_gform.scss`.
2. In `src/scss/commons/_form.scss`, append the field styles: label, input, help text and error message, plus the state selectors from §6 (focus, filled, error, disabled; no static helper classes). Values come from the Figma input specs, using colour tokens and type-style sizes.

**Out of scope:** leave any other component in `unmapped`. The report points to `/wp-create-pb-row` or the `wp-ui-module` skill.

## Phase 4 — Styleguide page

Edit only the data arrays in `templates/page-styleguide.twig` and add the `forms` group. Leave the markup chrome, the inline `<style>` and the JS module unchanged.

1. `colors`: one group per token prefix, `{ 'type': '<prefix>', 'colors': [<suffixes>] }`. For example `color-blue-dark` → type `color`, entry `blue-dark`; `gray-200` → type `gray`, entry `200`. Skip `color-transparent`, `color-current`, `aliases` and `legacy` keys: show only the design's colours.
2. `ff`: one entry per distinct family; if `heading` and `body` hold the same family, show it once (`type` = `$font-family` key, `family` = display name, `classname` = keep the existing entry's value). The `weights` entries list only the weights provided; add italic rows only if italic sources exist.
3. `stylings`: groups `Headings`, `Paragraphs` and `Labels`, assigned by Figma style name (Display/H*/Quote/Subheading → Headings; Body*/Small/Caption → Paragraphs; Label/Eyebrow/Card title → Labels). Each entry is `{ 'classname': '<utility combo>', 'text': '<Figma specimen text>' }`.
4. `uis`: one group per built family, `{ 'label': '<Figma role or family name>', 'classname': 'bg-… color-… p-20', 'uis': [ … ] }`, with one item per variation and state worth showing (e.g. disabled via `'attrs': ['disabled']`, tag selected via `'attrs': ['aria-pressed="true"']`). A family with a `white` variation also gets a dark-background group. The `variation` array uses the token names.
5. Add the Forms group from `reference.md` §6: it injects the first active Gravity Forms form, or shows a notice asking for one. Never replicate GF markup.

## Phase 5 — Ship and verify

1. From the project root, check for the page:
   `docker compose run --rm -T wp-cli wp post list --post_type=page --name=styleguide --field=ID`
   If it prints nothing, create it. No template meta is needed, because `page.php` renders `page-{post_name}.twig`:
   `docker compose run --rm -T wp-cli wp post create --post_type=page --post_title=Styleguide --post_name=styleguide --post_status=publish`
2. From the theme root, run `npm run build`. Fix any Sass or Vite error (usually a missing token key) and rebuild until it's clean.
3. Open `http://localhost:${LOCAL_PORT_WEB}/styleguide/` in Chrome (load the `anthropic-skills:chrome-browser` skill first). If the page stays black, the `.site-loader` is stuck because a JS module threw: read the console errors first. Compare against another page (e.g. `/`) to tell new errors from pre-existing ones. Then screenshot each section. Compare button, input and type specimen **styling** against the Figma screenshots, not the layout. Hover one CTA to check the hover state. In the Forms group, check that the real form is styled (or that the notice shows when the site has no form). Click one `[data-label]` element and confirm it gets the `--copied` class.
4. Fix mismatches, rebuild, re-check. Close the tabs you opened.

## Report

End with:

- **Written:** each file changed, one line each (including `reference.md`, created or updated)
- **Aliased / legacy:** `old-key → token`, and keys kept at their old value
- **Families:** built, skipped, and the variation choices written to the Button/Link clone group
- **Fonts:** converted files, or to-dos if skipped
- **Grid:** count / gutter / margin per breakpoint written to `cssvars/index.scss` and `GridViewer.js`, and breakpoints with no Figma layout guide
- **Flags:** `unconfirmed` Figma values (e.g. "Proposed"), focus ring needs design review, Œ/œ/Ÿ subset note, `unmapped` components with the skill to use
- **Reminder:** nothing committed