"""Folds safe SCSS selector lists into :is(). Dry-run by default.

usage: python3 fold-selectors.py [--write] [--exclude=REGEX] file.scss [...]

Only rewrites a list when EVERY item has the same one of these shapes (so specificity can't change):
  A  &.--a, &.--b                  -> &:is(.--a, .--b)
  B  &.--a .x, &.--b .x            -> &:is(.--a, .--b) .x        (identical suffix, no pseudo-element)
  C  #{$self}__a, #{$self}__b      -> :is(#{$self}__a, #{$self}__b)
  D  &:hover, &:focus, ...         -> &:is(:hover, :focus)        (needs PurgeCSS safelist /^:/)
Anything else (mixed shapes, &__suffix lists, pseudo-elements, comments in the list) is left untouched.
--exclude skips every FILE that mentions a match anywhere (use the PurgeCSS `deep` safelist prefixes: gform, swiper...):
the deep safelist protects `.gform_wrapper .x` but not `.gform_wrapper :is(.x, .y)`, and the third-party parent is
usually a few lines up, not in the list itself.
"""
import re, sys

CLS = r'\.[A-Za-z0-9_-]+'
PSE = r':(?:hover|focus|active|focus-visible|focus-within)'
TOK = 'SELFTOK'  # stands in for #{$self} while parsing (braces would break the regexes)

def classify(item):
    item = item.strip()
    m = re.fullmatch(r'&(' + CLS + r')', item)
    if m: return ('A', m.group(1), '')
    m = re.fullmatch(r'&(' + CLS + r')( .+)', item)
    if m and not re.search(r'::|:before|:after|,', m.group(2)): return ('B', m.group(1), m.group(2))
    m = re.fullmatch(r'(' + TOK + r'__[A-Za-z0-9_-]+)', item)
    if m: return ('C', m.group(1), '')
    m = re.fullmatch(r'&(' + PSE + ')', item)
    if m: return ('D', m.group(1), '')
    return None

def split_top(head):
    items, d, cur = [], 0, ''
    for ch in head:
        if ch == '(': d += 1
        if ch == ')': d -= 1
        if ch == ',' and d == 0: items.append(cur); cur = ''
        else: cur += ch
    items.append(cur)
    return items

def process(src):
    lines = src.split('\n'); out, changes, i = [], [], 0
    while i < len(lines):
        j = i
        while j < len(lines) and re.match(r'^\s*[^\s/{}@][^{};]*,\s*$', lines[j]): j += 1
        cand = None
        if j > i and j < len(lines) and re.match(r'^\s*[^{};/]+\{\s*$', lines[j]): cand = (i, j)
        elif re.match(r'^\s*[^\s/{}@][^{};]*,[^{};]*\{\s*$', lines[i]): cand = (i, i)
        if cand:
            a, b = cand
            head = ' '.join(l.strip() for l in lines[a:b + 1]).split('{', 1)[0]
            items = split_top(head)
            cl = [classify(x) for x in items]
            ok = (len(items) > 1 and all(cl)
                  and len({c[0] for c in cl}) == 1 and len({c[2] for c in cl}) == 1)
            if ok:
                kind, parts, suf = cl[0][0], ', '.join(c[1] for c in cl), cl[0][2]
                indent = re.match(r'^(\s*)', lines[a]).group(1)
                new = f'{indent}&:is({parts}){suf} {{' if kind in 'ABD' else f'{indent}:is({parts}) {{'
                changes.append((kind, lines[a:b + 1], new))
                out.append(new); i = b + 1; continue
        out.append(lines[i]); i += 1
    return '\n'.join(out), changes

if __name__ == '__main__':
    args = sys.argv[1:]
    write = '--write' in args
    ex = next((a[10:] for a in args if a.startswith('--exclude=')), None)
    exclude = re.compile(ex) if ex else None
    total = 0
    for p in [a for a in args if not a.startswith('--')]:
        src = open(p).read()
        if TOK in src: print('skip (contains', TOK, ')', p); continue
        if exclude and exclude.search(src): print('skip (matches --exclude)', p); continue
        new, ch = process(src.replace('#{$self}', TOK))
        if not ch: continue
        total += len(ch)
        print(f'##### {p} ({len(ch)})')
        for kind, old, n in ch:
            print(f'  [{kind}] -', ' | '.join(x.strip() for x in old).replace(TOK, '#{$self}'))
            print('      +', n.strip().replace(TOK, '#{$self}'))
        if write: open(p, 'w').write(new.replace(TOK, '#{$self}'))
    print(f'\n{total} list(s) {"rewritten" if write else "foldable (dry run, pass --write)"}')
