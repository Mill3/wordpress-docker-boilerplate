---
description: Scaffold a new page-builder row (pb-row) for this project's Mill3 WP theme (theme folder resolved from THEME_NAME in .env). Asks for row name, Figma/image reference, and JS/SCSS needs if not given, then confirms a plan and field list before creating any file.
argument-hint: [slug] [Figma URL] [field spec, e.g. "clients (repeater > name, logo)"]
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
- Figma URL — a slice, frame, or component link; a flat image works too if pasted instead
- field spec — plain-text field list, e.g. `"clients (repeater > name, logo)"` — see the field-spec table in Step 5 for the full syntax (image/video/link/repeater/group/select/etc.)

**What it does, in order:**
1. Asks for anything missing: row name, Figma/image reference (or none), whether a JS module is needed, whether a dedicated SCSS module is needed, and whether the row has multiple visual variations (requesting a screenshot per variation if so).
2. If a Figma URL was given, also asks (optionally) for matching Mobile/Tablet Figma links, pulls design context for each (handling slice nodes via a metadata fallback), grabs a preview screenshot, and scans the design for fields and font-sizes per breakpoint — including detecting split-color headings that need the title-highlights clone field.
3. Shows a plan table + full field table and **waits for your go-ahead** before creating anything.
4. Creates, conditionally: JS module + registry entry, SCSS partial + barrel import, Twig template, ACF field-group JSON, and an ACF picker thumbnail.

**Examples:**
```
/wp-create-pb-row
/wp-create-pb-row featured-clients https://figma.com/design/.../?node-id=123-456
/wp-create-pb-row testimonials "" "testimonials (repeater > quote, author, avatar)"
```
---

## Step 0. Gather requirements

Use the arguments above (slug, Figma URL, field spec) as the starting brief for this pb-row: $ARGUMENTS

If `$ARGUMENTS` is empty, or is missing any of the four items below, use the `AskUserQuestion` tool to collect them in one batch before doing anything else. Don't proceed on assumptions for these — they change which files get created.

1. **Row name** — the human title and/or slug (e.g. "Featured Clients" → `pb-row-featured-clients`). If only a human title is given, derive the kebab-case slug from it and confirm.
2. **Figma reference** — accept either:
   - a **Figma URL** (slice, frame, or component — a slice is fine, see handling below), or
   - a **pasted/uploaded image** (a flat screenshot/export with no live Figma node), or
   - **none** — proceed from a plain text description instead.

   **If a Figma URL was given, also ask (optionally) for Mobile and Tablet Figma links** for the same section — separate frames/slices at those breakpoints, if the designer made them. These drive the responsive `fz-*` classes in Step 4 (see Typography utility classes). Don't block on this — if the user skips it or has none, proceed with the one (desktop) reference only; see the fallback rule below.
3. **Does this row need a JS module?** — yes/no. Default to **no** unless the design clearly requires runtime behavior CSS can't do (drag/scroll carousel, chart drawn from data, anything stateful). If unsure from the description alone, ask rather than guess.
4. **Does this row need a dedicated SCSS module?** — yes/no. Default to **yes** (barebone `_pb-row-[slug].scss`, per Step 3) since almost every row needs at least a layout shell; only skip it if the user says the row purely reuses existing utility classes with no bespoke layout.
5. **Does this row have multiple visual variations** — different layouts, states, or styles the same block should support (e.g. light/dark, with/without media, card vs. list)? Default to **no** unless the user mentions it or the primary reference itself clearly shows more than one look for the same row. If yes, **ask the user to provide a screenshot for each named variation** (a Figma link works too, but a flat screenshot paste is fine and often faster) — don't guess at a variation's appearance from the primary reference alone. See Handling design variations below.

Don't block indefinitely — if the user has no Figma reference and no strong opinion on JS/SCSS, take the stated defaults and move on.

### Handling the Figma reference

**If a Figma URL was given:**

1. Load the `figma-design-to-code` skill, then call `get_design_context` on the node.
2. **If the node is a Slice** (`get_design_context` errors with "node type not supported"), that's expected — slices are export-crop markers, not real layers. Fall back to `get_metadata` to locate the underlying frame(s) at the same canvas position (cross-reference the slice's `x`/`y`/`width`/`height` against sibling nodes — parse the page metadata as XML and find nodes whose bounds match). Run `get_design_context` on those real frames instead to get field-worthy structure.
3. **Preview image — grab it regardless of node type.** `get_screenshot` works directly on a Slice (unlike `get_design_context`), so use it to capture the pb-row's preview image even when the design itself required the frame fallback above. Download the returned asset URL to a file before it expires.
4. **Scan for required fields** using the mapping table in Step 5 (repeaters for repeating groups, `title` for the primary heading, image fields for photos, etc.). Also check every h1/h2/h3 for **partial color variation within the text** — if part of the heading is a different color (see the title-highlights rule in Step 5's Field Naming Conventions), add the title-highlights clone field for it; otherwise don't. **Also record each text node's font-size** while you're in there — you'll need it in Step 4 to apply the theme's `fz-[size]` utility classes on the generated markup (see Typography utility classes in Step 4); don't leave every heading/paragraph with only a bare BEM class and no sizing.
5. **Save the same preview image as the block's ACF thumbnail.** Copy/convert the downloaded screenshot to `wp-content/themes/${THEME_NAME}/acf-json/thumbnails/pb-row-[slug].{png|jpg|webp}` — the filename's slug must exactly match the block slug (`acf_block_example()` in `lib/acf.php` matches by regex against the block name, with optional `-01`, `-02`… suffixes for multiple preview frames). This is what makes the design show up as the block's picker thumbnail in the editor.

**If Mobile and/or Tablet Figma links were also given**, run the same `get_design_context` scan (with the same slice-fallback handling from step 2) against each of those nodes, matching up the same text elements by name/position. Record font-size per breakpoint per element — you'll map them to `fz-[mobile]` / `fz-md-[tablet]` / `fz-xl-[desktop]` in Step 4. **If that step was skipped** (no mobile/tablet link provided), don't guess at responsive variation — set a single bare `fz-[size]` from the one reference you have (no breakpoint infix) and say so in the plan summary; the developer corrects the responsive breakpoints later.

### Handling design variations

**If the row has variations** (Step 0, item 5):

1. For each named variation, get a reference the same way as the primary design — a Figma link goes through the same `get_design_context` (+ slice fallback) + `get_screenshot` flow above; a pasted screenshot is read directly (Read tool). Scan each variation for fields/font-sizes the same way as the primary reference, but only note what's *different* from the base layout — don't re-derive fields that are identical across variations.
2. Model the variation choice as a single `select` or `button_group` ACF field (e.g. `name: "layout"` or `"variation"`), with one choice per named variation — placed between `title` and the fields that differ by variation, per Step 5's field table. Fields common to every variation stay outside any conditional; only fields unique to a specific variation get scoped to it.
3. In Twig, branch on that field with `{% if layout == 'x' %}…{% elseif layout == 'y' %}…{% endif %}` (mirrors the existing `pb-row-medias.twig` switch between its `slider`/`ticker`/`grid` layouts) — don't duplicate the entire template body per variation when only a portion of the markup actually changes.
4. Multiple preview screenshots can all become the block's ACF thumbnail at once — `acf_block_example()` already matches numbered suffixes (`pb-row-[slug]-01.png`, `-02.png`, …), so save one thumbnail file per variation using that convention rather than picking only one to represent the block.
5. Call out each variation explicitly in the plan table (name + which fields/markup differ) before creating any file — this is exactly the kind of judgment call Step 0's plan confirmation exists to catch.

**Flag content that looks like a cluster of small fields but is actually one media upload — don't decide silently, ask.** Some design regions read visually as several discrete pieces (numbers, tick marks, axis labels, dots, connecting lines, badges arranged in a chart-like layout) but are really a single exported graphic — a chart, sparkline, illustration, or icon composition — that no editor will realistically hand-build field-by-field. This applies whether the field list is coming from a Figma scan, a flat-image scan, or the user's own plain-text spec. When you hit one of these ambiguous regions, use `AskUserQuestion` before it goes in the plan table: describe the region and offer the two readings, e.g. "single image/SVG upload for the whole graphic" vs. "N separate fields for the individual values/labels." Example: a card's trend-line-with-dots-and-date-labels area (see the red-boxed region in a worked pb-row-context-slider example: axis labels "500 mg / 850 mg / 850 mg / 1000 mg" plus a connecting line plus dots) is a single exported chart image, not four separate number fields plus a generated line — ask rather than defaulting to either shape.

**If a flat image was given instead (no live Figma node):** read it directly (Read tool) and scan it visually for the same field list. There's no design-context call available, so be explicit with the user that colors/fonts/exact spacing are eyeballed from the flat image rather than pulled as real tokens — offer to reconcile against the theme's SCSS design tokens once the file exists. Still copy/save that same image as the ACF thumbnail (`acf-json/thumbnails/pb-row-[slug].{png|jpg|webp}`) — no export step needed, it's already a flat file.

**If no reference was given:** proceed from the plain description only; skip the thumbnail file entirely (no `acf_block_example` entry — the block picker just won't show a preview for it).

### Confirm the full plan before creating any file

Before writing a single file (Steps 1–5), post one summary and get an explicit go-ahead. Two parts:

**1. Plan table** — what's about to be created:

| | |
|---|---|
| Slug | `pb-row-[slug]` |
| JS module | yes/no — `src/js/modules/pb-row-[slug]/index.js` |
| SCSS module | yes/no — `src/scss/page-builder/_pb-row-[slug].scss` |
| Figma reference | Desktop URL / image / none — plus Mobile/Tablet URLs if provided |
| Variations | none — or list each named variation and its reference (screenshot/URL) |
| ACF thumbnail | `acf-json/thumbnails/pb-row-[slug].png` (or "none — no reference given"; one file per variation, `-01`/`-02`… suffixed, if variations exist) |
| Block registration | `templates/page-builder/pb-row-[slug]/block.json` |
| Twig template | `templates/page-builder/pb-row-[slug]/pb-row-[slug].twig` |
| ACF field group | `acf-json/group_[id].json` |

**2. Field table** — whether the fields came from a Figma scan, an image scan, or the user's own field spec, compile the full table (name, ACF type, notes — same shape as the tables in Step 5), including the standard `padding_margin` / `colors` / `general_settings` clones.

**Wait for a go-ahead or corrections before touching the filesystem.** This is the step most likely to need a judgment call (e.g. collapsing an inconsistent "number + unit" into one text field vs. two, whether something is a repeater vs. a fixed set of fields, or whether a chart-like cluster of numbers/lines/labels is one media field vs. several — see the flag-ambiguous-clustered-content rule above) — don't guess past it silently, and don't create any file until the user confirms this summary. Any field going in as the custom `media` type also needs its allowed formats asked about (see "Custom MILL3 media field" in Step 5) before it goes in the field table — the plan should show the real `mime_types` the user chose, not a guessed default.

---

## Step 1. JS Module — `src/js/modules/pb-row-[slug]/index.js` _(only if Step 0 said yes)_

Create this file and register it (Step 2) only if the user answered "yes" to the JS module question in Step 0.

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

Import it in `src/scss/page-builder/index.scss` (the barrel file, not App.scss directly).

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
{% set title_highlights = fields['title-highlights'] %}
{# ...remaining fields per Step 5 field list... #}

{% block row_wrapper %}
<div
  id="{{ udid }}"
  class="pb-row pb-row-[slug] container-fluid {{ classname }}"
  data-module="pb-row-[slug]"
  data-scroll
  {{ attributes|join(' ') }}
>

  {% if title %}
  <h2 class="pb-row-[slug]__title">{{ title|title_highlights(title_highlights) }}</h2>
  {% endif %}

  {# ...repeater loops, images, buttons per Step 5 field list... #}

</div>
{% endblock %}
```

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
{% include 'partial/button.twig' with { 'link': cta } only %}
{# ↑ for ACF link fields (return_format: array): passes the whole field object #}

{% include 'partial/link.twig' with { 'link': url, 'title': 'Label', 'style': 'link' } only %}
{# ↑ for raw URLs (e.g. post.link, a hardcoded href): pass URL + title manually #}
{#
  partial/link.twig — all parameters:
    link        (string)  URL — required
    title       (string)  Link text — required
    style       (string)  'cta' | 'link' | 'social' — adds --[style] modifier to .btn class
    variation   (string)  space-separated modifiers — appended as --[style]-[variation] class
    classname   (string)  extra classes on the <a>
    target      (string)  e.g. '_blank'
    aria_label  (string)  overrides the default aria-label (defaults to title)
    icon        (string)  SVG icon slug from src/svg/[icon].svg
    id          (string)  sets id attribute
    attributes  (array)   extra raw HTML attributes
#}

{# Title heading — always h2, except pb-row-hero which uses h1. fz-*/ff-* sizes come from the Figma scan — see Typography utility classes below #}
<h2 class="pb-row-[slug]__title ff-heading fz-24 fz-md-32 fz-xl-40">{{ title|title_highlights([slug]_title_highlights) }}</h2>
{# Use |splitting('wordsMask') only when data-cutter is also present (explicitly requested) #}
```

**Typography utility classes — apply font-size from the Figma scan:**

The theme generates responsive font-size utility classes from a fixed scale — `fz-{size}` for the default (mobile-first) breakpoint, `fz-{bp}-{size}` for each larger breakpoint. **Always apply these classes directly on the Twig element**, alongside its BEM class — don't leave font-size entirely to the barebone SCSS partial. This is the established pattern already used elsewhere in the theme, e.g. `pb-row-text-simple.twig`'s `<h2 class="...__title ff-heading fz-24 fz-lg-36 lh-none m-0">` and `<div class="...__text fz-16 fz-xl-18 lh-relaxed ...">`.

- **Available scale** (`src/scss/_lib/vars/_typography.scss`, `$font-size`): `12`, `14`, `15`, `16`, `18` (aliased `base`), `20`, `24`, `36`, `48` — all px. Classes: `.fz-12` … `.fz-48`.
- **Breakpoint infixes** (`$grid-breakpoints`): `xs` (0, no infix — the default/mobile size), `md` (768px), `lg` (1024px), `xl` (1200px), `xxl` (1441px), `xxxl` (1800px). A size that only applies at `lg`+ is `fz-lg-{size}`.
- **Font-family classes** (`$font-family`): `ff-heading` (NaN Serf B Text), `ff-body` (Circular XX), `ff-mono` (Circular XX Mono).
- **Text-transform classes** (`$text-transform`): `tt-uppercase`, `tt-lowercase`, `tt-capitalize`, etc.

**How to derive the classes from a Figma scan:**
1. For every text node, read the font-size `get_design_context` reports — either from its per-style breakdown (e.g. `"Heading 4: Font(... size: 40 ...)"`) or from the Tailwind `text-[Npx]` classes on the returned `<p>`/`<span>` elements.
2. **Always use the exact measured value — never round or snap to the nearest existing scale value.** If that exact size isn't already a key in `$font-size` (e.g. Figma shows `40px` but the scale only has `36`/`48`), don't silently substitute the closest one. Flag it in the field table / plan summary instead: the class (`fz-40`) still goes in the Twig markup you write, but note clearly that `40: 40px` needs to be added to `$font-size` in `src/scss/_lib/vars/_typography.scss` before `.fz-40` actually generates CSS. **Don't edit that shared token file yourself** — same as the shared ACF clone groups in Step 5, it's outside anything this command touches automatically; adding a scale value is the user's call to make (and applies theme-wide, not just to this one pb-row). Same logic applies to `$line-height`/`$letter-spacing` — use the exact value, flag a gap, don't approximate.
   - Exception: if the user explicitly tells you an approximation is fine for a specific case (e.g. "9px chips are close enough to the existing 12" scale value), use the nearest existing class for that instance instead and skip the flag — that's a per-instance override, not a change to the default behavior above.
3. **Breakpoint mapping follows the reference links gathered in Step 0:**
   - **Mobile + Tablet + Desktop all given** — scan all three and map: `fz-[mobile-size] fz-md-[tablet-size] fz-xl-[desktop-size]`, matching the same text element across the three frames by name/position.
   - **Only a single reference given** (the common case — just a desktop URL, a flat image, or a description) — don't guess at the other breakpoints. Set **one** bare `fz-[size]` (no breakpoint infix) from that single reference, and say so explicitly in the plan summary — the developer fills in the responsive variants later. This mirrors the fallback already noted in Step 0's Figma handling.
   - Don't invent an in-between value (e.g. a `fz-md-*` or `fz-lg-*`) when only two of the three references exist unless the size is genuinely identical between two of them — extrapolating a size you never measured is exactly the kind of guess this rule exists to avoid.
4. Also carry over `ff-*` and `tt-*` when the scan shows them clearly. Only add `lh-*` (line-height) / `ls-*` (letter-spacing) when `get_design_context`'s style breakdown gives an explicit value — and per point 2, use the exact value (flagging a scale gap) rather than approximating.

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

**1. Never modify an existing shared clone field group.** The files behind `group_60463adacbef2` (padding_margin), `group_620fcc885ee5d` (colors), `group_623bc7b97135d` (general_settings), `group_60a3c488983d4` (single button), `group_60a3c7724724f` (buttons repeater), and `group_6387c6b218da5` (title highlights) are shared across every pb-row in the theme — editing one of those JSON files changes the fields on every block that clones it. This pb-row's own field group only ever *references* them via `"clone": ["group_xxx"]`; never open or edit the clone target's own file. If a clone group genuinely needs a new sub-field, that's a separate, explicit task the user has to ask for by name — never do it as a side effect of scaffolding a pb-row.

**2. Before writing to any ACF JSON file — new or existing — read it first.** For a brand-new pb-row this just means confirming the filename/slug doesn't already collide with an existing `acf-json/group_*.json`. For an *edit* to an existing pb-row's field group (adding/removing a field on a block that already exists), always `Read` the current file in full immediately before editing it — never construct the new field list from memory or from what was shown earlier in the conversation, since the file may have changed since. Diff what you're about to write against what's actually on disk before saving.

**Always bump `modified` on every write.** Any time an ACF JSON file is created or edited — including edits to an already-existing pb-row's own field group — set `modified` to the current Unix timestamp (`date +%s`) as part of that same write. Never leave a stale or `0` value; ACF uses this field to detect sync conflicts between the JSON file and the database.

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

> **`pll_display_field_instructions` field (required):** Always include the group-level key `"pll_display_field_instructions": 0` (sibling of `modified` / `active` / `location`). This is the Polylang integration flag that hides the per-field translation settings ("Copy once" / "Translate" / "Copy" radios and their instructions) from the field group editor UI — every pb-row field group in this theme ships with it set to `0`. Do not add it to individual fields, only once at the group root.

### Field naming conventions

**Primary heading field:** Always use `name: "title"` — never `label`, `heading`, `subtitle`, `eyebrow`, or any other synonym. This applies in ACF JSON and in Twig (`fields.title`). This is the case even when the design shows it as an eyebrow, label, or subheading.

**Eyebrow / overline field:** When the design has a small label sitting above the main heading (an eyebrow, overline, kicker — e.g. "CONTEXT ENGINE" above a title), always name that ACF field `name: "subtitle"` — never `eyebrow`, `overline`, `kicker`, or `label`. This applies in ACF JSON and in Twig (`fields.subtitle`). Note this is distinct from the primary heading rule above: `title` is reserved for the main heading itself, `subtitle` is reserved for this separate overline field when one exists.

**When to add the title-highlights clone field:** only when the Figma design (or a description of it) shows an actual **color variation within a heading** — part of an h1/h2/h3 rendered in a different color than the rest (e.g. "Engineered for AI agents" in tan/brand color, "in mission-critical healthcare settings" in near-black, same line). When you see that, add the `[module]_title_highlights` clone field for that heading automatically — don't wait to be asked. Conversely, **do not add this field by default** to every pb-row title "just in case" — a plain single-color heading gets no highlights field at all. Scanning a Figma frame's text node styles (multiple `<span>`s with different `text-[color:...]` in the `get_design_context` output, as in the worked example above) is the reliable signal; a flat image needs a visual check for the same thing.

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
| `image`, `photo`, `logo`, `picture`, `avatar`, `icon` | `image` | `return_format: "array"` — use this plain type only for a field that is *always exactly one image*, with no video/mobile-override need |
| `video`, `media`, `background media`, `cover media`, or anything that could be either an image or a video/animation | `media` (custom MILL3 field, `"type": "media"`) | See "Custom MILL3 media field" below — never fall back to core `file`/`image` for these, this is the theme's established flexible-media field |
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
- Sub-fields: `title` (text), `image` (image)

**Always add the three standard accordion + clone blocks** at the end of every pb-row field list (padding_margin, colors, general_settings).

**Also generate the matching Twig variables and markup** for every field provided:
- `text` / `textarea` / `wysiwyg` → `{% set varname = fields.varname %}`
- `image` → `{% include 'partial/image.twig' with {'image': varname, 'lazyload': true} only %}`
- `media` → see "Custom MILL3 media field" below — always `{% include 'partial/media.twig' with {'media': varname, ...} only %}`, never a plain `{% include 'partial/image.twig' ... %}` and never a hand-rolled `is_video`/`is_rive` branch — `media.twig` already does that dispatch
- `repeater` → `{% for item in items %}` loop with sub-field access
- `link` → `{% include 'partial/button.twig' with {'link': varname} only %}`
- `true_false` → `{% if varname %}` conditional

### Custom MILL3 media field — use this instead of the core `image`/`file` picker

The theme registers its own ACF field type, `"type": "media"` (class `MILL3_acf_field_media`, `wp-content/themes/${THEME_NAME}/lib/acf-fields/media/media-field.php`). **Use it, not core `image`/`file`, for any field that is conceptually "media"** — a photo that could also be a video or Rive animation, anything the design calls "media", or a background visual. Reach for it by default; only use plain `image` when the field is provably always exactly a static photo (an avatar, a logo, an icon) with no video/mobile-override need. It's a proven pattern already used by `pb-row-stacked-content.twig` and `pb-row-text-medias.twig` — model new usage on those (block names drift as the theme evolves — re-check `templates/page-builder/` for the current best example if those no longer exist).

**Ask which media types and variants are needed before setting the field's flags — don't assume a default list.** Every `media` field needs an explicit `mime_types` value, and the Figma design alone can't tell you what an editor should be allowed to upload later. Before writing the field, use `AskUserQuestion` (multi-select) covering:
- **Formats** — at least: **Image** (jpg/png/gif/webp), **SVG**, **MP4 video**, **Rive animation** (`.riv`) — plus any narrower split the user asked for by name (e.g. "PNG only"). **Never offer WebM** — it's a selectable checkbox in the ACF field's own "Allowed File Types" setting, but the theme's `is_video()` filter (`lib/twig/file-filters.php`) only detects `.mp4`; a `.webm` upload silently falls through `partial/media.twig`'s dispatch into the image/`<picture>` branch and breaks rendering. Don't put `webm` in `mime_types` until that filter is extended to cover it — treat MP4 as the only video format until then, even if the user asks for WebM specifically (tell them why).
- **Mobile variant** — does an editor need to swap in a different crop/asset below the mobile breakpoint? Defaults to **yes** whenever Image/SVG is included, unless the user says the field never needs a distinct mobile crop.
- **Tablet variant** — a *second*, separate breakpoint override (not the same flag as mobile). Default to **no** unless the design shows a tablet-specific crop or the user asks for one.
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
This is the real shape used by the theme's own `pb-row-stacked-content` block (`acf-json/group_6ac92b2925d2c.json`) — all 8 `show_*` flags are always present in the JSON (ACF writes `false`/`0` explicitly), never omitted even when unused.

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

### Common field types quick reference

| Type | Key | Notable properties |
|------|-----|-------------------|
| Text | `"type": "text"` | `default_value`, `placeholder`, `maxlength` |
| Textarea | `"type": "textarea"` | `rows`, `new_lines: "wpautop"` |
| WYSIWYG | `"type": "wysiwyg"` | `toolbar: "basic"`, `media_upload: 0` |
| Image | `"type": "image"` | `return_format: "array"`, `preview_size: "medium"` — static-photo-only fields (avatar, logo, icon) |
| Media (custom MILL3) | `"type": "media"` | `mime_types`, `show_poster`, `show_mobile_img/video/rive`, `show_tablet_img/video/rive`, `show_dark_mode`, `return_format: "array"` — flexible image/video/Rive field with mobile/tablet/dark-mode variants, rendered via `partial/media.twig`; see "Custom MILL3 media field" above; **default choice** whenever a field could be more than a static photo |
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

- [ ] Step 0 answered: row name/slug, Figma reference (or none) + optional Mobile/Tablet Figma links, JS module y/n, SCSS module y/n, variations y/n (+ screenshot per variation if yes)
- [ ] Plan table + field table shown to the user and confirmed — **before** any file below is created
- [ ] _(if a Figma/image reference was given)_ `acf-json/thumbnails/pb-row-[slug].png` — preview image, filename matching the block slug
- [ ] _(if Step 0 said yes to SCSS)_ `src/scss/page-builder/_pb-row-[slug].scss` — barebone SCSS (main selector + `$self` + `@include globals.inView { &.is-inview {} }` only)
- [ ] _(if Step 0 said yes to SCSS)_ `src/scss/page-builder/index.scss` — add `@use "pb-row-[slug]"` to barrel file
- [ ] `templates/page-builder/pb-row-[slug]/block.json` — block registration (replaces the old in-Twig header comment)
- [ ] `templates/page-builder/pb-row-[slug]/pb-row-[slug].twig` — Twig block markup (extends block-wrapper, no header comment)
- [ ] `acf-json/group_[unique-id].json` — ACF field group JSON; set `modified` to `$(date +%s)`; include group-level `"pll_display_field_instructions": 0`; generate IDs with `printf '%x' $(date +%s)` + 5 random hex chars
- [ ] _(if Step 0 said yes to JS)_ `src/js/modules/pb-row-[slug]/index.js` — JS class
- [ ] _(if Step 0 said yes to JS)_ `src/js/modules/index.chunks.js` — add `"modules/pb-row-[slug]"` to array
- [ ] Test in ACF block preview (`is_preview` mode)
