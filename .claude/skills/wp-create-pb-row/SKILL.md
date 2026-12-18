---
name: wp-create-pb-row
description: Use when creating a new page-builder row (pb-row / ACF block) in this project's Mill3 WP theme (theme folder resolved from THEME_NAME in .env), e.g. "create a pb-row", "add a page builder section", or a Figma section to turn into a block. Checks the shared ACF clone groups and existing slugs, asks for row name, one Figma frame per breakpoint, special features, SCSS and per-media formats, maps text, colours, buttons, forms and column placement to the styleguide tokens, then confirms a files / fields / styleguide-elements plan before creating any file.
argument-hint: [slug] [Figma URL…] [field spec, e.g. "clients (repeater > name, logo)"]
---

# /wp-create-pb-row — Scaffold a Page Builder Row

**Resolve the theme root before anything else** (Help mode below is the only exception — it exits before this runs). This command is shared across Mill3 projects and never hardcodes a theme folder name:
1. Find the project root — the directory containing `docker-compose.yml` and `.env`/`.env.sample` (walk up from cwd if needed).
2. Read `THEME_NAME` from `.env` (fall back to `.env.sample` if `.env` isn't present locally — it's gitignored and may be missing on a fresh checkout).
3. Theme root = `wp-content/themes/${THEME_NAME}` — matches the Docker mount in `docker-compose.yml` (`"${MASTER_PATH}/wp-content/themes/${THEME_NAME}:/var/www/html/wp-content/themes/${THEME_NAME}"`).

Every `wp-content/themes/[theme]/...` path in this command means `wp-content/themes/${THEME_NAME}/...` using that resolved value.

Stack: **Timber/Twig** templates, **ACF** fields, **Vite**-bundled ES6 modules, **SCSS** with BEM + design tokens. Modules are auto-instantiated from `data-module` attributes by a Windmill page-transition system.

**Always explore the theme root first** to confirm current paths before creating files:
- `src/js/modules/` — JS modules
- `src/scss/page-builder/` — pb-row SCSS
- `templates/page-builder/[slug]/` — one folder per block: `block.json` (registration) + `[slug].twig` (markup, extends `block-wrapper.twig`)
- `lib/timber/pb-row-block-registry.php` — theme-wide block registration (`mill3_pb_row_register_blocks` globs every `page-builder/*/block.json`; `mill3_pb_row_render_callback` is the one shared render function). If this file doesn't exist yet, stop and run the `wp-acf-blockjson-migration` skill first — this command assumes native block.json registration, not the legacy header-comment scanner.
- `acf-json/` — ACF field group JSON files
- `acf-json/thumbnails/` — ACF block picker preview images
- `src/js/modules/index.chunks.js` — module registry

## Help mode

If `$ARGUMENTS` is `help` (or `--help`, `-h`, case-insensitive, with or without surrounding whitespace), **do not run any step below.** Print the following usage summary as your entire response and stop:

---
**`/wp-create-pb-row`** — scaffold a new page-builder row (pb-row) for this project's Mill3 WP theme (theme folder resolved from `THEME_NAME` in `.env`).

**Usage:**
```
/wp-create-pb-row
/wp-create-pb-row [slug] [Figma URL] [field spec]
/wp-create-pb-row help
```

**Arguments (all optional — asked interactively if missing):**
- `slug` — human title or kebab-case slug, e.g. `"Featured Clients"` or `featured-clients`
- Figma URL(s) — one frame link per breakpoint (mobile, tablet, desktop, large); a slice, frame or component link works, or a pasted flat image
- field spec — plain-text field list, e.g. `"clients (repeater > name, logo)"` — see the field-spec table in Step 5 for the full syntax (image/video/link/repeater/group/select/etc.)

**What it does, in order:**
1. Checks that the six shared ACF clone groups exist (stops if any are missing), and whether the slug already exists (update it or pick a new slug).
2. Asks for anything missing: row name, one Figma link per breakpoint (mobile, tablet, desktop, plus large or more), special features (accordions, tabs, ticker, video modal, … or custom JS), text splitting on the heading, SCSS module, and variations (a screenshot for each).
3. Scans each frame: fields, type combos, colours, buttons, forms, and column start/span from the frame's layout guide. Grabs a preview screenshot for the ACF thumbnail.
4. Asks the formats (Image / SVG / MP4 / Rive) and variants for each media field.
5. Shows three tables (files, fields, styleguide elements with tokens to add) and **waits for your go-ahead** before creating anything.
6. Adds missing token keys, creates the files (block.json, Twig, ACF JSON, thumbnail, SCSS, JS only for custom features), and runs `npm run build`.

**Examples:**
```
/wp-create-pb-row
/wp-create-pb-row featured-clients https://figma.com/design/.../?node-id=123-456
/wp-create-pb-row testimonials "" "testimonials (repeater > quote, author, avatar)"
```
---

## Preflight — shared clone groups

Run this after resolving the theme root (Help mode exits before it). Every pb-row clones six shared ACF groups, and ACF silently renders nothing for a clone whose group is missing. From the project root:

```bash
THEME_NAME=$(sed -n 's/^THEME_NAME=//p' .env 2>/dev/null); [ -n "$THEME_NAME" ] || THEME_NAME=$(sed -n 's/^THEME_NAME=//p' .env.sample)
DB_KEYS=$(docker compose run --rm -T wp-cli wp post list --post_type=acf-field-group --field=post_name 2>/dev/null) || echo "db unreachable: only acf-json/ was checked"
for k in group_60463adacbef2 group_620fcc885ee5d group_623bc7b97135d group_60a3c488983d4 group_60a3c7724724f group_6387c6b218da5; do
  grep -rqs "\"key\": \"$k\"" "wp-content/themes/${THEME_NAME}/acf-json" && continue
  printf '%s\n' "$DB_KEYS" | grep -qx "$k" && continue
  echo "missing: $k"
done
```

If anything prints `missing:`, **stop**. List the missing keys and tell the user the boilerplate ships these groups in `wp-content/themes/${THEME_NAME}/acf-imports/`: import them (ACF → Tools → Import) or sync them into `acf-json/`. Don't create any file.

## Step 0. Gather requirements

Use the arguments above (slug, Figma URL, field spec) as the starting brief for this pb-row: $ARGUMENTS

Questions come in two `AskUserQuestion` batches: this Step 0 batch before the scan (anything missing below), then per-media formats/variants and any judgment calls after the scan. The answers change which files get created.

1. **Row name.** The human title and/or slug (e.g. "Featured Clients" → `pb-row-featured-clients`). Derive the kebab-case slug from a title and confirm it.
   **Existing slug check.** Once the slug is known, check `templates/page-builder/pb-row-[slug]/` and `grep -rl '"value": "acf\\/pb-row-[slug]"' acf-json/`. If either exists, ask: **update the existing block** or **pick a new slug**. Updating reuses its field group file and key (Read it, edit it, bump `modified`), keeps existing field names unless the user agrees to rename, and replaces existing Twig/SCSS only after showing what changes. Mark those files "exists → update" in the Files table.
2. **One Figma link per breakpoint.** Ask for the **Mobile**, **Tablet** and **Desktop** frames of the section, plus **Large (1920)** or any other frame the designer made. Each frame's width maps to a breakpoint infix with `.claude/skills/wp-styleguide/reference.md` §2 (the largest `$grid-breakpoints` value ≤ the width: 375 → none, 768/820 → `md`, 1440 → `xl`, 1920 → `xxxl`). A pasted image or no reference (plain description) is also accepted. Missing frames are allowed: list them in the plan. Classes then cover only the frames given (a single frame gives unprefixed classes).
3. **Special features** (multi-select). Reuse what the theme already has:

   | Feature | Reuses |
   |---|---|
   | Accordions | `partial/accordions.twig` + `modules/accordions` |
   | Tabs | `partial/tab-list.twig` / `partial/tab-panel.twig` + `modules/pb-row-tabs` |
   | Text ticker | `partial/text-ticker.twig` |
   | Scrolling animated text | `modules/scrolling-animated-text` |
   | Images sequence | `modules/scrolling-images-sequence` |
   | SVG path drawing | `modules/svg-path-length` |
   | Wrapper reveal | `modules/pb-row-wrapper-reveal` |
   | Video modal | `data-site-video-url` (`ui/site-video`) |
   | Lottie | `partial/lottie.twig` |
   | Google Map | `partial/google-map.twig` |
   | Text animation | `data-splitting` + `data-text-animation` (see item 5) |
   | Parallax | `data-scroll-speed` |
   | Other / custom JS | new `src/js/modules/pb-row-[slug]/` (Steps 1–2) |

   Before using a reused module, read its folder (`src/js/modules/<name>/` or `src/js/ui/<name>/`) or the partial's header to confirm its `data-module` / `data-ui` name and expected markup. Only **Other / custom JS** creates a new pb-row JS module.
4. **Dedicated SCSS module?** Yes/no. Default **yes** (barebone `_pb-row-[slug].scss`, Step 3). Skip it only if the user says the row uses utility classes alone.
5. **Text splitting on the heading?** Ask for each heading element (the row's `title`, card titles…), default **no**: **No**, **Words mask** (each word wrapped in a mask, for a slide-in reveal), **Words** or **Chars**. A yes adds the attributes from "Text splitting" in Step 4b, and the plan's Files table lists the SCSS/JS it needs.
6. **Multiple visual variations?** Default **no**. If yes, ask for a screenshot (or Figma link) for each named variation. See Handling design variations.

Don't block indefinitely: with no Figma reference and no opinion on features or SCSS, take the defaults and move on.

### Handling the Figma reference

**If Figma URLs were given**, do this for each frame:

0. **Find the row node, then have the user validate it.** The links may point at whole page frames. Then find the row by layer name with a read-only `use_figma` call, `frame.findAll(n => n.name.startsWith('<row name>'))` (or ask for section-level links), and use that node id as `ROW_ID` below. **Before scanning anything**, list the node you'll use for each breakpoint (frame name → width → infix → layer name, plus a clickable link `https://www.figma.com/design/<fileKey>/<file>?node-id=<id with - instead of :>`) and ask the user to confirm these are the right blocks. Never scan a node the user hasn't confirmed, even when the name match looks obvious.
1. Load the `figma:figma-design-to-code` skill, then call `get_design_context` on the node.
2. **Slice nodes** (where `get_design_context` errors with "node type not supported") are export-crop markers. Fall back to `get_metadata` to find the real frame(s) at the same canvas bounds (match the slice's `x`/`y`/`width`/`height` against its siblings), and run `get_design_context` on those.
3. **Scan for fields** with the mapping table in Step 5: repeaters for repeating groups, `title` for the main heading, `media` for every visual, and so on. Check each h1/h2/h3 for a partial colour change (the title-highlights rule in Step 5).
4. **Scan for styleguide elements**, matching the same element across frames by layer name and position:
   - **Text:** font family, weight, letter spacing, and font size / line height per frame. Build the utility combo with `.claude/skills/wp-styleguide/reference.md` §2–§4: `ff-{heading|body} fw-* ls-*`, then `fz-* lh-*`, then prefixed `fz-{bp}-* lh-{bp}-*` only when the value changes. This is the same order as the styleguide's `stylings`. Use `ff-heading` for heading styles (Display, H*, Quote, Subheading) and `ff-body` for the rest. Text padded with leading spaces to make room for a decoration: strip the spaces and build the decoration in SCSS (`::before` / `text-indent`).
   - **Colours:** text and fill colours become `color-*` keys, with French Figma variable names translated to English (reference.md §1). Match by hex against `$colors` first; reuse an existing key with the same hex.
   - **Buttons:** family and variation per reference.md §5, checked against the `style in [...]` whitelist in `templates/partial/button.twig` and the `&.--{family}-{token}` blocks in `src/scss/commons/_buttons.scss`. Also read the `cta_variations` / `link_variations` choices in the buttons clone group JSON (`group_60a3c488983d4`): a variation with SCSS but no choice there can't be picked by an editor.
   - **Forms:** any form in the design (rendered with Gravity Forms, see "Styleguide conventions in markup" in Step 4b).
   - **Grid placement:** see Grid placement below.
5. **Compare every value** against `src/scss/_lib/vars/` (`$font-size`, `$line-height`, `$letter-spacing`, `$font-family`, `$colors`). A key that doesn't exist yet is a **token to add**, named with reference.md §1, §3 and §4. Never snap to the nearest existing token, unless the user asks for that in a specific case.
6. **Preview image:** `get_screenshot` on the desktop (or largest) frame. It works on slices too. Download the asset before it expires and save it as `wp-content/themes/${THEME_NAME}/acf-json/thumbnails/pb-row-[slug].{png|jpg|webp}`. The slug must match the block exactly: `acf_block_example()` in `lib/acf.php` matches it by regex, with optional `-01`, `-02`… suffixes.

### Grid placement

`get_design_context` and `get_metadata` don't return layout grids. Read them with a read-only `use_figma` call (load the `figma:figma-use` skill first). Figma's names map to the theme as listed in `.claude/skills/wp-styleguide/reference.md` §7: Count → `--default-column-count`, Gutter → `--default-column-gap`, Margin → `--container-fluid-margin`.

For each breakpoint frame, run this with `ROW_ID` set to the row's node. Run it again with a nested layout group's id when that group's children need their own placement.

```js
const row = await figma.getNodeByIdAsync('ROW_ID');
let frame = row;
while (frame && !(frame.layoutGrids || []).some(g => g.pattern === 'COLUMNS')) frame = frame.parent;
if (!frame) {
  const rx = row.absoluteTransform[0][2];
  const inferredMargin = row.paddingLeft > 0 ? row.paddingLeft
    : Math.round(Math.min(...(row.children || []).map(c => c.absoluteTransform[0][2] - rx)));
  return { error: 'no layout guide on any ancestor', inferredMargin };
}
const g = frame.layoutGrids.find(x => x.pattern === 'COLUMNS');
const n = g.count, gut = g.gutterSize, m = g.offset, W = frame.width;
const colW = (W - 2 * m - (n - 1) * gut) / n, pitch = colW + gut;
const fx = frame.absoluteTransform[0][2];
const items = (row.children || []).filter(c => c.visible).map(c => {
  const x = c.absoluteTransform[0][2] - fx, w = c.width;
  const s = (x - m) / pitch, e = (x + w - m + gut) / pitch;
  const start = Math.round(s) + 1, end = Math.round(e);
  const offStart = (s - Math.round(s)) * pitch, offEnd = (e - Math.round(e)) * pitch;
  let kind = 'grid';
  if (x <= 0 && x + w >= W) kind = Math.abs((c.paddingLeft || 0) - m) <= gut / 2 ? 'wrapper' : 'full-bleed';
  else if (Math.abs(offStart) > gut / 2 || Math.abs(offEnd) > gut / 2)
    kind = w < colW + gut ? 'content-sized' : 'off-grid';
  return { id: c.id, name: c.name, x: Math.round(x), w: Math.round(w), start, span: Math.max(1, end - start + 1),
           offStart: Math.round(offStart), offEnd: Math.round(offEnd), kind };
});
if ((row.fills || []).some(f => f.type === 'IMAGE' && f.visible !== false))
  items.unshift({ name: '(row image fill)', kind: 'full-bleed' });
return { frame: frame.name, W, count: n, gutter: gut, margin: m, items };
```

Turn the result into classes:
- **grid:** `col-start{-bp}-{start} col-span{-bp}-{span}`. A span equal to the count becomes `col-span{-bp}-all`, with no start class; if an earlier breakpoint set a start, also add `col-start{-bp}-1`.
- **wrapper** (spans the frame, padded by the Margin): re-run the script with its id as `ROW_ID` and use its children's results.
- **full-bleed:** sits outside the grid wrapper (`__header`, `__content`…), with no column classes. Absolutely positioned backgrounds need nothing more. One in flow (e.g. an image stacked at xs/md) needs `margin-inline: calc(-1 * var(--container-fluid-margin))` in the row SCSS.
- **content-sized:** no column classes; its parent's placement applies.
- **off-grid:** flag it in the plan with both offsets. Never snap it silently.
- **Breakpoints:** frame width → infix with reference.md §2. Emit a prefixed class only when the value changes from the previous breakpoint, as with the type combos.
- **Frame with no layout guide** (Protech'O's 375 mobile frame, for example): flag it and ask. The default is `col-span-all` at that breakpoint. Compare the returned `inferredMargin` with the base `--container-fluid-margin` in `cssvars` and flag a mismatch for `/wp-styleguide`.
- **Theme check:** the frame's Count, Gutter and Margin must match `src/scss/cssvars/index.scss` for that breakpoint. If they don't, flag the mismatch and point to `/wp-styleguide` (it writes the grid tokens). Never edit `cssvars` from this skill.

Worked example (Protech'O hero, 1440 frame, Count 12 / Gutter 20 / Margin 100):

| Element | x / w | Result | Classes |
|---|---|---|---|
| Heading / H1 | 100 / 605 | columns 1–6 (edge offsets 0, −5px) | `col-start-xl-1 col-span-xl-6` |
| Text / Intro | 836 / 504 | columns 8–12 (1px, 0px) | `col-start-xl-8 col-span-xl-5` |
| Buttons | 836 / 504 | columns 8–12 | `col-start-xl-8 col-span-xl-5` |
| Background / Hero image | −1 / 1443 | full-bleed | outside the grid |
| Button / Primary | 836 / 167 | content-sized | none |

### Handling design variations

**If the row has variations** (Step 0, item 6):

1. For each named variation, get a reference the same way as the primary design — a Figma link goes through the same `get_design_context` (+ slice fallback) + `get_screenshot` flow above; a pasted screenshot is read directly (Read tool). Scan each variation for fields and styleguide elements the same way as the primary reference, but only note what's *different* from the base layout — don't re-derive fields that are identical across variations.
2. Model the variation choice as a single `select` or `button_group` ACF field (e.g. `name: "layout"` or `"variation"`), with one choice per named variation — placed between `title` and the fields that differ by variation, per Step 5's field table. Fields common to every variation stay outside any conditional; only fields unique to a specific variation get scoped to it.
3. In Twig, branch on that field with `{% if layout == 'x' %}…{% elseif layout == 'y' %}…{% endif %}` (mirrors the existing `pb-row-medias.twig` switch between its `slider`/`ticker`/`grid` layouts) — don't duplicate the entire template body per variation when only a portion of the markup actually changes.
4. Multiple preview screenshots can all become the block's ACF thumbnail at once — `acf_block_example()` already matches numbered suffixes (`pb-row-[slug]-01.png`, `-02.png`, …), so save one thumbnail file per variation using that convention rather than picking only one to represent the block.
5. Call out each variation explicitly in the plan's Files table (name + which fields/markup differ) before creating any file — this is exactly the kind of judgment call Step 0's plan confirmation exists to catch.

**Flag content that looks like a cluster of small fields but is actually one media upload — don't decide silently, ask.** Some design regions read visually as several discrete pieces (numbers, tick marks, axis labels, dots, connecting lines, badges arranged in a chart-like layout) but are really a single exported graphic — a chart, sparkline, illustration, or icon composition — that no editor will realistically hand-build field-by-field. This applies whether the field list is coming from a Figma scan, a flat-image scan, or the user's own plain-text spec. When you hit one of these ambiguous regions, use `AskUserQuestion` before it goes in the plan's Fields table: describe the region and offer the two readings, e.g. "single image/SVG upload for the whole graphic" vs. "N separate fields for the individual values/labels." Example: a card's trend-line-with-dots-and-date-labels area (see the red-boxed region in a worked pb-row-context-slider example: axis labels "500 mg / 850 mg / 850 mg / 1000 mg" plus a connecting line plus dots) is a single exported chart image, not four separate number fields plus a generated line — ask rather than defaulting to either shape.

**If a flat image was given instead (no live Figma node):** read it directly (Read tool) and scan it visually for the same field list. There's no design-context call available, so be explicit with the user that colors/fonts/exact spacing are eyeballed from the flat image rather than pulled as real tokens — offer to reconcile against the theme's SCSS design tokens once the file exists. Still copy/save that same image as the ACF thumbnail (`acf-json/thumbnails/pb-row-[slug].{png|jpg|webp}`) — no export step needed, it's already a flat file.

**If no reference was given:** proceed from the plain description only; skip the thumbnail file entirely (no `acf_block_example` entry — the block picker just won't show a preview for it).

### Confirm the full plan before creating any file

Before writing any file, post one summary in three parts and get an explicit go-ahead.

**1. Files**

| | |
|---|---|
| Slug | `pb-row-[slug]` (new, or "exists → update" on each existing file below) |
| Figma frames | one URL per breakpoint with its infix, or image / none. List missing frames |
| Special features | each chosen feature and what it reuses |
| Text splitting | each heading and its method (`wordsMask` / `words` / `chars`), or none; `_text-animation.scss` import if `slidein-by-words` is used |
| JS module | only for "Other / custom JS": `src/js/modules/pb-row-[slug]/index.js` |
| SCSS module | yes/no: `src/scss/page-builder/_pb-row-[slug].scss` |
| Variations | none, or each named variation and its reference |
| ACF thumbnail | `acf-json/thumbnails/pb-row-[slug].png` (or "none"; `-01`, `-02`… per variation) |
| Block registration | `templates/page-builder/pb-row-[slug]/block.json` |
| Twig template | `templates/page-builder/pb-row-[slug]/pb-row-[slug].twig` |
| ACF field group | `acf-json/group_[id].json` |
| Tokens | the `src/scss/_lib/vars/` files that get new keys, or "none" |

**2. Fields:** name, ACF type and notes (same shape as Step 5's tables), including the `padding_margin` / `colors` / `general_settings` clones. Every visual is a `media` field, shown with its chosen `mime_types` and `show_*` flags (see "Custom MILL3 media field"; ask before listing it).

**3. Styleguide elements:** one row per element.

| Element | Maps to | Grid | Status |
|---|---|---|---|
| Title | `ff-heading fw-500 ls-n10 fz-30 lh-113 fz-md-36 lh-md-111 fz-xl-48 lh-xl-none` | `col-span-all col-start-xl-1 col-span-xl-6` | exists |
| Card text | `ff-body fw-400 fz-16 lh-138` | content-sized | token to add: `lh-138` |
| Section bg | colors clone | full-bleed | n/a |
| Main CTA | `cta` | content-sized | exists |
| Outline CTA | `cta blue-light` | content-sized | missing variation → `/wp-styleguide` |
| Contact form | Gravity Forms, `gravity_form_id` | `col-start-xl-7 col-span-xl-6` | exists |

- **Status** is one of: `exists`, `token to add: <keys>`, `missing family/variation → /wp-styleguide`, or `SCSS exists, not selectable in clone → /wp-styleguide` (a variation in `_buttons.scss` that isn't a choice in the buttons clone's `cta_variations` / `link_variations`; `/wp-styleguide` owns those choices, and this skill never edits shared clone groups). Missing button styles are never written in the pb-row SCSS.
- Under the table, list: missing frames, frames without a layout guide, off-grid elements (with their edge offsets), and any grid/theme mismatch.

**Wait for a go-ahead or corrections before touching the filesystem.** Judgment calls belong here: one text field or two for "number + unit", a repeater or fixed fields, a chart-like cluster as one media field or several (see the flag-ambiguous-clustered-content rule above). Don't guess past them silently.

### Write order (after the go-ahead)

1. **Tokens.** Add each `token to add` key to its map in `src/scss/_lib/vars/`: `$font-size`, `$line-height` and `$letter-spacing` in `_typography.scss`, `$colors` in `_colors.scss`. Put each key in numeric order among the existing keys (colours go next to their family). Never change or remove an existing key. Never edit `_breakpoints.scss` or `src/scss/cssvars/index.scss`; grid tokens come from `/wp-styleguide`.
2. **Files.** Steps 1–5 below, skipping the ones the plan marked "no".
3. **Build.** From the theme root, run `npm run build`. Fix any Sass or Vite error (usually a missing token key) and rebuild until it's clean.

---

## Step 1. JS Module — `src/js/modules/pb-row-[slug]/index.js` _(only for "Other / custom JS")_

Create this file and register it (Step 2) only if Step 0's special features included **Other / custom JS**. A feature that reuses an existing module needs no new file, only that module's markup (`data-module` / `data-ui`).

```javascript
import { $, $$ } from "@utils/dom";
import { on, off } from "@utils/listener";

class PbRowFeaturedClients {
  constructor(el, emitter) {
    this.el = el;
    this.emitter = emitter;

    // bind handlers in constructor
    this._onItemClick = this._onItemClick.bind(this);
  }

  init() {
    this._bindEvents();
  }

  destroy() {
    this._unbindEvents();
    // null everything to prevent memory leaks
    this.el = null;
    this.emitter = null;
    this._onItemClick = null;
  }

  start() {}   // optional: called after Windmill transition completes
  stop() {}    // optional: called before Windmill transition starts

  _bindEvents() {
    // on(this.el, 'click', this._onItemClick);
  }
  _unbindEvents() {
    // off(this.el, 'click', this._onItemClick);
  }

  _onItemClick(event) {}
}

export default PbRowFeaturedClients;
```

**Lifecycle reference:**
```javascript
// Constructor: el = DOM element with data-module, emitter = global EventEmitter2
constructor(el, emitter) {
  this.el = el;
  this.emitter = emitter;
  this._handler = this._handler.bind(this); // always bind in constructor
}

// Lifecycle (called by WindmillChunks)
init()    // element is in DOM, bind events
destroy() // page transition: unbind, null all refs
start()   // after Windmill transition: resume animations
stop()    // before Windmill transition: pause animations

// DOM helpers
import { $, $$ } from "@utils/dom";   // querySelector / querySelectorAll
import { on, off } from "@utils/listener"; // event binding

// Responsive
import Viewport from "@utils/viewport";         // Viewport.width, .height
import ResizeOrientation from "@utils/resize";  // ResizeOrientation.add/remove

// RAF
import RAF from "@utils/raf"; // const id = RAF.add(fn); RAF.remove(id)

// Emitter communication
this.emitter.emit('SiteScroll.update');           // recalculate scroll
this.emitter.on('SiteScroll.[slug]', (dir, {el}) => {}); // scroll events
```

## Step 2. Register module — `src/js/modules/index.chunks.js` _(only when Step 1 was done)_

Add the slug to the array:
```javascript
export default [
  // ... existing entries ...
  "modules/pb-row-[slug]",  // ← add this
];
```

## Step 3. SCSS — `src/scss/page-builder/_pb-row-[slug].scss` _(only if Step 0 said yes)_

Skip this file (and the barrel import below) only if the user explicitly said the row needs no dedicated SCSS module in Step 0.

**Leave barebone — do not pre-populate BEM elements or animations. The developer fills those in.**

```scss
@use "@mill3-sass-mixins/breakpoints";
@use "@mill3-sass-mixins/mq";
@use "@mixins/animations";
@use "@mill3-sass-mixins/globals";

.pb-row-[slug] {
  $self: &;
  @include globals.inView {
    &.is-inview {}
  }
}
```

In `src/scss/page-builder/index.scss` (the barrel file, not App.scss directly), uncomment the row's `@use` line if present, otherwise add it. If the row's SCSS file already exists with legacy content, replace it with the barebone template (after the plan was approved).

**Reference — full pattern once filled in:**
```scss
.pb-row-[slug] {
  $self: &;                   // reference to parent selector

  // Animation via CSS custom props
  &__item {
    --index: 0;               // set inline style="--index: N" in Twig
    --delay: calc(var(--index) * 80ms + var(--module-delay, 0ms));

    @include globals.inView {                               // scroll-triggered
      @include animations.slideFade($delay: var(--delay));  // initial state
      &.is-inview { @include animations.slideFadeInView; }  // active state
    }
  }

  @include breakpoints.media-breakpoint-up(xl) { ... }     // breakpoints
  @include mq.hoverDevice { &:hover { ... } }              // hover (non-touch)
  @include mq.motionNoPref { ... }                         // respects prefers-reduced-motion
}
```

**Two SCSS rules when filling it in:**

- **Never `!important`.** A row's BEM selector (`.pb-row-[slug]__title`) already overrides utility resets such as `m-0` on the same element. If a rule doesn't apply, fix the selector's specificity (scope it under a parent element, e.g. `&__header #{$self}__subtitle`), never add `!important`.
- **Spacing between siblings: gap, not margins.** When a container holds 2 children, or 3 with the same spacing, make it `display: flex; flex-direction: column;` with `row-gap` (a custom property per breakpoint) instead of a `margin-bottom` on each child. Headings then keep their `m-0` reset with nothing to override. Use per-element margins only when 3+ siblings need different gaps (e.g. eyebrow → title 24px, title → intro 20px).

  Prefer the utility classes in the Twig markup: `d-flex flex-column grid-gap-{n}` with breakpoint variants (`grid-gap-md-{n}`, `grid-gap-xl-{n}`…; `row-gap-*` / `col-gap-*` also exist). The sizes come from `$grid-gaps` in `src/scss/_lib/vars/_grid.scss`: add a missing size there (numeric order, never change an existing key) rather than writing the gap in the row SCSS.

```twig
{# title + list: 12 / md 16 / xl 22 #}
<div class="pb-row pb-row-[slug] container-fluid d-flex flex-column grid-gap-12 grid-gap-md-16 grid-gap-xl-22 {{ classname }}">
```

## Step 4. Block files — `templates/page-builder/pb-row-[slug]/`

Each block lives in its own folder: a `block.json` (registration — replaces the old in-Twig header comment) and a same-named `.twig` file (markup only, no header comment). Registration is handled theme-wide by `lib/timber/pb-row-block-registry.php` — never write a per-block registration or render callback.

### Step 4a. `templates/page-builder/pb-row-[slug]/block.json`

```json
{
  "$schema": "https://schemas.wp.org/trunk/block.json",
  "apiVersion": 3,
  "name": "acf/pb-row-[slug]",
  "title": "[Human Title]",
  "description": "[one line]",
  "category": "theme",
  "icon": "[dashicon slug]",
  "keywords": ["[keyword]", "..."],
  "supports": {
    "align": false,
    "mode": true,
    "multiple": true
  },
  "example": {
    "attributes": {
      "mode": "preview",
      "data": { "title": "[example title]", "is_example": true }
    }
  },
  "acf": {
    "mode": "edit",
    "postTypes": ["page", "page_section"],
    "renderCallback": "mill3_pb_row_render_callback"
  }
}
```

| block.json key | Notes |
|---|---|
| `name` | always `acf/pb-row-[slug]` |
| `title` / `description` / `category` / `icon` / `keywords` | from the design/brief — same info the old header comment carried |
| `supports.align` | `false` in every observed case |
| `supports.mode` | `true` in every observed case |
| `supports.multiple` | `false` only for singleton rows (hero, page-title); `true` otherwise |
| `example.attributes.data` | always add `"is_example": true` — the shared render callback swaps in `block['data']` as `fields` when this flag is set, so the block-picker preview works without a real ACF value |
| `acf.postTypes` | which post types can use this block (e.g. `["page", "page_section"]`) |
| `acf.renderCallback` | always `"mill3_pb_row_render_callback"` — the one shared function registered in `lib/timber/pb-row-block-registry.php`, never a per-block callback |

Don't add keys beyond this shape — keep every `block.json` to exactly this template.

### Step 4b. `templates/page-builder/pb-row-[slug]/pb-row-[slug].twig`

Same filename as the folder, markup only — **no header comment**, that metadata now lives entirely in `block.json`.

```twig
{% extends 'page-builder/block-wrapper.twig' %}

{% set classname = classname|default('') %}
{% set attributes = attributes|default([]) %}
{% set udid = udid|default('pb-row-[slug]-' ~ random()) %}

{# --- Pull ACF fields --- #}
{% set title = fields.title %}
{# ...remaining fields per Step 5 field list... #}

{% block row_wrapper %}
<div
  id="{{ udid }}"
  class="pb-row pb-row-[slug] container-fluid {{ classname }}"
  data-scroll
  {{ attributes|join(' ') }}
>

  {% if title %}
  <h2 class="pb-row-[slug]__title {# combo + column classes from the Styleguide elements table #} m-0">{{ title }}</h2>
  {% endif %}

  {# ...repeater loops, images, buttons per Step 5 field list... #}

</div>
{% endblock %}
```

Add `data-module="pb-row-[slug]"` to the root only when Step 1 created a JS module (Other / custom JS). A reused feature puts its own `data-module` / `data-ui` on the element it drives.

When the row has a title-highlights field, use one variable name everywhere: `{% set [slug]_title_highlights = fields['title-highlights'] %}` and `{{ title|title_highlights([slug]_title_highlights) }}`.

**Twig conventions to follow:**

```twig
{# ACF field access — always in page-builder templates #}
{% set title = fields.title %}
{% set items = fields.items %}

{# Media detection helpers — low-level filters `partial/media.twig` uses internally.
   For a `media`-type ACF field, include `partial/media.twig` (see Step 5) rather
   than branching on these directly; they're here for the rare case of inspecting
   a raw attachment outside that partial (e.g. a gallery looping multiple files). #}
{% if media.file|is_video %}
{% if media.file|is_rive %}
{% if media.file|is_svg %}

{# Standard partials #}
{% include 'partial/image.twig' with { 'image': img, 'lazyload': true, 'classname': '...', 'attributes': [] } only %}
{% include 'partial/video.twig' with { 'src': file, 'muted': true, 'autoplay': true, 'loop': true, 'playOnEnter': true } only %}
{% include 'partial/rive-animation.twig' with { 'src': file, 'stateMachines': "State Machine 1", 'playOnEnter': true } only %}
{% include 'partial/text-ticker.twig' with { 'text': content, 'tagname': 'div', 'mode': 'js', 'direction': 'left', 'speed': 1, 'is_preview': is_preview } only %}
{#
  partial/text-ticker.twig — all parameters:
    text          (string)  Ticker content — required (can be raw HTML via {% set var %}...{% endset %})
    tagname       (string)  Wrapper tag — default 'h3', use 'div' for HTML content
    mode          (string)  'js' | 'css' | 'scroll' — default 'js'
    direction     (string)  'left' | 'right' | 'top' | 'bottom' | 'both' — default 'both' (js) or 'left' (css)
    speed         (number)  Scroll speed multiplier — default 1
    playInView    (bool)    Trigger on scroll enter — default true
    inViewOffset  (number)  Scroll offset in px — default -200
    classname     (string)  Extra classes on wrapper
    aria_label    (string)  Override aria-label (pass false to suppress)
    attributes    (array)   Extra HTML attributes
    is_preview    (bool)    Force css mode in ACF preview — pass is_preview variable
#}

{# Buttons clone field — always use partial/links-nav.twig, never loop manually #}
{# Always wrap with {% if buttons %} guard #}
{% set buttons = fields.buttons %}
{% if buttons %}
{% include 'partial/links-nav.twig' with {
  'buttons': buttons,
  'classname': 'pb-row-[slug]__buttons'
} only %}
{% endif %}
{#
  partial/links-nav.twig — all parameters:
    buttons        (array)   Required — the buttons field value from fields.buttons
    classname      (string)  Extra classes on the <nav> element
    layout         (string)  'horizontal' | 'vertical' — default 'horizontal'
    layout_mobile  (string)  'horizontal' | 'vertical' — default 'horizontal'
    layout_tablet  (string)  'horizontal' | 'vertical' — default 'horizontal'
    attributes     (array)   Extra raw HTML attributes on the <nav>
  Note: links-nav.twig handles both regular URLs and scroll-to (#anchor) links automatically.
  Each button uses btn.style, btn.link.url, btn.link.title, btn.link.target, btn.cta_variations, btn.link_variations, btn.cta_icon.
#}

{# Links and buttons — NEVER use a raw <a> tag; always use one of these partials #}
{% if cta %}
{% include 'partial/link.twig' with { 'link': cta.url, 'title': cta.title, 'target': cta.target, 'style': 'cta' } only %}
{% endif %}
{# ↑ for ACF link fields (return_format: array). style/variation come from the Styleguide elements table #}

{% include 'partial/button.twig' with { 'title': 'Fermer', 'style': 'ui', 'icon': 'close' } only %}
{# ↑ for a real <button> (no href): same style/variation/icon/classname/attributes params as link.twig, plus tagname #}

{% include 'partial/link.twig' with { 'link': url, 'title': 'Label', 'style': 'link' } only %}
{# ↑ for raw URLs (e.g. post.link, a hardcoded href): pass URL + title manually #}
{#
  partial/link.twig — all parameters:
    link        (string)  URL — required
    title       (string)  Link text — required
    style       (string)  a family in link.twig's whitelist (cta, link, social; button.twig also allows ui) — adds --[style]
    variation   (string)  space-separated modifiers — appended as --[style]-[variation] class
    classname   (string)  extra classes on the <a>
    target      (string)  e.g. '_blank'
    aria_label  (string)  overrides the default aria-label (defaults to title)
    icon        (string)  SVG icon slug from src/svg/[icon].svg
    id          (string)  sets id attribute
    attributes  (array)   extra raw HTML attributes
#}

{# Title heading — always h2, except pb-row-hero which uses h1. Classes = the combo from the Styleguide elements table #}
<h2 class="pb-row-[slug]__title ff-heading fw-500 ls-n10 fz-30 lh-113 fz-md-36 lh-md-111 fz-xl-48 lh-xl-none m-0">{{ title|title_highlights([slug]_title_highlights) }}</h2>
{# Use |splitting('wordsMask') only when data-cutter is also present (explicitly requested) #}
```

**Styleguide conventions in markup**

Values come from the theme, never from this file. Read `$font-size`, `$line-height`, `$letter-spacing`, `$font-family` and `$colors` in `src/scss/_lib/vars/`, and `$grid-breakpoints` in `_breakpoints.scss`. The rules come from `.claude/skills/wp-styleguide/reference.md`.

- **Text:** put the element's combo from the Styleguide elements table next to its BEM class, e.g. `<h2 class="pb-row-[slug]__title ff-heading fw-500 ls-n10 fz-30 lh-113 fz-md-36 lh-md-111 fz-xl-48 lh-xl-none m-0">`. Headings are `h2` (`h1` only for the hero). Add `tt-*` when Figma shows a text transform.
- **Colours:** use `color-*` / `bg-color-*` utilities in markup and `colors.color(<token>)` in SCSS (`@use '@mill3-sass-mixins/colors';`). Never a hex value. Don't set the row's own text or background colour; the `colors` clone controls it.
- **Buttons:** `style` is the family and `variation` is the colour-token suffix(es), both from the Styleguide elements table. ACF links use `partial/link.twig`, a `<button>` uses `partial/button.twig`, and the buttons clone uses `partial/links-nav.twig`. A family or variation that doesn't exist yet gets added with `/wp-styleguide`, never in the pb-row SCSS.
- **Forms:** never hand-build form markup or `.gform_*` classes. Add a `gravity_form_id` field (Step 5) and render it the way `pb-row-form` does:

  ```twig
  {% set gravity_form_id = fields.gravity_form_id %}
  {% if gravity_form_id %}
  <div class="pb-row-[slug]__form w-100">
    {{ function('do_shortcode', '[gravityform id="' ~ gravity_form_id ~ '" title="false" description="false" ajax="true"]') }}
  </div>
  {% endif %}
  ```

  `.gfield` in `src/scss/commons/_form.scss` styles the fields. The pb-row SCSS only lays out the wrapper.
- **Grid:** the row root keeps `container-fluid`, which applies the Figma Margin. Grid-placed children go inside one wrapper with `d-grid grid-column-default grid-gap-default` and their column classes from Grid placement (Step 0). Full-bleed elements sit outside it:

  ```twig
  {% include 'partial/media.twig' with { 'media': background, 'classname': 'pb-row-[slug]__background' } only %}
  <header class="pb-row-[slug]__header d-grid grid-column-default grid-gap-default">
    <h2 class="pb-row-[slug]__title col-span-all col-start-xl-1 col-span-xl-6 ff-heading …">{{ title }}</h2>
    <div class="pb-row-[slug]__intro col-span-all col-start-xl-8 col-span-xl-5">…</div>
  </header>
  ```

- **Text splitting** (Step 0, item 5). Splitting.js runs in JS on every `[data-splitting]` element after each page load and transition (`src/js/core/splitting.js`, plugged in by `WindmillSplitting` in `App.js`). The attribute value picks the method: `wordsMask` (the default: `.word > .wordText`), `words` (`.word`) or `chars` (`.word > .char`). Each span gets `--word-index` / `--char-index`; add `data-splitting-target="#id"` to copy the `--word-total` / `--char-total` counts onto another element.

  ```twig
  <h2 class="pb-row-[slug]__title ff-heading …" data-splitting="wordsMask" data-text-animation="slidein-by-words" data-scroll>{{ title|nl2br }}</h2>
  ```

  - The ready-made reveal is `data-text-animation="slidein-by-words"` (needs `wordsMask`, `data-scroll`). It lives in `src/scss/modules/_text-animation.scss`, whose `@use` is commented out in `src/scss/modules/index.scss` in the boilerplate: uncomment it and list that in the Files table. Tune it per row with `--delay`, `--duration`, `--stagger`, `--easing` on the element.
  - For a custom animation, write it in the row SCSS on `.word` / `.wordText` / `.char` with the index variables, inside `globals.inView` and `mq.motionNoPref`.
  - Splitting in Twig instead (`{{ title|splitting('wordsMask') }}` from `lib/twig/splitting.php`, plus `data-cutter="words"` for line indexes) needs `WindmillCutter`, commented out in `App.js`. Use it only when the user asks for server-side splitting.
  - Never split a heading that holds title highlights or other inline markup without checking the output: words are matched between tags.

- **Naming and semantics:** name BEM elements after what they contain, not their layout: `__header`, `__content`, `__body`, `__footer`, `__media`, `__aside`. Keep `__grid` / `__list` / `__items` for a real collection of repeated smaller elements (cards, logos, stats). Use the matching HTML element when it fits: `<header>` for a heading group (title, intro, CTAs), `<footer>` for closing CTAs or notes, `<ul>`/`<li>` for repeated items, `<figure>` for a visual with a caption, `<aside>` for side content. Use a plain `<div>` otherwise.

**Data attribute reference:**

```twig
{# Module loading #}
data-module="slug"                     {# load JS module class #}
data-ui="slug"                         {# load global UI component #}

{# Scroll integration (LocomotiveScroll) #}
{# pb-row wrapper: use data-scroll only — never add data-scroll-offset by default #}
{# Child elements: never add data-scroll or data-scroll-offset #}
data-scroll                            {# enable scroll tracking #}
data-scroll-call="event-name"          {# emit scroll event on INVIEW #}
data-scroll-offset="100px,0"           {# trigger offset: enter,exit — only when explicitly needed #}
data-scroll-speed="0.5"               {# parallax speed factor #}
data-scroll-repeat="true"             {# re-trigger on each pass #}
data-scroll-target="#selector"        {# watch a different element #}
data-scroll-to                         {# smooth-scroll link anchor #}
data-scroll-id="unique-id"            {# named scroll section #}

{# Animation triggers #}
data-module-delay                      {# apply staggered CSS delay #}
data-cutter                            {# split text into lines for animation — only add when explicitly requested #}
data-cutter-target="#selector"        {# scope cutter to a container #}
data-text-animation="slidein-by-lines" {# animate text when inview — only add when explicitly requested #}
```

## Step 5. ACF Field Group

Create via WordPress Admin → Custom Fields → Add New, OR create a JSON file in `acf-json/`. The field group `location` should target the block by `block == acf/pb-row-[slug]`.

### Two hard rules for every ACF JSON write

**1. Never modify an existing shared clone field group.** The files behind `group_60463adacbef2` (padding_margin), `group_620fcc885ee5d` (colors), `group_623bc7b97135d` (general_settings), `group_60a3c488983d4` (single button), `group_60a3c7724724f` (buttons repeater), and `group_6387c6b218da5` (title highlights) are shared across every pb-row in the theme — editing one of those JSON files changes the fields on every block that clones it. This pb-row's own field group only ever *references* them via `"clone": ["group_xxx"]`; never open or edit the clone target's own file. If a clone group genuinely needs a new sub-field, that's a separate, explicit task the user has to ask for by name — never do it as a side effect of scaffolding a pb-row. The Preflight at the top of this skill checks that these groups exist.

**2. Before writing to any ACF JSON file — new or existing — read it first.** For a brand-new pb-row this just means confirming the filename/slug doesn't already collide with an existing `acf-json/group_*.json`. For an *edit* to an existing pb-row's field group (adding/removing a field on a block that already exists), always `Read` the current file in full immediately before editing it — never construct the new field list from memory or from what was shown earlier in the conversation, since the file may have changed since. Diff what you're about to write against what's actually on disk before saving.

**Always bump `modified` on every write.** Any time an ACF JSON file is created or edited — including edits to an already-existing pb-row's own field group — set `modified` to the current Unix timestamp (`date +%s`) as part of that same write. Never leave a stale or `0` value; ACF uses this field to detect sync conflicts between the JSON file and the database.

### Syncing a JSON file into the database

ACFE autosync writes `acf-json/` from the admin, but a JSON file written by hand isn't in the database until it's synced. Use ACF → Field Groups → Sync, or this wp-cli one-liner from the project root:

```bash
docker compose run --rm -T wp-cli wp eval '$g=json_decode(file_get_contents(get_stylesheet_directory()."/acf-json/group_[id].json"),true); if($p=acf_get_field_group_post($g["key"])) $g["ID"]=$p->ID; $r=acf_import_field_group($g); echo $r["ID"];'
```

- **Find the existing row with `acf_get_field_group_post($key)`, never `acf_get_field_group($key)`.** While the JSON file exists, `acf_get_field_group()` returns the file's copy with `ID => 0`, so `acf_import_field_group()` inserts a second database row with the same key. Each sync then adds another duplicate, and ACF's Sync screen shows the group twice.
- **Check the JSON has `"pll_display_field_instructions": 0` before syncing** (see the template notes below); the database copy takes whatever the file says.
- **Run it once per write, and check the printed ID stays the same between runs.** A new ID means a duplicate was created.
- **Deleting a field group deletes its JSON file.** `ACF_Local_JSON::delete_field_group` matches the file by key, so removing one copy of a duplicated group also removes the file the other copy uses. Before cleaning up duplicates, tell the user; afterwards restore the file with `git checkout -- acf-json/group_[id].json`, then check with `wp post list --post_type=acf-field-group --post_status=any --fields=ID,post_name,post_title` that only one row per key is left.

### Key format

All keys follow: `prefix_` + **13 hex chars**
- Group key: `group_` + 13 hex chars (e.g. `group_633daa822897c`)
- Field key: `field_` + 13 hex chars (e.g. `field_633daadbc112a`)

**How to generate unique IDs:**
```bash
TS=$(printf '%x' $(date +%s))
RAND=$(openssl rand -hex 3 | head -c 5)
echo "group_${TS}${RAND}"
```

### Standard shared clone groups (always include in every pb-row)

| Clone key | Purpose | Field name |
|-----------|---------|-----------|
| `group_60463adacbef2` | Padding & Margin (pt, pb, mt, mb, pt_lg, etc.) | `padding_margin` |
| `group_620fcc885ee5d` | Colors (text-color, bg-color) | `colors` |
| `group_623bc7b97135d` | General Settings (effect, pb_row_id, etc.) | `general_settings` |
| `group_60a3c488983d4` | Single Button/Link (link + style cta/link + variations + icon) | use as sub-field inside repeater |
| `group_60a3c7724724f` | Buttons/Links — repeater of button clones | `[module]_buttons` (seamless clone, module-prefixed) |
| `group_6387c6b218da5` | Title highlights (word color overrides) | `title-highlights` |

### ACF JSON template for a new pb-row block

Save as `acf-json/group_[your-unique-id].json`:

```json
{
    "key": "group_[UNIQUE_13_HEX]",
    "title": "pb-row-[slug]",
    "fields": [
        {
            "key": "field_[UNIQUE_13_HEX_1]",
            "label": "[Human Title]",
            "name": "row_title_[slug]",
            "aria-label": "",
            "type": "row-title",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "translations": "copy_once"
        },
        {
            "key": "field_[UNIQUE_13_HEX_2]",
            "label": "Content",
            "name": "",
            "aria-label": "",
            "type": "accordion",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "open": 1,
            "multi_expand": 0,
            "endpoint": 0
        },
        {
            "key": "field_[UNIQUE_13_HEX_3]",
            "label": "Title",
            "name": "title",
            "aria-label": "",
            "type": "text",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "default_value": "",
            "placeholder": "",
            "prepend": "",
            "append": "",
            "maxlength": "",
            "translations": "copy_once"
        },
        {
            "key": "field_[UNIQUE_13_HEX_7]",
            "label": "Padding & margin",
            "name": "",
            "aria-label": "",
            "type": "accordion",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "open": 0,
            "multi_expand": 0,
            "endpoint": 0
        },
        {
            "key": "field_[UNIQUE_13_HEX_8]",
            "label": "Default Options",
            "name": "padding_margin",
            "aria-label": "",
            "type": "clone",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "clone": ["group_60463adacbef2"],
            "display": "seamless",
            "layout": "block",
            "prefix_label": 0,
            "prefix_name": 0
        },
        {
            "key": "field_[UNIQUE_13_HEX_9]",
            "label": "Colors",
            "name": "",
            "aria-label": "",
            "type": "accordion",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "open": 0,
            "multi_expand": 0,
            "endpoint": 0
        },
        {
            "key": "field_[UNIQUE_13_HEX_10]",
            "label": "Colors",
            "name": "colors",
            "aria-label": "",
            "type": "clone",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "clone": ["group_620fcc885ee5d"],
            "display": "seamless",
            "layout": "block",
            "prefix_label": 0,
            "prefix_name": 0
        },
        {
            "key": "field_[UNIQUE_13_HEX_11]",
            "label": "General Settings",
            "name": "",
            "aria-label": "",
            "type": "accordion",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "open": 0,
            "multi_expand": 0,
            "endpoint": 0
        },
        {
            "key": "field_[UNIQUE_13_HEX_12]",
            "label": "General Settings",
            "name": "general_settings",
            "aria-label": "",
            "type": "clone",
            "instructions": "",
            "required": 0,
            "conditional_logic": 0,
            "wrapper": { "width": "", "class": "", "id": "" },
            "clone": ["group_623bc7b97135d"],
            "display": "seamless",
            "layout": "block",
            "prefix_label": 0,
            "prefix_name": 0
        }
    ],
    "location": [
        [
            {
                "param": "block",
                "operator": "==",
                "value": "acf\/pb-row-[slug]"
            }
        ]
    ],
    "menu_order": 0,
    "position": "normal",
    "style": "default",
    "label_placement": "left",
    "instruction_placement": "label",
    "hide_on_screen": "",
    "active": true,
    "description": "",
    "show_in_rest": 0,
    "acfe_autosync": ["json"],
    "acfe_form": 0,
    "acfe_display_title": "",
    "acfe_meta": "",
    "acfe_note": "",
    "pll_display_field_instructions": 0,
    "modified": 1700000000
}
```

> Insert the fields derived from the Step 0 scan (or the user's field spec) between the `title` field and the `Padding & margin` accordion above.

> **`modified` field:** Always set to the current Unix timestamp when creating or editing. Run `date +%s` and paste the result. Never leave it as `0` — ACF uses this to detect sync conflicts.

> **`pll_display_field_instructions` field (required, always `0`):** Every field group JSON this skill creates or edits has the group-level key `"pll_display_field_instructions": 0` (sibling of `modified` / `active` / `location`), never `1` or `true`. The project never uses this Polylang Pro feature (translation instructions shown under each field label). Polylang treats a **missing** key as on (`?? 1` in `Translation_Instructions.php`), so leaving it out turns it on. That includes edits to existing groups: when touching a boilerplate or clone group that has `1` or no key, set it to `0`. Saving a group from the ACF admin can drop the key from the JSON: after any admin save or Sync, check the file still has it and put it back if not. Only at the group root, never on individual fields.

### Field naming conventions

**Primary heading field:** Always use `name: "title"` — never `label`, `heading`, `subtitle`, `eyebrow`, or any other synonym. This applies in ACF JSON and in Twig (`fields.title`). This is the case even when the design shows it as an eyebrow, label, or subheading.

**Eyebrow / overline field:** When the design has a small label sitting above the main heading (an eyebrow, overline, kicker — e.g. "CONTEXT ENGINE" above a title), always name that ACF field `name: "subtitle"` — never `eyebrow`, `overline`, `kicker`, or `label`. This applies in ACF JSON and in Twig (`fields.subtitle`). Note this is distinct from the primary heading rule above: `title` is reserved for the main heading itself, `subtitle` is reserved for this separate overline field when one exists.

**Render the eyebrow with `partial/eyebrow.twig`**, never with hand-built markup or row SCSS. The partial carries the shared style (Eyebrow type combo, 8px square dot, 12px gap; `src/scss/modules/_eyebrow.scss`). Pass the label colour in `classname` and the dot colour as a `$colors` key in `dot_color` (default `color-blue`), both read from Figma:
```twig
{% set subtitle = fields.subtitle %}
{% include 'partial/eyebrow.twig' with { 'text': subtitle, 'classname': 'pb-row-[slug]__subtitle color-blue' } only %}
{% include 'partial/eyebrow.twig' with { 'text': subtitle, 'dot_color': 'color-error', 'classname': 'pb-row-[slug]__subtitle color-grey-light' } only %}
```
In the Styleguide elements table, list it as `partial/eyebrow.twig` with its label and dot colours.

**When to add the title-highlights clone field:** only when the Figma design (or a description of it) shows an actual **color variation within a heading** — part of an h1/h2/h3 rendered in a different color than the rest (e.g. "Engineered for AI agents" in tan/brand color, "in mission-critical healthcare settings" in near-black, same line). When you see that, add the `[module]_title_highlights` clone field for that heading automatically — don't wait to be asked. Conversely, **do not add this field by default** to every pb-row title "just in case" — a plain single-color heading gets no highlights field at all. Scanning a Figma frame's text node styles (multiple `<span>`s with different `text-[color:...]` in the `get_design_context` output, as in the worked example above) is the reliable signal; a flat image needs a visual check for the same thing. Only count it when the span colours map to different `$colors` tokens (or differ clearly by eye); near-identical values (e.g. `#ffffff` vs `#fefefe`) are a designer artefact: ignore them, or ask if unsure.

**Seamless clone fields must have a unique, module-prefixed name.** When a clone field uses `"display": "seamless"`, ACF merges the cloned group's sub-fields directly into the parent field group. If the clone field's own `name` collides with any sub-field name from the cloned group, data will be overwritten or lost. Always prefix the clone field name with the module slug:

| Cloned group | Default name to avoid | Safe module-prefixed name |
|---|---|---|
| `group_6387c6b218da5` (Title highlights) | `title_highlights` | `[module]_title_highlights` e.g. `stats_title_highlights` |
| `group_60a3c7724724f` (Buttons) | `buttons` | `[module]_buttons` e.g. `hero_buttons` |

**Exact ACF JSON for the title-highlights clone field** (copy verbatim, only change `key` and `name`):
```json
{
    "key": "field_[UNIQUE_13_HEX]",
    "label": "Title highlights",
    "name": "[module]_title_highlights",
    "aria-label": "",
    "type": "clone",
    "instructions": "",
    "required": 0,
    "conditional_logic": 0,
    "wrapper": { "width": "", "class": "", "id": "" },
    "clone": ["group_6387c6b218da5"],
    "display": "seamless",
    "layout": "block",
    "prefix_label": 0,
    "prefix_name": 0
}
```

With `prefix_name: 0`, seamless clone sub-fields keep their **original names** from the cloned group — the clone field's own `name` only prevents ACF admin collisions, it does not rename the sub-fields. In Twig, always read via the original cloned field name, then assign to a module-prefixed variable:
```twig
{% set stats_title_highlights = fields['title-highlights'] %}
```

**Title highlights and text replacement are the same pattern.** Both `group_6387c6b218da5` (title highlights) and any text-replacement clone group work identically — they add word-level color overrides to a heading. Always give the seamless clone field a unique name prefixed with the module slug. Use the same Twig filter: `{{ title|title_highlights([slug]_title_highlights) }}`.

### Parsing user-provided field lists

When the user provides a field spec (in `$ARGUMENTS` or by chat), map it to ACF types using this table:

| User says | ACF type | Notes |
|-----------|----------|-------|
| `title`, `name`, `label`, `text` | `text` | |
| `description`, `textarea` | `textarea` | `new_lines: "wpautop"` |
| `wysiwyg`, `editor`, `content`, `rich text` | `wysiwyg` | `toolbar: "basic"`, `media_upload: 0` |
| `description (textarea/wysiwyg)` | `wysiwyg` | when both are mentioned, prefer wysiwyg |
| any visual: `image`, `photo`, `logo`, `picture`, `avatar`, `icon`, `video`, `media`, `background`, `animation` | `media` (custom MILL3 field, `"type": "media"`) | The default for every visual. Ask formats and variants for each field (see "Custom MILL3 media field" below). Core `image` only when the user explicitly asks for it |
| `form`, `contact form`, `gravity form` | `number`, `name: "gravity_form_id"` | label "Gravity Form ID". Twig: Forms in Step 4b's "Styleguide conventions in markup" |
| `link`, `url`, `cta`, `button` | `link` | `return_format: "array"` |
| `buttons (use clone field button)` | `clone` | `clone: ["group_60a3c7724724f"]`, `display: "seamless"`, `name: "[module]_buttons"` — In Twig: `{% set buttons = fields.buttons %}` then `{% include 'partial/links-nav.twig' with {'buttons': buttons, 'classname': '...'} only %}` |
| `true/false`, `toggle`, `checkbox`, `boolean` | `true_false` | `ui: 1` |
| `select`, `dropdown` | `select` | add `choices` from user hints |
| `[name] (repeater > field1, field2)` | `repeater` with sub_fields | parse comma-separated sub-fields recursively |
| `[name] (group > field1, field2)` | `group` with sub_fields | |
| `number`, `range` | `number` or `range` | |
| `color` | `color_picker` | |
| `date` | `date_picker` | |
| `file`, `attachment`, `document` | `file` | `return_format: "array"` |

**Repeater notation:** `clients (repeater > title, image)` means:
- Top-level field: `clients`, type `repeater`
- Sub-fields: `title` (text), `image` (media — ask formats and variants)

**Always add the three standard accordion + clone blocks** at the end of every pb-row field list (padding_margin, colors, general_settings).

**Also generate the matching Twig variables and markup** for every field provided:
- `text` / `textarea` / `wysiwyg` → `{% set varname = fields.varname %}`
- `image` (only when the user explicitly asked for core image) → `{% include 'partial/image.twig' with {'image': varname, 'lazyload': true} only %}`
- `gravity_form_id` → the `do_shortcode` block in Step 4b (Forms)
- `media` → see "Custom MILL3 media field" below — always `{% include 'partial/media.twig' with {'media': varname, ...} only %}`, never a plain `{% include 'partial/image.twig' ... %}` and never a hand-rolled `is_video`/`is_rive` branch — `media.twig` already does that dispatch
- `repeater` → `{% for item in items %}` loop with sub-field access
- `link` → `{% include 'partial/link.twig' with {'link': varname.url, 'title': varname.title, 'target': varname.target, 'style': '…'} only %}` (guarded by `{% if varname %}`)
- `true_false` → `{% if varname %}` conditional

### Custom MILL3 media field — use this instead of the core `image`/`file` picker

The theme registers its own ACF field type, `"type": "media"` (class `MILL3_acf_field_media`, `wp-content/themes/${THEME_NAME}/lib/acf-fields/media/media-field.php`). **Use it for every visual field**, including logos, avatars and icons, and render it with `partial/media.twig`. Use core `image` only when the user explicitly asks for it. Model new usage on an existing block that uses `"type": "media"` (grep `acf-json/` and `acf-imports/` for `"type": "media"` for a current example).

**Ask which formats and variants are needed for each media field before setting its flags; don't assume a default list.** Every `media` field needs an explicit `mime_types` value, and the Figma design alone can't tell you what an editor should be allowed to upload later. Before writing the field, use `AskUserQuestion` (multi-select) covering:
- **Formats** — at least: **Image** (jpg/png/webp), **SVG**, **MP4 video**, **Rive animation** (`.riv`) — plus any narrower split the user asked for by name (e.g. "PNG only"). **Never offer WebM** — it's a selectable checkbox in the ACF field's own "Allowed File Types" setting, but the theme's `is_video()` filter (`lib/twig/file-filters.php`) only detects `.mp4`; a `.webm` upload silently falls through `partial/media.twig`'s dispatch into the image/`<picture>` branch and breaks rendering. Don't put `webm` in `mime_types` until that filter is extended to cover it — treat MP4 as the only video format until then, even if the user asks for WebM specifically (tell them why).
- **Mobile variant** — does an editor need to swap in a different crop/asset below the mobile breakpoint? Defaults to **yes** whenever Image/SVG is included, unless the user says the field never needs a distinct mobile crop.
- **Tablet variant** — a *second*, separate breakpoint override (not the same flag as mobile). Without it, md–lg viewports render the desktop `file`. Default to **yes** when the tablet frame shows a different crop/aspect, otherwise **no** unless the user asks for one.
- **Dark mode variant** — a second file shown under `prefers-color-scheme: dark` (or the manual theme toggle). Default to **no** unless the design has visible light/dark art, or the user asks.
- **Poster** (MP4 only) — a still image shown before the video plays. Ask, or default to yes when MP4 is included.

Then map the answers to the field's flags (all default `false`/`0` in `media-field.php` — only turn on what was actually asked for):

| Flag | Turn on when |
|---|---|
| `mime_types` | always — comma list from the chosen formats, e.g. Image + MP4 → `"jpg,png,webp,mp4"`; PNG-only → `"png"`. Never `webm` (see Formats above) |
| `show_poster` | MP4 included and a poster was requested (or defaulted) |
| `show_mobile_img` / `show_mobile_video` / `show_mobile_rive` | mobile variant requested, one flag per format actually in `mime_types` |
| `show_tablet_img` / `show_tablet_video` / `show_tablet_rive` | tablet variant requested, same per-format rule |
| `show_dark_mode` | dark-mode variant requested — adds `file_dark` (+ `mobile_dark`/`tablet_dark` if those are also on) |

Don't include a format in `mime_types` the user didn't ask for, and don't turn on a `show_*` flag for a format that isn't in `mime_types` — e.g. `show_mobile_rive` is meaningless on a photo-only field.

**What it stores.** A single `media` field returns one object (not a sub-field group) with up to eight keys, all governed by the flags above:

| Key | Present when | Shape |
|---|---|---|
| `file` | always (the field's core value) | attachment array (or URL/ID, per `return_format`) — image, video, SVG, or Rive (`.riv`) depending on `mime_types` |
| `mobile` | any `show_mobile_*: 1` | attachment array — mobile-breakpoint override of `file` |
| `tablet` | any `show_tablet_*: 1` | attachment array — tablet-breakpoint override of `file` |
| `file_dark` | `show_dark_mode: 1` | attachment array — dark-mode counterpart of `file` (not available for Rive) |
| `mobile_dark` | `show_dark_mode: 1` **and** a mobile flag on | attachment array — dark-mode counterpart of `mobile` |
| `tablet_dark` | `show_dark_mode: 1` **and** a tablet flag on | attachment array — dark-mode counterpart of `tablet` |
| `poster` | `show_poster: 1` | attachment array — poster image for a video `file` |
| `rive_playback` | always | int — `0` = Default, `1` = Restart when visible |

**Exact ACF JSON for a `media` field** (copy verbatim, only change `key`/`name`/`label`/`mime_types`/the `show_*` flags per the table above):
```json
{
    "key": "field_[UNIQUE_13_HEX]",
    "label": "[Human Label]",
    "name": "[field_name]",
    "aria-label": "",
    "type": "media",
    "instructions": "",
    "required": 0,
    "conditional_logic": 0,
    "wrapper": { "width": "", "class": "", "id": "" },
    "mime_types": "jpg,png,webp,mp4",
    "show_poster": 0,
    "show_mobile_img": 1,
    "show_mobile_video": 1,
    "show_mobile_rive": 0,
    "show_tablet_img": 0,
    "show_tablet_video": 0,
    "show_tablet_rive": 0,
    "show_dark_mode": 0,
    "return_format": "array",
    "library": "all",
    "min_size": "",
    "max_size": "",
    "allow_in_bindings": 0
}
```
For a current example, grep `acf-json/` and `acf-imports/` for `"type": "media"`. All 8 `show_*` flags are always present in the JSON (ACF writes `false`/`0` explicitly), never omitted even when unused.

**Twig usage — always a single `partial/media.twig` include, never a hand-rolled `is_video`/`is_rive` branch:**
```twig
{% set media = fields.[field_name] %}

{% include 'partial/media.twig' with {
  'media': media,
  'tagname': 'figure',
  'classname': 'pb-row-[slug]__media',
  'child_classname_prefix': 'pb-row-[slug]__media',
  'is_preview': is_preview,
  'playOnEnter': true,
  'pauseOnExit': true
} only %}
```
`partial/media.twig` (`templates/partial/media.twig`) is the theme's dispatcher: it reads `media.file` and branches internally to `partial/rive-animation.twig`, `partial/video.twig`, or a bespoke `<picture>` via `partial/picture.twig` — including wiring `mobile`/`tablet`/`file_dark`/`mobile_dark`/`tablet_dark` art-direction, aspect-ratio custom properties, and lazyload/scroll targets. It guards `{% if media and media.file %}` itself, so no wrapping `{% if media %}` is needed. **Never** hand-roll `{% if media.file|is_rive %}…{% elseif media.file|is_video %}…{% else %}…{% endif %}` in a new block — read the full parameter list in `media.twig`'s own header comment (`img_sizes`, `img_options`, `rive_options`, `video_options`, `set_box_aspect_ratio`, `lazyload_target`, `scroll_target`, etc.) before adding anything beyond the common params shown above.

**`partial/media.twig` parameters** (from its header comment; re-read it if the partial changed):

| Param | Default | Use |
|---|---|---|
| `media` | required | the `media` field value. Renders nothing without `media.file` |
| `tagname` | `figure` | wrapper tag. Use `div` when the visual is decorative or inside another `figure` |
| `classname` | null | extra classes on the wrapper (which always has `media`) |
| `child_classname_prefix` | `media` | child classes become `{prefix}__animation` (Rive), `__video`, `__picture` / `__img`. Set it to the row's BEM element so the row SCSS can target the child |
| `attributes` | `[]` | raw `key="value"` strings on the wrapper. A `style="…"` entry is merged with the ratio vars |
| `is_preview` | false | pass the block's `is_preview` (editor preview: video doesn't autoplay) |
| `module` | null | the calling JS module instance, for Rive/video play/pause wiring |
| `set_box_aspect_ratio` | true | adds `box-auto` plus `--ratio-xs/md/xl` from the uploaded files' ratios. Set `false` when the row SCSS sizes the media itself (absolute cover, fixed height, `object-fit`) |
| `lazyload` | true | `false` for above-the-fold media (hero) |
| `lazyload_target` / `scroll_target` / `scroll_root` | null | CSS selectors forwarded as `data-*` attributes to the Rive/video/image options |
| `playOnEnter` / `pauseOnExit` | false / true | Rive and video playback on viewport enter/exit |
| `img_sizes` | `['100vw']` | `sizes` per slot `[0, 576, 768, 1024, 1200, 1441, 1800]`px, `null` reuses the previous slot. Derive it from the column span (e.g. `['100vw', null, '50vw']`) |
| `img_options` / `rive_options` / `video_options` | `{}` | merged into the branch's own options (`alt`, `img_attributes`, `stateMachines`, …) |

Variants: `mobile` covers slots below 768px, `tablet` 768–1199px (md, lg), `file` 1200px and up. The image branch switches with `<source media>`; video and Rive switch in JS.

**SCSS it relies on.** `src/scss/modules/_media.scss` (`position: relative` on `.media` unless a `position-*` class is set; maps `--ratio` from `--ratio-xs/md/xl` for `box-auto`) and `_links-nav.scss` are imported from `src/scss/modules/index.scss`. The boilerplate ships those `@use` lines commented out: check them before relying on `box-auto` or the links-nav layout. If they're off, either uncomment them (list it in the plan's Files table) or set `set_box_aspect_ratio: false` and size the media in the row SCSS. The `.box-auto` utility alone (`aspect-ratio: var(--ratio)`) does nothing without `--ratio`.

**Row SCSS patterns:**
- Cover background: `set_box_aspect_ratio: false`, then `__media { position: absolute; inset: 0; }` and `__media__img, __media__video { width: 100%; height: 100%; object-fit: cover; }` (Rive: size the `__media__animation` canvas the same way).
- In-flow full-bleed media inside `.container-fluid`: `margin-inline: calc(-1 * var(--container-fluid-margin))`.

### Common field types quick reference

| Type | Key | Notable properties |
|------|-----|-------------------|
| Text | `"type": "text"` | `default_value`, `placeholder`, `maxlength` |
| Textarea | `"type": "textarea"` | `rows`, `new_lines: "wpautop"` |
| WYSIWYG | `"type": "wysiwyg"` | `toolbar: "basic"`, `media_upload: 0` |
| Image | `"type": "image"` | `return_format: "array"`, `preview_size: "medium"`. Only when the user explicitly asks for core image; otherwise use Media |
| Media (custom MILL3) | `"type": "media"` | `mime_types`, `show_poster`, `show_mobile_img/video/rive`, `show_tablet_img/video/rive`, `show_dark_mode`, `return_format: "array"` — flexible image/video/Rive field with mobile/tablet/dark-mode variants, rendered via `partial/media.twig`; see "Custom MILL3 media field" above; **default choice for every visual** |
| File | `"type": "file"` | `return_format: "array"`, `mime_types: "mp4"` — plain core file picker, only when the custom `media` field above doesn't apply (e.g. a downloadable PDF/document) |
| URL | `"type": "url"` | `default_value`, `placeholder` |
| True/False | `"type": "true_false"` | `default_value: 0`, `ui: 1` |
| Select | `"type": "select"` | `choices: {"val": "Label"}`, `default_value`, `return_format: "value"` |
| Button Group | `"type": "button_group"` | `choices`, `layout: "horizontal"`, `default_value` |
| Range | `"type": "range"` | `min`, `max`, `step`, `default_value` |
| Repeater | `"type": "repeater"` | `sub_fields: [...]`, `layout: "block"`, `min`, `max` |
| Clone | `"type": "clone"` | `clone: ["group_xxx"]`, `display: "seamless"` |
| Accordion | `"type": "accordion"` | `open: 0`, `endpoint: 0` (organizer, no name) |
| Tab | `"type": "tab"` | `placement: "top"`, `endpoint: 0` (organizer, no name) |
| Link | `"type": "link"` | `return_format: "array"` |

---

## Checklist

- [ ] Preflight: the six shared ACF clone groups exist (otherwise stop)
- [ ] Step 0 answered: row name/slug, one Figma link per breakpoint (missing frames listed), special features, SCSS y/n, variations y/n (+ a screenshot for each)
- [ ] Each frame scanned: fields, styleguide elements, grid placement (layout guide read with `use_figma`)
- [ ] Formats and variants asked for each `media` field
- [ ] Text splitting asked for each heading; `_text-animation.scss` import checked when `slidein-by-words` is used
- [ ] Files, fields and styleguide elements tables shown and confirmed **before** any file below is created
- [ ] Token keys added to `src/scss/_lib/vars/` (no existing key changed, `_breakpoints.scss` and `cssvars` untouched)
- [ ] _(if a Figma/image reference was given)_ `acf-json/thumbnails/pb-row-[slug].png`, filename matching the block slug
- [ ] _(if SCSS)_ `src/scss/page-builder/_pb-row-[slug].scss` (barebone) + `@use "pb-row-[slug]"` in `src/scss/page-builder/index.scss`
- [ ] `templates/page-builder/pb-row-[slug]/block.json`
- [ ] `templates/page-builder/pb-row-[slug]/pb-row-[slug].twig`: combos, colour utilities, link.twig/button.twig/links-nav.twig, `media.twig`, semantic grid wrapper (`<header class="…__header d-grid …">`) with column classes, Gravity Forms via `do_shortcode`
- [ ] `acf-json/group_[unique-id].json`: `modified` = `$(date +%s)`, group-level `"pll_display_field_instructions": 0` (never 1, never missing)
- [ ] _(if synced from wp-cli)_ looked up with `acf_get_field_group_post()`, one database row per key afterwards
- [ ] _(only for Other / custom JS)_ `src/js/modules/pb-row-[slug]/index.js` + `"modules/pb-row-[slug]"` in `src/js/modules/index.chunks.js`
- [ ] `npm run build` passes
- [ ] Tested in the ACF block preview (`is_preview` mode)