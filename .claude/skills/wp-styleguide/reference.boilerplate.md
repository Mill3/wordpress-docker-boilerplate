# wp-styleguide — reference (boilerplate)

Lookup material for `SKILL.md`. Read the section a phase points to; don't read this top to bottom.

> **Boilerplate.** This file is the template for a fresh project. The first `/wp-styleguide` run copies it to `reference.md` (Phase 2, "Project reference") and replaces every `«FILL: …»` marker with values from the approved manifest. Never edit this file for a project, and never copy a project's `reference.md` to a new project: copy `SKILL.md` and this file only. Delete this note in the copy.

## 0. Project

- Project: «FILL: project / client name»
- Figma: design system «FILL: URL of the design-system node», page designs «FILL: URL of the section holding the page frames», read «FILL: date, YYYY-MM-DD»
- Figma names: «FILL: French or English; French names are translated with §1»
- Frame widths → infixes (§2): «FILL: e.g. 375 → none · 768 → md · 1440 → xl · 1920 → xxxl»

## 1. Naming rules

| Figma | Token | Rule |
|---|---|---|
| Colour "Blue dark" / variable `Couleurs/Blue dark` | `color-blue-dark` | kebab-case the last path segment, prefix `color-` |
| "White 80%" | `color-white-80: rgba(255, 255, 255, .8)` | opacity → numeric suffix, value as rgba |
| Font family "Inter Tight" used for headings | `$font-family` key `heading: "Inter Tight, sans-serif"` | keep keys `heading`, `body`, `mono`; same family may fill both |
| Font size 40px | `fz-40` → `$font-size` key `40: 40px` | px integer key |
| Line height 44px on 40px | `lh-110` → `$line-height` key `110: 1.1` | see §3 |
| Letter spacing −1.5% | `ls-n15` → `$letter-spacing` key `n15: -0.015em` | see §4 |
| Weight 500 | `fw-500` | already generated for 100–900, add nothing |

Always keep `color-black`, `color-white`, `color-transparent`, `color-current` in `$colors`.

**French names → English.** Translate every French Figma name (variable paths, swatch labels, text styles, button roles) to English before kebab-casing. Put the base word first and the modifier after it, as in `color-blue-dark`:

| Figma (FR) | Token |
|---|---|
| `Couleurs/Bleu foncé` | `color-blue-dark` |
| `Couleurs/Gris pâle` / `Gris clair` | `color-grey-light` |
| `Couleurs/Blanc 80%` | `color-white-80` |
| `Couleurs/Erreur` | `color-error` |
| `Couleurs/Texte foncé` | `color-text-dark` |
| `Couleurs/Surface foncée` | `color-surface-dark` |
| Text style `Titre 1` / `Sous-titre` / `Corps` / `Légende` / `Libellé` / `Surtitre` | `h1` / `subheading` / `body` / `caption` / `label` / `eyebrow` |
| Button `Bouton principal` / `Bouton secondaire` | role Primary / Secondary |
| «FILL: this Figma's other French names and their tokens, one row each; delete this row if none» | |

Keep the English spelling Figma uses when it's already English (`Grey`, not `gray`). Boilerplate `gray-*` keys are left as they are. Show each translation in the manifest (`color-blue-dark  # Couleurs/Bleu foncé`) so the user can correct it at the checkpoint.

## 2. Breakpoint mapping

1. Read `$grid-breakpoints` from `src/scss/_lib/vars/_breakpoints.scss`.
2. For each Figma frame width `W`, pick the breakpoint key with the largest value `≤ W`. Key `xs` (0) means "no prefix".
3. Sort the Figma widths ascending. For each property (`fz`, `lh`, `ls`) separately, emit a class at a breakpoint only when its value differs from the last emitted value for that property.
4. Order classes: `ff-* fw-* ls-* tt-*` first, then for each breakpoint ascending its `fz` then `lh`.
5. Font family: `ff-heading` for styles in the Headings group (Display, H*, Quote, Subheading), `ff-body` for everything else, even when both keys hold the same family.

With the boilerplate grid (`xs 0, md 768, lg 1024, xl 1200, xxl 1441, xxxl 1800`) and Figma widths 375 / 768 / 1440 / 1920:
`375 → (none)`, `768 → md`, `1440 → xl`, `1920 → xxxl`.

«FILL: replace both worked examples below with two of this Figma's styles (one heading, one body), computed for the manifest.» The examples show the method only: always use the values of the Figma you are reading.

**Worked example A — Display/H1** (Regular 400, −1.5%): mobile 40/42, iPad 56/58, desktop 64/64, XXL 76/76.

| bp | fz | lh ratio | emitted |
|---|---|---|---|
| base | 40 | 42/40 = 1.05 → `105` | `fz-40 lh-105` |
| md | 56 | 58/56 = 1.0357 → 1.04 → `104` | `fz-md-56 lh-md-104` |
| xl | 64 | 64/64 = 1 → `none` | `fz-xl-64 lh-xl-none` |
| xxxl | 76 | 1 → `none` (unchanged) | `fz-xxxl-76` |

Result: `ff-heading fw-400 ls-n15 fz-40 lh-105 fz-md-56 lh-md-104 fz-xl-64 lh-xl-none fz-xxxl-76`

**Worked example B — Body Large** (Regular 400): mobile 16/24, iPad 18/27, desktop 18/27, XXL 18/27.

base `fz-16 lh-150` (24/16 = 1.5), md `fz-md-18` (27/18 = 1.5, lh unchanged), xl/xxxl unchanged.

Result: `ff-body fw-400 fz-16 lh-150 fz-md-18`

## 3. Line-height key

```
ratio = round(lh_px / fz_px, 2)
key   = ratio == 1 ? "none" : str(int(round(ratio * 100)))
value = ratio
```

Round half up (1.125 → 1.13). The 2-decimal ratio can shift the rendered line height by a fraction of a pixel (`lh-104` on 56px = 58.24px); that's accepted.

Add each new key to `$line-height` (`110: 1.1,`). Keep existing `normal`, `none`, `base`.

## 4. Letter-spacing key

```
em    = percent / 100            # -1.5% → -0.015
key   = (em < 0 ? "n" : "") + str(int(round(abs(em) * 1000)))   # n15
value = em + "em"                # -0.015em
```

0% → emit nothing. `-1%` → `n10: -0.01em`. `2%` → `20: 0.02em`.

## 5. Button family catalog

All families render through `templates/partial/button.twig`. The partial adds `--{style}` and `--{style}-{variation}` per space-separated variation.

| Family (`style`) | Variations / modifiers | Typical use |
|---|---|---|
| `cta` | fill colour token (`grey-dark`, `beige`, `white`…); `icon: 'none'` to drop a default icon | main calls to action |
| `link` | `icon-left`, `no-underline` | inline "See more", "Back" |
| `social` | `boxed`; icon = network (`facebook`, `linkedin`, `x`, `youtube`, `bluesky`, `email`, `link`) | share / follow |
| `tag` | sizes `small` `medium` `large` `xlarge`; colour tokens; `form`, `search`; selected = `aria-pressed="true"` | filters, chips |
| `ui` | icon-only; `white`, `large`, `glass` | carousel arrows, menu, close, play |
| `pagination` | current page | only if `partial/pagination.twig` routes through `button.twig`; otherwise restyle that partial in place |

**Variation naming:** a family's main button (Figma "Primary", or the only one) is the base class with no variation. Every other fill gets the token name of its fill colour, never the Figma role: Figma "Secondary" with fill `color-grey-dark` → `variation: 'grey-dark'` → `.--cta-grey-dark`. The styleguide group label keeps the Figma role ("Secondary").

**Families Figma shows are styled from Figma**, even when that differs from the defaults below (e.g. `ui` menu and close buttons drawn as bare 24px stroke icons with no background).

This Figma: «FILL: per family Figma shows, what differs from the defaults below; "none" if nothing»

**Default styling when the user picks "build with tokens" for a family Figma doesn't show.** Use only existing tokens; keep it minimal:

| Family | Default |
|---|---|
| `link` | text colour `color-black`, existing `@include rollover.linkRollover`; `--link-icon-left` puts `.btn__icon` before the label with `flex-direction: row-reverse` |
| `social` | 24px icon, `currentColor`; `--social-boxed` = 40px square, `.btn__bg` filled with the lightest gray token |
| `tag` | label type style, 1px `currentColor` border on `.btn__bg`, horizontal padding 12px, height 32px; `[aria-pressed="true"]` fills `.btn__bg` with the primary colour and sets text white |
| `ui` | 40px square, icon centred, `.btn__bg` filled with the lightest gray token; `--ui-white` = white bg |
| `pagination` | 32px square numbers, current page filled with the primary colour |

**Styleguide snippet** (what `data-clipboard-label` copies, generated by the existing template):

```twig
{% include 'partial/button.twig' with {'title' : 'Voir nos services', 'classname' : 'btn', 'style' : 'cta', 'variation' : 'grey-dark'} only %}
```

### Editor choices (Button/Link clone group)

Editors pick a variation through the checkbox fields `cta_variations` and `link_variations` of `group_60a3c488983d4`. Their `choices` must list exactly the built `&.--{family}-{token}` blocks: key = token suffix, label = readable name (`'grey-dark' => 'Grey dark'`). The family's base style has no choice.

The group lives both in the database and in `acf-json/`. While the JSON exists, ACF loads fields from it, so `acf_update_field()` on those copies creates orphan field posts. Update the database with local JSON disabled, then write the same choices into the JSON file:

```php
<?php // wp eval-file (docker compose run --rm -T -v <file>:/tmp/x.php wp-cli wp eval-file /tmp/x.php)
acf_disable_local();
$choices = ['cta_variations' => ['grey-dark' => 'Grey dark'], 'link_variations' => ['white' => 'White']];
foreach (acf_get_fields('group_60a3c488983d4') as $field) {
  if (!isset($choices[$field['name']])) continue;
  $field['choices'] = $choices[$field['name']];
  acf_update_field($field);
}
```

Then set the same `choices` objects in `acf-json/group_60a3c488983d4.json`, keeping ACF's format (4-space indent, `\/` escapes), and check `git diff` shows only the choices (plus `modified`, and `"pll_display_field_instructions": 0` if the file had `1` or no key: the project always keeps that Polylang setting off). Confirm with `wp post list --post_type=acf-field --post_status=any --fields=ID,post_excerpt,post_parent` that no `*_variations` field has `post_parent` 0.

Never re-import the whole group with `acf_import_field_group()` after looking it up with `acf_get_field_group()`: with the JSON present that returns `ID => 0` and creates a duplicate group row. If a full import is needed, use the one-liner under "Syncing a JSON file into the database" in the `wp-create-pb-row` skill (`acf_get_field_group_post()`). Deleting a duplicate group also deletes its JSON file: restore it from git afterwards.

## 6. Gravity Forms field markup

Classes Gravity Forms 2.5+ outputs, used by `_form.scss` and by the styleguide `forms` group.

**The styleguide never replicates Gravity Forms markup.** It injects a real form (see the snippet below), so the styles are tested on GF's actual output and JS. Fake `.gform_wrapper` markup also breaks the page: the theme's `GFormFactory` (`src/js/ui/gform/index.js`) initialises every `.gform_wrapper` and throws on one without a real form, which leaves the site loader stuck. Scope field styles to `.gfield` and set `display: block; width: 100%` on the field yourself.

| Part | Class |
|---|---|
| field wrapper | `.gfield` (error: `.gfield_error`) |
| label | `.gfield_label` (required mark: `.gfield_required`) |
| input wrapper | `.ginput_container` |
| help text | `.gfield_description` |
| error message | `.gfield_description.validation_message.gfield_validation_message` |

State selectors for `_form.scss`:

```scss
// base field selector: keep specificity low with :is() so the state rules below win
.gfield .ginput_container :is(input:not([type=radio], [type=checkbox], [type=submit], [type=button], [type=image], [type=file]), select, textarea) { /* base */ }
.gfield input:focus, .gfield input:focus-visible { outline: none; /* focus: Figma's indicator (e.g. underline colour) replaces the browser outline */ }
.gfield input:not(:placeholder-shown) { /* filled */ }
.gfield.gfield_error input { /* error */ }
.gfield input:disabled { /* disabled */ }
```

**Styleguide Forms group.** Inject the first active form with the same shortcode call the theme's form rows use. If the site has no form yet, show a notice asking for one. Put the `{% set %}` lines with the other data arrays, and the markup after the UI section:

```twig
{# Forms: preview the first active Gravity Forms form (real markup and JS), or show a notice when there is none #}
{% set gravity_forms = function('class_exists', 'GFAPI') ? function('GFAPI::get_forms', true) : [] %}
{% set gravity_form = gravity_forms|first %}
```

```twig
      <!-- Forms -->

      <div class="d-flex flex-column grid-gap-20">
        <h2 class="styleguide-subtitle color-secondary ff-body tt-uppercase fz-12 fw-700 m-0">Forms</h2>
        {% if gravity_form %}
          {% set gravity_form_shortcode = '[gravityform id="' ~ gravity_form.id ~ '" title="false" description="false" ajax="true"]' %}
          <div class="«FILL: bg-* and color-* of the surface the Figma inputs sit on» p-20 d-flex flex-column grid-gap-20">
            <h3 class="styleguide-subtitle ff-body tt-uppercase fz-12 fw-700 m-0 align-self-start" data-label="{{ gravity_form_shortcode|e('html_attr') }}">{{ gravity_form.title }}</h3>
            {{ function('do_shortcode', gravity_form_shortcode) }}
          </div>
        {% else %}
          <p class="«FILL: same bg-* and color-*» fz-16 lh-150 p-20 m-0">
            No Gravity Forms form found. <a class="color-white" href="{{ function('admin_url', 'admin.php?page=gf_new_form') }}">Create at least one default form</a> (e.g. name, email, message) to preview the form styling here.
          </p>
        {% endif %}
      </div>
```

Use the surface colour the Figma inputs sit on for the container `bg-*` and a readable text colour on it. This project: «FILL: surface token, and why (e.g. inputs drawn on dark surfaces)».

## 7. Grid (Figma layout guide)

`get_design_context` and `get_metadata` don't return layout grids. Read them with a read-only `use_figma` call (load the `figma:figma-use` skill first, and reuse the session from `create_session`).

| Figma UI (Layout guide → Columns) | Plugin API | Theme (`src/scss/cssvars/index.scss`) |
|---|---|---|
| Count | `count` | `--default-column-count` |
| Gutter | `gutterSize` | `--default-column-gap` |
| Margin | `offset` | `--container-fluid-margin` (and `--container-fluid-sm-margin`, same value) |

List the page frames (the direct children of the section that holds the page designs) with their column grid:

```js
const section = await figma.getNodeByIdAsync('SECTION_ID');
return section.children.map(n => {
  const g = (n.layoutGrids || []).find(x => x.pattern === 'COLUMNS');
  return { id: n.id, name: n.name, w: Math.round(n.width), grid: g ? { count: g.count, gutter: g.gutterSize, margin: g.offset } : null };
});
```

Map each frame width to an infix with §2. Ignore state copies at the same width (e.g. "— Nav open"). If two frames at the same width disagree, ask.

Writing `src/scss/cssvars/index.scss`:
- `:root` holds the base (`xs`) values. Each `@include breakpoints.media-breakpoint-up(<bp>) { … }` block sets only the variables whose value changes from the previous breakpoint. Add a block for a breakpoint that doesn't have one yet, and remove a variable from a block when it no longer changes.
- Leave every other variable alone (`--container-max-width`, `--site-header-spacer-height`, …).
- A breakpoint whose frame has no layout guide keeps the theme's current values, unless the user gives others at the checkpoint.
Updating `src/js/GridViewer.js` (the dev-mode grid overlay, loaded in `App.js` when `NODE_ENV` is `development`):
- Keep its `BREAKPOINTS` table and write the same values into it. Don't make it read the CSS variables instead.
- One entry per breakpoint that has a block in `cssvars` (plus `0` for `xs`), keyed by that breakpoint's min-width in px from `$grid-breakpoints` (e.g. `md` → `768`, `xl` → `1200`, `xxxl` → `1800`), not by the Figma frame width.
- Every entry lists all three values (`columns`, `gutter`, `margin`), even the ones that don't change.
- Keep the comment `// keep in sync with src/scss/cssvars/index.scss (Figma layout guides: Count / Gutter / Margin)` above the table.

- `$grid-columns` (`src/scss/_lib/vars/_grid.scss`) is the highest column count the utilities generate (12). Raise it only if a frame has more columns.

This project (read «FILL: date»): «FILL: per frame width → infix count / gutter / margin, and frames with no guide with the values the user chose, e.g. 375, no guide (user set 4 / 20 / 20) · 768 → md 8 / 20 / 40»