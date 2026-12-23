import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seed, cleanup, KEY } from '../src/seed.mjs';
import { createClient } from '../src/hubspot.mjs';
import { generate } from '../src/generate.mjs';
import { fakePortal } from './helpers/fake-portal.mjs';

const data = generate();
const client = (portal) => createClient({ token: 'test-token-not-real', fetch: portal.fetch, sleep: async () => {} });
const statePath = () => join(mkdtempSync(join(tmpdir(), 'haa-seed-')), 'state.json');
const PORTAL = '12345678';
const quiet = { write: () => {} };

test('refuses any portal but the one named, before any write', async () => {
  const p = fakePortal({ portalId: 123 });
  await assert.rejects(seed(client(p), { portal: PORTAL, statePath: statePath(), log: quiet }), new RegExp(`${PORTAL}`));
  assert.equal(p.writes().length, 0);
});

test('refuses to run with no portal named, before any request', async () => {
  const p = fakePortal();
  await assert.rejects(seed(client(p), { statePath: statePath(), log: quiet }), /seed --portal/);
  await assert.rejects(cleanup(client(p), { statePath: statePath(), log: quiet }), /seed --portal/);
  assert.equal(p.calls.length, 0);
});

test('refuses the right id if it is not a developer test account', async () => {
  const p = fakePortal({ accountType: 'STANDARD' });
  await assert.rejects(seed(client(p), { portal: PORTAL, statePath: statePath(), log: quiet }), /DEVELOPER_TEST/);
  assert.equal(p.writes().length, 0);
});

test('seeds every generated record, tagged and zz-demo- named, with associations', async () => {
  const p = fakePortal();
  const r = await seed(client(p), { portal: PORTAL, statePath: statePath(), log: quiet });
  assert.deepEqual(r.created, { companies: 32, contacts: data.contacts.length, deals: 32 });
  for (const type of ['companies', 'contacts', 'deals']) for (const rec of p.live(type)) assert.ok(rec.properties[KEY], type);
  for (const c of p.live('companies')) assert.match(c.properties.name, /^zz-demo-/);
  for (const d of p.live('deals')) assert.match(d.properties.dealname, /^zz-demo-/);
  for (const c of p.live('contacts')) assert.match(c.properties.firstname, /^zz-demo-/);
  assert.equal(p.assoc.filter(([f, , t]) => f === 'contacts' && t === 'companies').length, data.contacts.length);
  assert.equal(p.assoc.filter(([f, , t]) => f === 'deals' && t === 'companies').length, 32);
  const won = p.live('deals').find((d) => d.properties.dealstage === 'closedwon');
  assert.ok(JSON.parse(won.properties.zz_demo_aa_stage_history).length >= 2);
  assert.ok(won.properties.zz_demo_aa_created_at);
  assert.ok(won.properties.closedate);
});

test('a second run creates nothing', async () => {
  const p = fakePortal();
  const s = statePath();
  await seed(client(p), { portal: PORTAL, statePath: s, log: quiet });
  const again = await seed(client(p), { portal: PORTAL, statePath: s, log: quiet });
  assert.deepEqual(again.created, { companies: 0, contacts: 0, deals: 0 });
  assert.equal(p.live('contacts').length, data.contacts.length);
});

test('a run that stops halfway resumes without duplicates, even with the state file lost', async () => {
  let fail = true;
  const p = fakePortal({ failCreate: (type) => fail && type === 'contacts' && p.live('contacts').length >= 100 });
  await assert.rejects(seed(client(p), { portal: PORTAL, statePath: statePath(), log: quiet }));
  assert.equal(p.live('contacts').length, 100);
  fail = false;
  await seed(client(p), { portal: PORTAL, statePath: statePath(), log: quiet });
  assert.equal(p.live('contacts').length, data.contacts.length);
  assert.equal(p.live('companies').length, 32);
});

test('cleanup archives only this seed\'s records and its properties, never another tool\'s zz-demo- data', async () => {
  const other = { id: '1', properties: { name: 'zz-demo-Tidewick Robotics' } };
  const p = fakePortal({ records: { companies: [other] } });
  const s = statePath();
  await seed(client(p), { portal: PORTAL, statePath: s, log: quiet });
  const r = await cleanup(client(p), { portal: PORTAL, statePath: s, log: quiet });
  assert.deepEqual(r.archived, { companies: 32, contacts: data.contacts.length, deals: 32 });
  assert.deepEqual(p.live('companies').map((c) => c.id), ['1']);
  assert.equal(p.live('deals').length, 0);
  for (const type of ['companies', 'contacts', 'deals']) assert.equal(p.props[type].has(KEY), false);
  assert.equal(existsSync(s), false);
});

test('cleanup refuses another portal too', async () => {
  const p = fakePortal({ portalId: 999 });
  await assert.rejects(cleanup(client(p), { portal: PORTAL, statePath: statePath(), log: quiet }), /12345678/);
  assert.equal(p.writes().length, 0);
});

test('a 409 on create (search not yet indexed after a lost state file) says to wait and run again', async () => {
  const p = fakePortal({ failCreate: (type) => (type === 'contacts' ? 409 : false) });
  await assert.rejects(seed(client(p), { portal: PORTAL, statePath: statePath(), log: quiet }), /already exist.*run seed again/s);
});
