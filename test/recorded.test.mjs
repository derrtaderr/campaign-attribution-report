// A deal response recorded live from a developer test portal after seeding (2026-12-07), record and portal IDs replaced.
// It pins two facts: the reader parses HubSpot's real response shape, and HubSpot's own dealstage
// history holds one version stamped at creation time, which is why seeded history lives in a property.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '../src/hubspot.mjs';
import { readPortal } from '../src/read.mjs';
import { fakeFetch } from './helpers/fake-hubspot.mjs';

const rec = JSON.parse(readFileSync(new URL('./fixtures/hubspot/recorded-seeded-deal.json', import.meta.url), 'utf8'));
const portal = JSON.parse(readFileSync(new URL('./fixtures/hubspot/portal.json', import.meta.url), 'utf8'));

test('the recorded live deal reads with its seeded history and its real company', async () => {
  const f = fakeFetch({
    'GET /account-info/v3/details': portal['GET /account-info/v3/details'],
    'GET /crm/v3/pipelines/deals': portal['GET /crm/v3/pipelines/deals'],
    'GET /crm/v3/objects/deals': { results: [rec.deal] },
    'POST /crm/v3/objects/companies/batch/read': { results: [] },
    'POST /crm/v4/associations/companies/contacts/batch/read': { results: [] },
  });
  const d = await readPortal(createClient({ token: 'test-token-not-real', fetch: f.fetch, sleep: async () => {} }), { now: rec.recordedAt });
  const [deal] = d.deals;
  assert.equal(deal.companyId, '200000000001');
  assert.equal(deal.historySource, 'seeded');
  assert.equal(deal.createdAt, '2026-03-27T00:00:00.000Z');
  assert.equal(deal.stageHistory.length, 6);
  assert.equal(deal.closedAt, '2026-11-17T00:00:00.000Z');
});

test('HubSpot kept one dealstage version, stamped when the API created the deal', () => {
  const versions = rec.deal.propertiesWithHistory.dealstage;
  assert.equal(versions.length, 1);
  assert.equal(versions[0].timestamp, rec.deal.createdAt);
});
