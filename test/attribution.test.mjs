import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attribute, dealTouches, wShapedWeights } from '../src/attribution.mjs';

const stages = [
  { id: 's1', order: 0, kind: 'open' }, { id: 's2', order: 1, kind: 'open' },
  { id: 'won', order: 2, kind: 'won' }, { id: 'lost', order: 3, kind: 'lost' },
];
const contacts = [
  { id: 'c1', companyId: 'A' }, { id: 'c2', companyId: 'A' }, { id: 'c3', companyId: 'B' },
];
const deal = { id: 'd1', companyId: 'A', amount: 100000, stage: 'won', createdAt: '2026-03-01T00:00:00Z', closedAt: '2026-06-01T00:00:00Z' };
const T = (id, contactId, program, at) => ({ id, contactId, type: 'webinar', program, at });
const touches = [
  T('t1', 'c1', 'Search', '2026-02-01T00:00:00Z'),
  T('t2', 'c2', 'Webinar', '2026-02-20T00:00:00Z'),
  T('t3', 'c1', 'Webinar', '2026-04-01T00:00:00Z'),
  T('t4', 'c2', 'Email', '2026-05-01T00:00:00Z'),
  T('t5', 'c1', 'Pricing', '2026-05-30T00:00:00Z'),
  T('t6', 'c1', 'Late', '2026-06-02T00:00:00Z'),
  T('t7', 'c3', 'Other company', '2026-04-01T00:00:00Z'),
];

test('a deal collects every committee touch at its company up to close', () => {
  assert.deepEqual(dealTouches(deal, touches, contacts).map((t) => t.id), ['t1', 't2', 't3', 't4', 't5']);
});

test('W-shaped puts 30/30/30 on first, creation and last, 10% across the middle', () => {
  const w = wShapedWeights(deal, dealTouches(deal, touches, contacts));
  assert.deepEqual(w.map(([t, x]) => [t.id, +x.toFixed(4)]), [['t1', 0.3], ['t2', 0.3], ['t3', 0.05], ['t4', 0.05], ['t5', 0.3]]);
});

test('W-shaped adds weights when anchors coincide and spreads 10% over the rest', () => {
  const ts = [T('a', 'c1', 'X', '2026-02-01T00:00:00Z'), T('b', 'c1', 'Y', '2026-04-01T00:00:00Z'), T('c', 'c1', 'Z', '2026-05-01T00:00:00Z')];
  const w = wShapedWeights(deal, ts);
  assert.deepEqual(w.map(([t, x]) => [t.id, +x.toFixed(4)]), [['a', 0.6], ['b', 0.1], ['c', 0.3]]);
});

test('W-shaped with no middle touches renormalizes the anchors', () => {
  const ts = [T('a', 'c1', 'X', '2026-02-01T00:00:00Z'), T('c', 'c1', 'Z', '2026-05-01T00:00:00Z')];
  const w = wShapedWeights(deal, ts);
  assert.deepEqual(w.map(([t, x]) => [t.id, +x.toFixed(4)]), [['a', 0.6667], ['c', 0.3333]]);
});

test('W-shaped with one touch gives it everything', () => {
  const w = wShapedWeights(deal, [touches[0]]);
  assert.deepEqual(w.map(([t, x]) => [t.id, x]), [['t1', 1]]);
});

test('W-shaped with no touch before creation anchors on the first touch after it', () => {
  const ts = [T('a', 'c1', 'X', '2026-03-05T00:00:00Z'), T('b', 'c1', 'Y', '2026-04-01T00:00:00Z'), T('c', 'c1', 'Z', '2026-05-01T00:00:00Z')];
  const w = wShapedWeights(deal, ts);
  assert.deepEqual(w.map(([t, x]) => [t.id, +x.toFixed(4)]), [['a', 0.6], ['b', 0.1], ['c', 0.3]]);
});

test('three models credit the same closed-won revenue with record IDs', () => {
  const r = attribute({ deals: [deal, { ...deal, id: 'd2', stage: 's2' }], contacts, touches, stages });
  assert.equal(r.won.value, 100000);
  assert.deepEqual(r.won.dealIds, ['d1']);
  assert.equal(r.models.first.Search.credit, 100000);
  assert.equal(r.models.last.Pricing.credit, 100000);
  assert.equal(Math.round(r.models.w.Webinar.credit), 35000);
  assert.deepEqual(r.models.w.Webinar.dealIds, ['d1']);
  assert.deepEqual(r.models.w.Webinar.touchIds, ['t2', 't3']);
  assert.deepEqual(r.models.w.Webinar.contactIds, ['c1', 'c2']);
  for (const m of ['first', 'last', 'w']) {
    const sum = Object.values(r.models[m]).reduce((s, x) => s + x.credit, 0);
    assert.ok(Math.abs(sum - 100000) < 1e-6, m);
  }
});

test('a won deal with no touches is unattributed in every model', () => {
  const r = attribute({ deals: [{ ...deal, companyId: 'Z' }], contacts, touches, stages });
  assert.deepEqual(r.unattributed, { value: 100000, dealIds: ['d1'] });
  assert.deepEqual(r.models.first, {});
});
