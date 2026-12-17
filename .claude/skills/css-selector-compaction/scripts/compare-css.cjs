// Proves two builds are equivalent: every (at-rule context + expanded selector) keeps the exact same declarations,
// nothing disappears (PurgeCSS!), nothing appears, and no :is() changed the specificity of any expanded selector.
// usage: node compare-css.cjs <before.css|dir> <after.css|dir>
// With dirs, files are paired by name minus the Vite hash (app_style-XXXX.css <-> app_style-YYYY.css).
const fs = require('fs'), path = require('path');
const { postcss, splitTop, expand, spec, cmpSpec } = require('./lib.cjs');

const norm = s => s.replace(/\s+/g, ' ').replace(/\s*([>+~])\s*/g, ' $1 ').trim();
function ctx(node) { const parts = []; let p = node.parent; while (p && p.type === 'atrule') { parts.unshift(`@${p.name} ${p.params}`); p = p.parent; } return parts.join(' '); }

function load(file, specIssues) {
  const m = new Map();
  postcss.parse(fs.readFileSync(file, 'utf8')).walkRules(r => {
    if (r.parent.type === 'atrule' && /keyframes/.test(r.parent.name)) return;
    const c = ctx(r);
    const decls = r.nodes.filter(n => n.type === 'decl').map(n => `${n.prop}:${n.value}${n.important ? '!important' : ''}`).join(';');
    for (const s of splitTop(r.selector)) {
      const ex = expand(s);
      if (specIssues && ex.length > 1) {
        const whole = spec(s);
        for (const e of ex) if (cmpSpec(spec(e), whole) !== 0) specIssues.push(`${c} ${s}\n      -> "${e}" is [${spec(e)}] alone but [${whole}] inside :is()`);
      }
      for (const e of ex) { const k = `${c} || ${norm(e)}`; m.set(k, (m.has(k) ? m.get(k) + ';' : '') + decls); }
    }
  });
  return m;
}

function compare(fa, fb) {
  const before = [], specIssues = [];
  const a = load(fa, before), b = load(fb, specIssues);
  const known = new Set(before);
  specIssues.splice(0, specIssues.length, ...specIssues.filter(s => !known.has(s))); // only report issues the change introduced
  let diff = 0;
  for (const [k, v] of a) if (b.get(k) !== v) { diff++; console.log(b.has(k) ? 'CHANGED' : 'MISSING (purged?)', k, '\n   before:', v, '\n   after: ', b.get(k)); }
  for (const k of b.keys()) if (!a.has(k)) { diff++; console.log('ADDED', k); }
  for (const s of specIssues) console.log('SPECIFICITY', s);
  const size = f => fs.statSync(f).size;
  console.log(`${path.basename(fb)}: selectors ${a.size} -> ${b.size}, diffs ${diff}, specificity issues ${specIssues.length}, bytes ${size(fa)} -> ${size(fb)} (${size(fb) - size(fa)})`);
  return diff + specIssues.length;
}

const [A, B] = process.argv.slice(2);
let bad = 0;
if (fs.statSync(A).isDirectory()) {
  const list = d => fs.readdirSync(d, { recursive: true }).filter(f => f.endsWith('.css'));
  const key = f => f.replace(/-[\w-]{8}\.css$/, '.css');
  const bMap = new Map(list(B).map(f => [key(f), f]));
  for (const f of list(A)) {
    const g = bMap.get(key(f));
    if (!g) { console.log('NO MATCH in after-dir for', f); bad++; continue; }
    bad += compare(path.join(A, f), path.join(B, g));
  }
} else bad = compare(A, B);
console.log(bad ? `\nFAIL: ${bad} problem(s)` : '\nOK: equivalent');
process.exit(bad ? 1 : 0);
