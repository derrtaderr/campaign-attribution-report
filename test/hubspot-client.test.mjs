import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, HubSpotError } from '../src/hubspot.mjs';
import { fakeFetch } from './helpers/fake-hubspot.mjs';

const TOKEN = 'test-token-not-real';
const noSleep = async () => {};

test('sends the bearer token and returns JSON', async () => {
  const f = fakeFetch({ 'GET /account-info/v3/details': { portalId: 1 } });
  const c = createClient({ token: TOKEN, fetch: f.fetch, sleep: noSleep });
  assert.deepEqual(await c.get('/account-info/v3/details'), { portalId: 1 });
  assert.equal(f.calls[0].auth, `Bearer ${TOKEN}`);
});

test('retries a 429 then succeeds', async () => {
  let n = 0;
  const f = fakeFetch({ 'GET /x': () => (++n < 3 ? { status: 429, json: {} } : { status: 200, json: { ok: true } }) });
  const c = createClient({ token: TOKEN, fetch: f.fetch, sleep: noSleep });
  assert.deepEqual(await c.get('/x'), { ok: true });
  assert.equal(n, 3);
});

test('a 403 names the missing scope context and never echoes the token', async () => {
  const f = fakeFetch({ 'GET /x': { status: 403, json: { message: `bad ${TOKEN}` } } });
  const c = createClient({ token: TOKEN, fetch: f.fetch, sleep: noSleep });
  await assert.rejects(c.get('/x'), (err) => err instanceof HubSpotError && err.status === 403 && !err.message.includes(TOKEN) && /403/.test(err.message));
});

test('no token is a clear error before any request', () => {
  assert.throws(() => createClient({ token: '', fetch: () => assert.fail('no request') }), /HUBSPOT_TOKEN/);
});

test('listAll follows paging', async () => {
  const f = fakeFetch({ 'GET /crm/v3/objects/deals': (u) => (u.searchParams.get('after') ? { results: [{ id: '2' }] } : { results: [{ id: '1' }], paging: { next: { after: 'a' } } }) });
  const c = createClient({ token: TOKEN, fetch: f.fetch, sleep: noSleep });
  assert.deepEqual((await c.listAll('/crm/v3/objects/deals', { limit: '50' })).map((r) => r.id), ['1', '2']);
});
