// Lists compiled rules whose selector list could be folded into :is() without changing specificity.
// usage: node find-candidates.cjs <built.css> [--min=25] [--exclude=REGEX]
// Each line: ~estimated bytes saved, [specificity], the selectors. Grep the SCSS for them.
const fs = require('fs');
const { postcss, spec, PSEUDO_EL } = require('./lib.cjs');
const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const min = +(args.find(a => a.startsWith('--min=')) || '--min=25').slice(6);
const exArg = args.find(a => a.startsWith('--exclude='));
const exclude = exArg ? new RegExp(exArg.slice(10)) : null;
let tot = 0, n = 0;
postcss.parse(fs.readFileSync(file, 'utf8')).walkRules(r => {
  if (r.parent.type === 'atrule' && /keyframes/.test(r.parent.name)) return;
  const sels = r.selectors; if (sels.length < 2) return;
  if (sels.some(s => PSEUDO_EL.test(s))) return;            // pseudo-elements are invalid inside :is()
  if (exclude && sels.some(s => exclude.test(s))) return;   // third-party / deep-safelisted classes
  const sps = sels.map(s => spec(s).join(','));
  if (new Set(sps).size > 1) return;                        // mixed specificity: :is() would raise the weakest
  let p = sels[0]; for (const s of sels) while (!s.startsWith(p)) p = p.slice(0, -1);
  let q = sels[0]; for (const s of sels) while (!s.endsWith(q)) q = q.slice(1);
  const save = (sels.length - 1) * (p.length + q.length) - 6;
  if (save < min) return;
  tot += save; n++;
  const media = r.parent.type === 'atrule' ? ` @${r.parent.name} ${r.parent.params}` : '';
  console.log(`~${save}B [${sps[0]}]${media}\n    ${sels.join('\n    ')}`);
});
console.log(`\n${n} candidates, ~${tot} B total (estimate, before gzip)`);
