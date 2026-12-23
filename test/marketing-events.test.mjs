import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '../src/hubspot.mjs';
import { canReadEvents, readEventTouches } from '../src/touches/hubspot-events.mjs';
import { fakeFetch } from './helpers/fake-hubspot.mjs';

const rec = JSON.parse(readFileSync(new URL('./fixtures/hubspot/marketing-events.json', import.meta.url), 'utf8'));
const client = (routes) => createClient({ token: 'test-token-not-real', fetch: fakeFetch(routes).fetch, sleep: async () => {} });
const routes = {
  'GET /marketing/v3/marketing-events': rec['GET /marketing/v3/marketing-events'],
  'GET /marketing/v3/marketing-events/participations/contacts/*': (u) => {
    const id = u.pathname.split('/')[6];
    return u.searchParams.get('after') ? rec.breakdown[`${id}-page2`] : rec.breakdown[id];
  },
};
const contacts = [{ id: '701', companyId: '501', email: 'ana@acme.example.com' }, { id: '702', companyId: '501', email: 'ben@acme.example.com' }];

test('the reader is used only when the token can read marketing events', async () => {
  assert.equal(await canReadEvents(client(routes)), true);
  assert.equal(await canReadEvents(client({ 'GET /marketing/v3/marketing-events': { status: 403, json: { message: 'scope' } } })), false);
});

test('a scope check never hides a real failure', async () => {
  await assert.rejects(canReadEvents(client({ 'GET /marketing/v3/marketing-events': { status: 401, json: {} } })), /401/);
});

test('only attendance is a touch; registration, no-show and cancellation are not', async () => {
  const touches = await readEventTouches(client(routes), contacts);
  assert.deepEqual(touches, [
    { id: 'mev-p1', contactId: '701', type: 'webinar', program: 'Brand ops live: rights at scale', at: '2026-03-10T16:00:00.000Z', botFlag: false, autoReply: false },
  ]);
});

test('a no-show is not a touch', async () => {
  const noShow = { results: [{ ...rec.breakdown['701'].results[0], id: 'p9', properties: { ...rec.breakdown['701'].results[0].properties, attendanceState: 'NO_SHOW' } }] };
  const r = { ...routes, 'GET /marketing/v3/marketing-events/participations/contacts/*': () => noShow };
  assert.deepEqual(await readEventTouches(client(r), contacts), []);
});
