import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advancesOf, influence } from '../src/influence.mjs';

const stages = [
  { id: 's1', order: 0, kind: 'open' }, { id: 's2', order: 1, kind: 'open' }, { id: 's3', order: 2, kind: 'open' },
  { id: 'won', order: 3, kind: 'won' }, { id: 'lost', order: 4, kind: 'lost' },
];
const D = (n) => new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString();

test('an advance is a move to a later stage; a move back or to lost is not', () => {
  const deal = { id: 'd1', stageHistory: [
    { stage: 's1', at: D(0) }, { stage: 's2', at: D(10) }, { stage: 's1', at: D(12) }, { stage: 's3', at: D(20) }, { stage: 'lost', at: D(30) },
  ] };
  assert.deepEqual(advancesOf(deal, stages), [
    { dealId: 'd1', from: 's1', to: 's2', at: D(10) },
    { dealId: 'd1', from: 's1', to: 's3', at: D(20) },
  ]);
});

const contacts = [{ id: 'c1', companyId: 'A' }, { id: 'c2', companyId: 'B' }];
const deals = [
  { id: 'd1', companyId: 'A', createdAt: D(0), closedAt: D(70), stage: 'won', stageHistory: [{ stage: 's1', at: D(0) }, { stage: 's2', at: D(30) }, { stage: 'won', at: D(70) }] },
  { id: 'd2', companyId: 'B', createdAt: D(0), closedAt: null, stage: 's2', stageHistory: [{ stage: 's1', at: D(0) }, { stage: 's2', at: D(40) }] },
];
const T = (id, contactId, program, day) => ({ id, contactId, type: 'webinar', program, at: D(day) });
const touches = [
  T('w1', 'c1', 'Webinar', 25), T('w2', 'c1', 'Webinar', 60), T('w3', 'c2', 'Webinar', 35),
  T('p1', 'c1', 'Search', -20), T('p2', 'c2', 'Search', -5),
];

test('presence counts advances with a program touch at the company in the 30 days before', () => {
  const r = influence({ deals, contacts, touches, stages, asOf: D(70), minPresent: 1 });
  assert.equal(r.advances.length, 3);
  const w = r.programs.Webinar;
  assert.equal(w.present.count, 3);
  assert.equal(w.rate, 1);
  assert.deepEqual(w.present.dealIds, ['d1', 'd2']);
  assert.deepEqual(w.present.touchIds, ['w1', 'w2', 'w3']);
  const s = r.programs.Search;
  assert.equal(s.present.count, 0);
  assert.equal(s.rate, 0);
});

test('base rate is the share of weekly open-deal checkpoints with the program in the trailing window', () => {
  const r = influence({ deals, contacts, touches, stages, asOf: D(70), minPresent: 1 });
  // d1 checkpoints days 7..70 (10), d2 checkpoints days 7..70 (10)
  assert.equal(r.checkpoints, 20);
  // Webinar: d1 w1@25 covers 28,35,42,49; w2@60 covers 63,70 -> 6. d2 w3@35 covers 35..63 -> 5. 11/20
  assert.equal(r.programs.Webinar.base.count, 11);
  assert.equal(r.programs.Webinar.base.rate, 11 / 20);
  assert.equal(r.programs.Webinar.lift, 1 / (11 / 20));
  // Search: p1@-20 covers 7; p2@-5 covers 7,14,21 -> 4/20
  assert.equal(r.programs.Search.base.count, 4);
  assert.deepEqual(r.programs.Webinar.base.dealIds, ['d1', 'd2']);
  assert.deepEqual(r.programs.Search.base.dealIds, ['d1', 'd2']);
  assert.deepEqual(r.advanceDealIds, ['d1', 'd2']);
});

test('a program under the minimum present count is low sample', () => {
  const r = influence({ deals, contacts, touches, stages, asOf: D(70) });
  assert.equal(r.programs.Webinar.lowSample, true);
  assert.equal(influence({ deals, contacts, touches, stages, asOf: D(70), minPresent: 3 }).programs.Webinar.lowSample, false);
});

test('presence is broken out by from stage', () => {
  const r = influence({ deals, contacts, touches, stages, asOf: D(70), minPresent: 1 });
  assert.deepEqual(r.programs.Webinar.byFrom, { s1: { present: 2, advances: 2 }, s2: { present: 1, advances: 1 } });
});
