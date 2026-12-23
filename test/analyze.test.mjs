import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, dataAt } from '../src/analyze.mjs';

const stages = [
  { id: 's1', order: 0, kind: 'open' }, { id: 's2', order: 1, kind: 'open' }, { id: 'won', order: 2, kind: 'won' }, { id: 'lost', order: 3, kind: 'lost' },
];
const D = (n) => new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString();
const data = {
  asOf: D(100), stages,
  companies: [{ id: 'A', name: 'A' }],
  contacts: [{ id: 'c1', companyId: 'A', email: 'a@a.example.com' }, { id: 'c2', companyId: 'A', email: 'x@vendor.example.com' }],
  deals: [
    { id: 'd1', companyId: 'A', amount: 1000, stage: 'won', createdAt: D(0), closedAt: D(97), stageHistory: [{ stage: 's1', at: D(0) }, { stage: 's2', at: D(40) }, { stage: 'won', at: D(97) }] },
    { id: 'd2', companyId: 'A', amount: 500, stage: 's1', createdAt: D(95), closedAt: null, stageHistory: [{ stage: 's1', at: D(95) }] },
  ],
  touches: [
    { id: 't1', contactId: 'c1', type: 'webinar', program: 'W', at: D(35) },
    { id: 't2', contactId: 'c2', type: 'webinar', program: 'W', at: D(36) },
    { id: 't3', contactId: 'c1', type: 'web', program: 'Pricing', at: D(88) },
  ],
};

test('dataAt rebuilds the data as it stood at an earlier instant', () => {
  const then = dataAt(data, D(50));
  assert.equal(then.asOf, D(50));
  assert.deepEqual(then.deals.map((d) => [d.id, d.stage, d.closedAt, d.stageHistory.length]), [['d1', 's2', null, 2]]);
  assert.deepEqual(then.touches.map((t) => t.id), ['t1', 't2']);
});

test('analyze filters, attributes and measures influence in one pass', () => {
  const r = analyze(data, { internalDomains: ['vendor.example.com'] });
  assert.equal(r.filter.counts.byReason.internal, 1);
  assert.equal(r.attribution.won.value, 1000);
  assert.equal(r.attribution.models.last.Pricing.credit, 1000);
  assert.equal(r.influence.programs.W.present.count, 1);
  assert.deepEqual(r.dealAmounts, { d1: 1000, d2: 500 });
  assert.deepEqual(r.programTypes, { Pricing: 'web', W: 'webinar' });
});

test('analyze compares against the data a week earlier by default', () => {
  const r = analyze(data, {});
  assert.equal(r.previous.asOf, D(93));
  assert.deepEqual(r.changes.newWon, ['d1']);
  assert.deepEqual(r.changes.newAdvances, [{ dealId: 'd1', from: 's2', to: 'won', at: D(97) }]);
  assert.deepEqual(r.changes.newDeals, ['d2']);
});

test('m2: timing counts each program\'s deal touches that came before the deal was created', () => {
  const r = analyze(data, {});
  // d1 created D(0): W touches at 35, 36 and Pricing at 88 are all after creation. d2 created D(95): no touches up to asOf after its create... W@35/36 and Pricing@88 are before d2's creation.
  assert.deepEqual(r.timing.W, { before: 2, total: 4, dealIds: ['d2'], contactIds: ['c1', 'c2'] });
  assert.deepEqual(r.timing.Pricing, { before: 1, total: 2, dealIds: ['d2'], contactIds: ['c1'] });
});
