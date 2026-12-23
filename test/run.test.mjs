import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../src/cli.mjs';
import { fakeFetch } from './helpers/fake-hubspot.mjs';

const rec = JSON.parse(readFileSync(new URL('./fixtures/hubspot/portal.json', import.meta.url), 'utf8'));
const ev = JSON.parse(readFileSync(new URL('./fixtures/hubspot/marketing-events.json', import.meta.url), 'utf8'));
const base = { ...rec, 'GET /crm/v3/objects/deals': { results: rec.deals } };
delete base.deals;
const TOKEN = 'test-token-not-real';
const dir = mkdtempSync(join(tmpdir(), 'haa-run-'));
const touchFile = join(dir, 'touches.csv');
writeFileSync(touchFile, 'touch_id,contact_email,type,program,occurred_at\nx1,ana@acme.example.com,webinar,Webinar A,2026-01-20T00:00:00Z\nx2,ben@acme.example.com,web,Pricing,2026-03-30T00:00:00Z\n');

function io() {
  const out = []; const err = [];
  return { stdout: { write: (s) => out.push(s) }, stderr: { write: (s) => err.push(s) }, out: () => out.join(''), err: () => err.join('') };
}

test('run reads the portal and a touch file and reports, naming both sources', async () => {
  const o = io();
  const code = await main(['run', '--touches', touchFile], { env: { HUBSPOT_TOKEN: TOKEN }, fetch: fakeFetch({ ...base, 'GET /marketing/v3/marketing-events': { status: 403, json: {} } }).fetch, ...o });
  assert.equal(code, 0, o.err());
  assert.match(o.out(), /Source: HubSpot portal 12345678/);
  assert.match(o.out(), /touch file .*touches\.csv/);
  assert.match(o.out(), /\| Pricing \| \$0 \(0%\) \| \$120,000 \(100%\)/);
});

test('without a touch file and without the scope, run stops and says how to fix it', async () => {
  const o = io();
  const code = await main(['run'], { env: { HUBSPOT_TOKEN: TOKEN }, fetch: fakeFetch({ ...base, 'GET /marketing/v3/marketing-events': { status: 403, json: {} } }).fetch, ...o });
  assert.equal(code, 1);
  assert.match(o.err(), /--touches/);
  assert.match(o.err(), /crm\.objects\.marketing_events\.read/);
});

test('with the scope and no touch file, run reads marketing event participations', async () => {
  const o = io();
  const routes = {
    ...base,
    'GET /marketing/v3/marketing-events': ev['GET /marketing/v3/marketing-events'],
    'GET /marketing/v3/marketing-events/participations/contacts/*': (u) => ev.breakdown[`${u.pathname.split('/')[6]}${u.searchParams.get('after') ? '-page2' : ''}`] ?? { results: [] },
  };
  const code = await main(['run', '--json'], { env: { HUBSPOT_TOKEN: TOKEN }, fetch: fakeFetch(routes).fetch, ...o });
  assert.equal(code, 0, o.err());
  const j = JSON.parse(o.out());
  assert.equal(j.source.touches.kind, 'marketing-events');
  assert.ok(j.touches.total >= 1);
});

test('no token: a clear error, no request', async () => {
  const o = io();
  const code = await main(['run', '--touches', touchFile], { env: {}, fetch: () => assert.fail('no request'), ...o });
  assert.equal(code, 1);
  assert.match(o.err(), /HUBSPOT_TOKEN/);
});

test('--state compares against the last run and records this one', async () => {
  const state = join(dir, 'state.json');
  writeFileSync(state, JSON.stringify({ lastAsOf: '2026-03-15T00:00:00.000Z' }));
  const o = io();
  const code = await main(['run', '--touches', touchFile, '--state', state, '--json'], { env: { HUBSPOT_TOKEN: TOKEN }, fetch: fakeFetch(base).fetch, ...o });
  assert.equal(code, 0, o.err());
  const j = JSON.parse(o.out());
  assert.equal(j.brief.previousAsOf, '2026-03-15T00:00:00.000Z');
  assert.deepEqual(j.changes.newWon, ['901']);
  assert.ok(existsSync(state));
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).lastAsOf, j.asOf);
});

test('--state counts runs and records whether this run produced a recommendation (the activation event)', async () => {
  const state = join(dir, 'state-count.json');
  for (let i = 0; i < 2; i++) {
    const o = io();
    assert.equal(await main(['run', '--touches', touchFile, '--state', state], { env: { HUBSPOT_TOKEN: TOKEN }, fetch: fakeFetch(base).fetch, ...o }), 0, o.err());
  }
  const s = JSON.parse(readFileSync(state, 'utf8'));
  assert.equal(s.runs, 2);
  assert.equal(s.lastRecommendation, null);
  assert.ok(s.firstRunAt);
});

test('--as-of pins a live run to a date, so it reproduces', async () => {
  const o = io();
  const code = await main(['run', '--touches', touchFile, '--as-of', '2026-03-15', '--json'], { env: { HUBSPOT_TOKEN: TOKEN }, fetch: fakeFetch(base).fetch, ...o });
  assert.equal(code, 0, o.err());
  const j = JSON.parse(o.out());
  assert.equal(j.asOf, '2026-03-15T00:00:00.000Z');
  assert.deepEqual(j.won.dealIds, []);
  assert.equal(j.touches.total, 1, 'touches after the pinned date are not read');
});

test('a bad --as-of is a usage error', async () => {
  const o = io();
  assert.equal(await main(['run', '--as-of', 'someday'], { env: { HUBSPOT_TOKEN: TOKEN }, fetch: () => assert.fail('no request'), ...o }), 2);
  assert.match(o.err(), /--as-of/);
});
