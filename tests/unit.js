// Small invariant tests: citation gate, CSV parsing, country handling, source table integrity.
'use strict';
const assert = require('assert');
const LS = require('../docs/listsafe-engine.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
t('every rule cites at least one known source with a pinpoint', () => {
  for (const r of LS.RULES) { assert(r.cites.length, r.id); for (const c of r.cites) { assert(LS.SOURCES[c.src], r.id + ' ' + c.src); assert(c.pin, r.id); } }
});
t('every source has an official https URL', () => {
  for (const [k, s] of Object.entries(LS.SOURCES)) assert(/^https:\/\/(eur-lex\.europa\.eu\/eli\/|www\.gesetze-im-internet\.de\/|www\.legifrance\.gouv\.fr\/|www\.gov\.uk\/|www\.stiftung-ear\.de\/)/.test(s.url), k);
});
t('citation gate drops a rule whose source is unknown ("no source = no claim")', () => {
  const fake = { id: 'FAKE', family: 'x', title: 'x', explain: 'x', fix: 'x', when: () => 'fail', cites: [{ src: 'NOT_A_SOURCE', pin: 'Art. 1' }] };
  LS.RULES.push(fake);
  try { const r = LS.check({ title: 'Plain wooden spoon', countries: 'EE' }); assert(!r.findings.some(f => f.id === 'FAKE')); assert(r.droppedUncited.includes('FAKE')); }
  finally { LS.RULES.pop(); }
});
t('rule ids are unique', () => { const ids = LS.RULES.map(r => r.id); assert.strictEqual(new Set(ids).size, ids.length); });
t('CSV parser handles quotes, commas, newlines and BOM', () => {
  const rows = LS.parseCSV('﻿sku,title,description,countries\n1,"Mug, pink","Line1\nLine ""2""",DE FR\n');
  assert.strictEqual(rows.length, 1); assert.strictEqual(rows[0].title, 'Mug, pink'); assert.strictEqual(rows[0].description, 'Line1\nLine "2"'); assert.strictEqual(rows[0].countries, 'DE FR');
});
t('GB-only listing gets no EU findings; UK alias works', () => {
  const r = LS.check({ title: 'Plush toy bear', countries: 'UK' });
  assert.deepStrictEqual(r.findings.map(f => f.id), ['GB-MARKING']);
});
t('compliant toy listing has no fail/missing findings', () => {
  const r = LS.check({ title: 'Wooden toy train', description: 'Model: WT-100-A. Manufacturer: A Ltd, 1 Main Street, a@a.test. EU responsible person: B OU, Tallinn, b@b.test. CE. Warning! Not suitable for children under 36 months. Small parts.', countries: 'EE', manufacturerInEU: 'no' });
  assert.strictEqual(r.counts.fail + r.counts.missing, 0, JSON.stringify(r.findings.map(f => f.id)));
});
t('translated toy warning draft for each target language', () => {
  const r = LS.check({ title: 'Plush toy fox', countries: 'DE,FR,PL' });
  assert(r.draft.warnings.de[0].startsWith('Achtung')); assert(r.draft.warnings.fr[0].startsWith('Attention')); assert(r.draft.warnings.pl[0].startsWith('Ostrze'));
});
t('German compound toy words (Pl\u00fcschtier, Stofftier) are read as toys', () => {
  for (const title of ['Kinder Pl\u00fcschtier Hase', 'Stofftier Fuchs f\u00fcr Kinder']) { const r = LS.check({ title, countries: 'DE' }); assert(r.findings.some(f => f.id === 'CE-TOY'), title); }
});
console.log(n + ' unit tests passed');
