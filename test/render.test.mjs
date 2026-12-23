import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderModels, renderInfluence, renderFilter, renderReport } from '../src/render.mjs';
import { analyze } from '../src/analyze.mjs';
import { generate, INTERNAL_DOMAIN } from '../src/generate.mjs';

const a = analyze(generate(), { internalDomains: [INTERNAL_DOMAIN] });

test('the three-model table has one row per program and totals equal won revenue in every column', () => {
  const md = renderModels(a);
  assert.match(md, /\| Program \| First touch \| Last touch \| Account W-shaped \|/);
  const total = md.split('\n').find((l) => l.startsWith('| Total'));
  const won = `$${a.attribution.won.value.toLocaleString('en-US')}`;
  assert.equal(total.split(won).length - 1, 3, total);
  for (const p of Object.keys(a.programTypes)) assert.match(md, new RegExp(`\\| ${p.replace(/[:]/g, '.')} \\|`));
});

test('the influence table shows presence, base rate, lift and marks low sample', () => {
  const md = renderInfluence(a);
  assert.match(md, /\| Program \| Before advances \| Base rate \| Lift \|/);
  assert.match(md, /Webinar: Brand ops live \| 74% \(73 of 99\) \| 33% \| 2\.2x/);
  assert.match(md, /Paid search: DAM software .*low sample/);
  assert.match(md, /From stage/);
});

test('the filter table lists every drop reason with its count', () => {
  const md = renderFilter(a);
  for (const [reason, n] of Object.entries(a.filter.counts.byReason)) assert.match(md, new RegExp(`\\| ${reason} \\| ${n} \\|`));
});

test('the report holds all sections in order', () => {
  const md = renderReport(a);
  const order = ['# Account attribution', '## Touches', '## Revenue credit', '## Influence by stage', '## Weekly brief'].map((h) => md.indexOf(h));
  assert.ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), String(order));
});

test('the source line says where stage history came from, including a mix', async () => {
  const { renderSource } = await import('../src/render.mjs');
  const s = (history) => renderSource({ asOf: '2026-12-06T00:00:00.000Z', source: { kind: 'hubspot', portalId: '1', history, touches: { kind: 'file', path: 't.csv' } } });
  assert.match(s('seeded'), /seeded zz_demo_aa_stage_history property/);
  assert.match(s('hubspot'), /HubSpot's dealstage property history/);
  assert.match(s('mixed'), /seeded deals from the zz_demo_aa_stage_history property, all others from HubSpot's dealstage property history/);
});

test('every model column sums exactly to the total, in dollars and in percent', () => {
  const rows = renderModels(a).split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Program') && !l.startsWith('| Total'));
  for (let col = 1; col <= 3; col++) {
    const cells = rows.map((r) => r.split(' | ')[col].replace(/ \|$/, ''));
    const dollars = cells.reduce((s, c) => s + Number(c.match(/\$([\d,]+)/)[1].replace(/,/g, '')), 0);
    const pcts = cells.reduce((s, c) => s + Number(c.match(/\((\d+)%\)/)[1]), 0);
    assert.equal(dollars, a.attribution.won.value, `column ${col}`);
    assert.equal(pcts, 100, `column ${col}`);
  }
});

test('zero won revenue says so instead of a $0 (100%) table', () => {
  const md = renderModels({ ...a, attribution: { ...a.attribution, won: { value: 0, dealIds: [] }, models: { first: {}, last: {}, w: {} }, unattributed: { value: 0, dealIds: [] } } });
  assert.match(md, /No closed-won revenue in this data/);
  assert.doesNotMatch(md, /100%/);
});

test('the influence note says low sample also means a zero base rate', () => {
  assert.match(renderInfluence(a), /Low sample: present before fewer than 5 advances, or a zero base rate/);
});

test('a pinned live run says "as of", not "read"', async () => {
  const { renderSource } = await import('../src/render.mjs');
  const line = renderSource({ asOf: '2026-12-01T00:00:00.000Z', source: { kind: 'hubspot', portalId: '1', pinned: true, touches: { kind: 'file', path: 't.csv' } } });
  assert.match(line, /HubSpot portal 1, as of 2026-12-01 \(pinned with --as-of\)/);
});
