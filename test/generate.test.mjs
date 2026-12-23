import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, PROGRAMS, INTERNAL_DOMAIN } from '../src/generate.mjs';
import { rng } from '../src/rng.mjs';
import { filterTouches } from '../src/filters.mjs';
import { attribute } from '../src/attribution.mjs';
import { influence } from '../src/influence.mjs';

const data = generate(42);

test('the PRNG is deterministic for a seed and differs across seeds', () => {
  const a = rng(7); const b = rng(7); const c = rng(8);
  const xs = [a(), a(), a()];
  assert.deepEqual(xs, [b(), b(), b()]);
  assert.notDeepEqual(xs, [c(), c(), c()]);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});

test('the same seed generates the same dataset', () => {
  assert.deepEqual(generate(42), data);
  assert.notDeepEqual(generate(43).touches, data.touches);
});

test('an enterprise shape: 25-40 accounts, 3-8 contacts each, $40K-$400K deals, 6-10 programs', () => {
  assert.ok(data.companies.length >= 25 && data.companies.length <= 40, String(data.companies.length));
  for (const co of data.companies) {
    const n = data.contacts.filter((c) => c.companyId === co.id).length;
    assert.ok(n >= 3 && n <= 8, `${co.id} has ${n}`);
  }
  for (const d of data.deals) assert.ok(d.amount >= 40000 && d.amount <= 400000, `${d.id} ${d.amount}`);
  assert.ok(PROGRAMS.length >= 6 && PROGRAMS.length <= 10);
  const kinds = new Set(data.deals.map((d) => data.stages.find((s) => s.id === d.stage).kind));
  assert.deepEqual([...kinds].sort(), ['lost', 'open', 'won']);
});

test('every name is zz-demo- prefixed and every address on a zz-demo- example.com domain', () => {
  for (const co of data.companies) assert.match(co.name, /^zz-demo-/);
  for (const d of data.deals) assert.match(d.name, /^zz-demo-/);
  for (const c of data.contacts) assert.match(c.email, /@zz-demo-[a-z0-9-]+\.example\.com$/);
  for (const c of data.contacts) assert.match(c.firstname, /^zz-demo-/);
});

test('every deal history starts at creation, is ordered, and ends on the deal stage before asOf', () => {
  for (const d of data.deals) {
    assert.equal(d.stageHistory[0].at, d.createdAt);
    assert.equal(d.stageHistory.at(-1).stage, d.stage);
    const ts = d.stageHistory.map((h) => Date.parse(h.at));
    assert.deepEqual(ts, [...ts].sort((a, b) => a - b));
    assert.ok(ts.at(-1) < Date.parse(data.asOf));
  }
});

test('the noise covers every filter reason', () => {
  const r = filterTouches(data.touches, { contacts: data.contacts, internalDomains: [INTERNAL_DOMAIN] });
  for (const reason of ['internal', 'bot', 'auto-reply', 'duplicate']) assert.ok(r.counts.byReason[reason] > 0, reason);
});

test('the planted pattern: webinars move deals, paid search opens them, pricing visits close them', () => {
  const { kept } = filterTouches(data.touches, { contacts: data.contacts, internalDomains: [INTERNAL_DOMAIN] });
  const a = attribute({ ...data, touches: kept });
  const inf = influence({ ...data, touches: kept });
  const share = (m, p) => (a.models[m][p]?.credit ?? 0) / a.won.value;
  const top = (m) => Object.entries(a.models[m]).sort((x, y) => y[1].credit - x[1].credit)[0][0];
  const WEB = 'Webinar: Brand ops live';
  const SEARCH = 'Paid search: DAM software';
  assert.ok(inf.programs[WEB].lift > 1.5, `webinar lift ${inf.programs[WEB].lift}`);
  assert.ok(inf.programs[SEARCH].lift < 1, `search lift ${inf.programs[SEARCH].lift}`);
  assert.equal(top('first'), SEARCH);
  assert.equal(top('last'), 'Web: pricing page');
  // Every revenue model undercredits webinars against how often they precede an advance.
  for (const m of ['first', 'last', 'w']) assert.ok(share(m, WEB) < 0.15, `${m} ${share(m, WEB)}`);
  assert.ok(inf.programs[WEB].rate > 0.6);
  assert.ok(inf.programs[SEARCH].rate < 0.1);
});
