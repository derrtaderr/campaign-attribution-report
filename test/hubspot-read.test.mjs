import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '../src/hubspot.mjs';
import { readPortal, stagesFrom, DEAL_PROPERTIES } from '../src/read.mjs';
import { fakeFetch } from './helpers/fake-hubspot.mjs';

const rec = JSON.parse(readFileSync(new URL('./fixtures/hubspot/portal.json', import.meta.url), 'utf8'));
const routes = { ...rec, 'GET /crm/v3/objects/deals': { results: rec.deals } };
delete routes.deals;
const setup = () => {
  const f = fakeFetch(routes);
  return { f, client: createClient({ token: 'test-token-not-real', fetch: f.fetch, sleep: async () => {} }) };
};

test('pipeline stages get an order and a kind from HubSpot metadata', () => {
  const s = stagesFrom(rec['GET /crm/v3/pipelines/deals'].results);
  assert.deepEqual(s.map((x) => [x.id, x.order, x.kind]), [['appointmentscheduled', 0, 'open'], ['qualifiedtobuy', 1, 'open'], ['closedwon', 5, 'won'], ['closedlost', 6, 'lost']]);
});

test('reads deals with dealstage history and company associations in one listing', async () => {
  const { f, client } = setup();
  await readPortal(client, { now: '2026-12-06T22:00:00.000Z' });
  const list = f.calls.find((c) => c.path === '/crm/v3/objects/deals');
  const q = new URLSearchParams(list.search);
  assert.equal(q.get('propertiesWithHistory'), 'dealstage');
  assert.equal(q.get('associations'), 'companies');
  assert.equal(q.get('properties'), DEAL_PROPERTIES.join(','));
});

test('a deal with real history uses HubSpot dealstage history, oldest first', async () => {
  const { client } = setup();
  const d = await readPortal(client, { now: '2026-12-06T22:00:00.000Z' });
  const deal = d.deals.find((x) => x.id === '901');
  assert.deepEqual(deal.stageHistory.map((h) => h.stage), ['appointmentscheduled', 'qualifiedtobuy', 'closedwon']);
  assert.equal(deal.closedAt, '2026-04-01T10:00:00.000Z');
  assert.equal(deal.historySource, 'hubspot');
  assert.equal(deal.amount, 120000);
});

test('a seeded deal uses its documented zz_demo_aa properties and says so', async () => {
  const { client } = setup();
  const d = await readPortal(client, { now: '2026-12-06T22:00:00.000Z' });
  const deal = d.deals.find((x) => x.id === '902');
  assert.equal(deal.createdAt, '2026-03-01T00:00:00.000Z');
  assert.deepEqual(deal.stageHistory.map((h) => h.at), ['2026-03-01T00:00:00.000Z', '2026-05-01T00:00:00.000Z']);
  assert.equal(deal.historySource, 'seeded');
  assert.equal(deal.closedAt, null);
  assert.equal(d.source.history, 'mixed');
});

test('contacts come through company associations; deals without a company are skipped and counted', async () => {
  const { client } = setup();
  const d = await readPortal(client, { now: '2026-12-06T22:00:00.000Z' });
  assert.deepEqual(d.contacts.map((c) => [c.id, c.companyId, c.email]), [['701', '501', 'ana@acme.example.com'], ['702', '501', 'ben@acme.example.com'], ['703', '502', 'kira@zz-demo-northwind-apparel.example.com']]);
  assert.deepEqual(d.companies.map((c) => c.id), ['501', '502']);
  assert.deepEqual(d.source.skippedDeals, ['903']);
  assert.equal(d.source.portalId, '12345678');
  assert.equal(d.asOf, '2026-12-06T22:00:00.000Z');
});

test('a won deal with no company is recorded with its amount, never silently dropped', async () => {
  const won = { id: '904', properties: { dealname: 'Orphan win', amount: '75000', dealstage: 'closedwon', pipeline: 'default', createdate: '2026-02-01T00:00:00.000Z', closedate: '2026-05-01T00:00:00.000Z' }, propertiesWithHistory: { dealstage: [] } };
  const f = fakeFetch({ ...routes, 'GET /crm/v3/objects/deals': { results: [...rec.deals, won] } });
  const d = await readPortal(createClient({ token: 'test-token-not-real', fetch: f.fetch, sleep: async () => {} }), { now: '2026-12-06T22:00:00.000Z' });
  assert.deepEqual(d.source.noCompany, [{ id: '903', amount: 50000, won: false }, { id: '904', amount: 75000, won: true }]);
});

test('amount_in_home_currency is used when present, amount otherwise', async () => {
  const eur = { ...rec.deals[0], id: '905', properties: { ...rec.deals[0].properties, amount: '100000', amount_in_home_currency: '108000' } };
  const f = fakeFetch({ ...routes, 'GET /crm/v3/objects/deals': { results: [eur, rec.deals[1]] } });
  const d = await readPortal(createClient({ token: 'test-token-not-real', fetch: f.fetch, sleep: async () => {} }), { now: '2026-12-06T22:00:00.000Z' });
  assert.equal(d.deals.find((x) => x.id === '905').amount, 108000);
  assert.equal(d.deals.find((x) => x.id === '902').amount, 80000);
  assert.ok(DEAL_PROPERTIES.includes('amount_in_home_currency'));
});
