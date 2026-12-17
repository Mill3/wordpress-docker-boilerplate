// Shared helpers. Resolves postcss + postcss-selector-parser from the theme's node_modules (run from the theme root).
const { createRequire } = require('module');
const req = createRequire(process.cwd() + '/');
const postcss = req('postcss');
const sp = req('postcss-selector-parser');

// split on top-level commas only (ignores commas inside parentheses)
function splitTop(s) {
  const out = []; let d = 0, cur = '';
  for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && d === 0) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out.map(x => x.trim());
}

// ".a:is(.b,.c) d" -> [".a.b d", ".a.c d"] (recursive, every :is())
function expand(sel) {
  const i = sel.indexOf(':is(');
  if (i < 0) return [sel];
  let d = 0, j = i + 3;
  for (; j < sel.length; j++) { if (sel[j] === '(') d++; if (sel[j] === ')') { d--; if (d === 0) break; } }
  const inner = sel.slice(i + 4, j), pre = sel.slice(0, i), post = sel.slice(j + 1);
  return splitTop(inner).flatMap(o => expand(pre + o + post));
}

// [ids, classes/attrs/pseudo-classes, types/pseudo-elements]
function spec(sel) {
  let a = 0, b = 0, c = 0;
  const walk = nodes => { for (const n of nodes) {
    if (n.type === 'id') a++;
    else if (n.type === 'class' || n.type === 'attribute') b++;
    else if (n.type === 'tag' && n.value !== '*') c++;
    else if (n.type === 'pseudo') {
      if (/^::|^:(before|after|first-line|first-letter)$/.test(n.value)) c++;
      else if ([':is', ':not', ':has'].includes(n.value)) {
        let best = [0, 0, 0];
        for (const s of n.nodes) { const r = spec(s.toString()); if (cmpSpec(r, best) > 0) best = r; }
        a += best[0]; b += best[1]; c += best[2];
      } else if (n.value !== ':where') b++;
    }
  } };
  sp(r => walk(r.first.nodes)).processSync(sel);
  return [a, b, c];
}
function cmpSpec(x, y) { for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; }

const PSEUDO_EL = /::|:before|:after|::?placeholder|::?marker|::?selection/;

module.exports = { postcss, splitTop, expand, spec, cmpSpec, PSEUDO_EL };
